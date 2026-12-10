const { sendSeniorSms } = require('../utils/smsService');
const express = require('express');
const pool = require('../config/db');
const { decrypt } = require('../utils/encryption');
const { authenticateToken, authorizeRoles } = require('../middleware/rbac');


const router = express.Router();

function calculateAgeForYear(birthdateStr, targetYear) {
  if (!birthdateStr) return null;
  const dob = new Date(birthdateStr);
  if (Number.isNaN(dob.getTime())) return null;
  return targetYear - dob.getFullYear();
}

// 1. GET /api/benefits - List all benefit programs / payout cycles matching Lucky's benefits.js contract
router.get('/', authenticateToken, async (req, res) => {
  try {
    const query = `
      SELECT
        b.benefit_id AS program_id,
        b.benefit_name AS title,
        CASE
          WHEN b.milestone_age IS NOT NULL THEN CONCAT('RA 11982 Milestone Cash Gift (Age ', b.milestone_age, '+)')
          ELSE 'Barangay Sampaloc II Senior Citizen Cash Assistance'
        END AS description,
        b.amount,
        COALESCE(TO_CHAR(MAX(c.release_schedule_date), 'YYYY-MM-DD'), TO_CHAR(CURRENT_DATE, 'YYYY-MM-DD')) AS payout_date,
        CASE
          WHEN COUNT(c.claim_id) > 0
           AND COUNT(c.claim_id) FILTER (WHERE c.status <> 'RELEASED' AND c.status <> 'EXPIRED') = 0
          THEN 'COMPLETED'
          ELSE 'ACTIVE'
        END AS status,
        COUNT(c.claim_id)::int AS total_beneficiaries,
        COUNT(c.claim_id) FILTER (WHERE c.status = 'RELEASED')::int AS claimed_count
      FROM benefit_types b
      LEFT JOIN claims c ON b.benefit_id = c.benefit_id
      GROUP BY b.benefit_id, b.benefit_name, b.milestone_age, b.amount
      ORDER BY b.benefit_id DESC
    `;
    const result = await pool.query(query);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load benefit payout cycles', details: err.message });
  }
});

// 2. GET /api/benefits/summary - Aggregate KPI summary matching Lucky's dashboard.js contract
router.get('/summary', authenticateToken, async (req, res) => {
  try {
    const seniorsRes = await pool.query(`
      SELECT COUNT(*)::int AS total_seniors
      FROM senior_citizens
      WHERE status = 'ACTIVE'
    `);

    const activeCycleRes = await pool.query(`
      SELECT
        b.benefit_id,
        b.benefit_name AS title,
        b.amount,
        COALESCE(TO_CHAR(MAX(c.release_schedule_date), 'YYYY-MM-DD'), TO_CHAR(CURRENT_DATE, 'YYYY-MM-DD')) AS payout_date,
        COUNT(c.claim_id) FILTER (WHERE c.status = 'RELEASED')::int AS claimed_count,
        COUNT(c.claim_id) FILTER (WHERE c.status <> 'RELEASED' AND c.status <> 'EXPIRED')::int AS unclaimed_count
      FROM benefit_types b
      LEFT JOIN claims c ON b.benefit_id = c.benefit_id
      GROUP BY b.benefit_id, b.benefit_name, b.amount
      ORDER BY MAX(c.claim_id) DESC NULLS LAST, b.benefit_id DESC
      LIMIT 1
    `);

    const active = activeCycleRes.rows[0] || null;

    res.json({
      total_seniors: seniorsRes.rows[0].total_seniors,
      active_program: active
        ? {
            title: active.title,
            amount: Number(active.amount),
            payout_date: active.payout_date
          }
        : null,
      claimed_count: active ? active.claimed_count : 0,
      unclaimed_count: active ? active.unclaimed_count : 0
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load dashboard benefit summary', details: err.message });
  }
});

// 3. POST /api/benefits - Create payout cycle & auto-generate eligible senior beneficiary claims
router.post(
  '/',
  authenticateToken,
  authorizeRoles('SYS_ADMIN', 'ASSOC_OFFICER'),
  async (req, res) => {
    const {
      title,
      benefit_name,
      category = 'LGU_BIRTHDAY',
      milestone_age = null,
      amount,
      payout_date = null,
      description = '',
      release_venue = 'Barangay Sampaloc II Hall'
    } = req.body;

    const cycleTitle = (title || benefit_name || '').trim();
    if (!cycleTitle || amount === undefined || Number.isNaN(Number(amount))) {
      return res.status(400).json({ error: 'Program title and valid cash amount are required.' });
    }

    const scheduleDate = payout_date || new Date().toISOString().slice(0, 10);
    const milestoneYear = new Date(scheduleDate).getFullYear() || new Date().getFullYear();

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const benefitRes = await client.query(
        `INSERT INTO benefit_types (benefit_name, category, milestone_age, amount, has_milestone_alerts)
         VALUES ($1, $2::benefit_category, $3, $4, $5)
         ON CONFLICT (benefit_name)
         DO UPDATE SET amount = EXCLUDED.amount
         RETURNING *`,
        [cycleTitle, category, milestone_age || null, Number(amount), Boolean(milestone_age)]
      );
      const cycleBenefit = benefitRes.rows[0];

      const activeSeniorsRes = await client.query(
        `SELECT senior_id, osca_id, first_name, last_name, birthdate_encrypted, contact_number
         FROM senior_citizens
         WHERE status = 'ACTIVE'`
      );

      const eligibleSeniors = activeSeniorsRes.rows.filter((senior) => {
        if (!cycleBenefit.milestone_age) return true;
        const dob = decrypt(senior.birthdate_encrypted);
        const ageInYear = calculateAgeForYear(dob, milestoneYear);
        return ageInYear !== null && ageInYear >= Number(cycleBenefit.milestone_age);
      });

      const generatedClaims = [];
      for (const senior of eligibleSeniors) {
        const insertClaim = await client.query(
          `INSERT INTO claims (
             senior_id, benefit_id, updated_by, milestone_year, status,
             identified_date, expiration_date, release_schedule_date, release_venue
           )
           VALUES (
             $1, $2, $3, $4, 'READY_FOR_RELEASE'::claim_status,
             CURRENT_DATE, CURRENT_DATE + INTERVAL '1 year', $5::date, $6
           )
           ON CONFLICT (senior_id, benefit_id, milestone_year) DO NOTHING
           RETURNING claim_id, senior_id, status`,
          [
            senior.senior_id,
            cycleBenefit.benefit_id,
            req.user.user_id,
            milestoneYear,
            scheduleDate,
            release_venue
          ]
        );

        if (insertClaim.rows.length > 0) {
          generatedClaims.push({
            ...insertClaim.rows[0],
            osca_id: senior.osca_id,
            full_name: `${senior.first_name} ${senior.last_name}`
          });

          // 👇 PASTE IT RIGHT HERE (between line 173 and line 174)
          const smsMsg = `Brgy. Sampaloc II Senior Benefits: Good day ${senior.first_name} ${senior.last_name} (${senior.osca_id}), your ₱${Number(cycleBenefit.amount).toLocaleString()} ${cycleTitle} is ready for release on ${scheduleDate} at ${release_venue}.`;

          await sendSeniorSms({
            dbClient: client,
            userId: req.user.user_id,
            seniorId: senior.senior_id,
            claimId: insertClaim.rows[0].claim_id,
            contactNumber: senior.contact_number,
            message: smsMsg,
            alertCategory: cycleBenefit.milestone_age ? 'MILESTONE_ALERT' : 'PAYOUT_SCHEDULE'
          });
        } 
      }

      await client.query(
        `INSERT INTO sms_and_audit_logs (user_id, action_type, details)
         VALUES ($1, 'CYCLE_CREATED', $2)`,
        [
          req.user.user_id,
          `Payout cycle "${cycleTitle}" (${scheduleDate}) created: ${generatedClaims.length} eligible senior claims generated. ${description}`.trim()
        ]
      );

      await client.query('COMMIT');
      res.status(201).json({
        message: `Benefit cycle "${cycleTitle}" created with ${generatedClaims.length} eligible senior beneficiaries.`,
        program_id: cycleBenefit.benefit_id,
        title: cycleTitle,
        description: description || 'Barangay Sampaloc II Senior Citizen Cash Assistance',
        amount: Number(cycleBenefit.amount),
        payout_date: scheduleDate,
        status: 'ACTIVE',
        total_beneficiaries: eligibleSeniors.length,
        claimed_count: 0,
        newly_generated_count: generatedClaims.length
      });
    } catch (err) {
      await client.query('ROLLBACK');
      res.status(500).json({ error: 'Failed to create payout cycle', details: err.message });
    } finally {
      client.release();
    }
  }
);

module.exports = router;