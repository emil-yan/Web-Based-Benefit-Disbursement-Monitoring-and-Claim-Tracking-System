const express = require('express');
const pool = require('../config/db');
const { decrypt } = require('../utils/encryption');
const { authenticateToken, authorizeRoles } = require('../middleware/rbac');

const router = express.Router();

function calculateAge(birthdateStr) {
  if (!birthdateStr) return null;
  const dob = new Date(birthdateStr);
  if (Number.isNaN(dob.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  return age;
}

// 1. Get all available benefit programs (RA 11982 + LGU Birthday)
router.get('/benefits', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT benefit_id, benefit_name, category, milestone_age, amount FROM benefit_types ORDER BY benefit_id ASC'
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load benefit programs', details: err.message });
  }
});

// 2. Verify senior citizen by OSCA ID or name + return existing claims
router.get('/verify', authenticateToken, async (req, res) => {
  const { query = '' } = req.query;
  const term = query.trim();

  if (!term) {
    return res.status(400).json({ error: 'Enter an OSCA ID or Senior Citizen name to verify.' });
  }

  try {
    const seniorRes = await pool.query(
      `SELECT senior_id, osca_id, first_name, middle_name, last_name,
              birthdate_encrypted, purok_zone, contact_number, status, inactive_reason
       FROM senior_citizens
       WHERE osca_id ILIKE $1
          OR CONCAT_WS(' ', first_name, last_name) ILIKE $2
          OR last_name ILIKE $2
       ORDER BY last_name ASC
       LIMIT 1`,
      [term, `%${term}%`]
    );

    if (seniorRes.rows.length === 0) {
      return res.status(404).json({ error: 'No senior citizen found matching that OSCA ID or name.' });
    }

    const row = seniorRes.rows[0];
    const birthdate = decrypt(row.birthdate_encrypted);
    const age = calculateAge(birthdate);

    const claimsRes = await pool.query(
      `SELECT c.claim_id, c.benefit_id, b.benefit_name, b.category, b.milestone_age, b.amount,
              c.milestone_year, c.status, c.identified_date, c.expiration_date,
              c.release_schedule_date, c.release_venue, c.released_at, c.osca_review_flag
       FROM claims c
       JOIN benefit_types b ON c.benefit_id = b.benefit_id
       WHERE c.senior_id = $1
       ORDER BY c.milestone_year DESC, c.claim_id DESC`,
      [row.senior_id]
    );

    res.json({
      senior: {
        senior_id: row.senior_id,
        osca_id: row.osca_id,
        first_name: row.first_name,
        middle_name: row.middle_name,
        last_name: row.last_name,
        birthdate,
        age,
        purok_zone: row.purok_zone,
        contact_number: row.contact_number,
        status: row.status,
        inactive_reason: row.inactive_reason
      },
      claims: claimsRes.rows
    });
  } catch (err) {
    res.status(500).json({ error: 'Verification lookup failed', details: err.message });
  }
});

// 3. List all claims (with optional search/status filter)
router.get('/', authenticateToken, async (req, res) => {
  const { search = '', status = '' } = req.query;
  try {
    const params = [`%${search.trim()}%`];
    let statusClause = '';
    if (status) {
      params.push(status);
      statusClause = `AND c.status = $${params.length}::claim_status`;
    }

    const query = `
      SELECT c.claim_id, c.senior_id, s.osca_id, s.first_name, s.middle_name, s.last_name, s.purok_zone,
             b.benefit_id, b.benefit_name, b.amount,
             c.milestone_year, c.status, c.identified_date, c.expiration_date,
             c.release_schedule_date, c.release_venue, c.released_at,
             u.full_name AS updated_by_name
      FROM claims c
      JOIN senior_citizens s ON c.senior_id = s.senior_id
      JOIN benefit_types b ON c.benefit_id = b.benefit_id
      LEFT JOIN users u ON c.updated_by = u.user_id
      WHERE (s.osca_id ILIKE $1 OR s.first_name ILIKE $1 OR s.last_name ILIKE $1 OR b.benefit_name ILIKE $1)
      ${statusClause}
      ORDER BY COALESCE(c.released_at, c.identified_date::timestamptz) DESC, c.claim_id DESC
    `;
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load claims log', details: err.message });
  }
});

// 4. Create & verify/release a claim (or update an existing claim stage)
router.post(
  '/',
  authenticateToken,
  authorizeRoles('SYS_ADMIN', 'BRGY_OFFICER'),
  async (req, res) => {
    const {
      senior_id,
      benefit_id,
      milestone_year = new Date().getFullYear(),
      status = 'RELEASED',
      release_venue = 'Barangay Sampaloc II Hall',
      osca_review_flag = false
    } = req.body;

    if (!senior_id || !benefit_id) {
      return res.status(400).json({ error: 'Senior citizen and benefit program are required.' });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const seniorCheck = await client.query(
        'SELECT senior_id, osca_id, first_name, last_name, birthdate_encrypted, status FROM senior_citizens WHERE senior_id = $1',
        [senior_id]
      );
      if (seniorCheck.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Senior citizen record not found.' });
      }
      if (seniorCheck.rows[0].status !== 'ACTIVE') {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Cannot process claim: Senior citizen status is INACTIVE.' });
      }

      const benefitCheck = await client.query(
        'SELECT benefit_id, benefit_name, milestone_age FROM benefit_types WHERE benefit_id = $1',
        [benefit_id]
      );
      if (benefitCheck.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Benefit program not found.' });
      }

      const seniorAge = calculateAge(decrypt(seniorCheck.rows[0].birthdate_encrypted));
      const requiredAge = benefitCheck.rows[0].milestone_age;
      if (requiredAge && seniorAge !== null && seniorAge < requiredAge) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          error: `Ineligible for ${benefitCheck.rows[0].benefit_name}: Senior is ${seniorAge} years old (requires age ${requiredAge}+).`
        });
      }

      const existing = await client.query(
        'SELECT claim_id, status FROM claims WHERE senior_id = $1 AND benefit_id = $2 AND milestone_year = $3',
        [senior_id, benefit_id, milestone_year]
      );

      let savedClaim;
      if (existing.rows.length > 0) {
        if (existing.rows[0].status === 'RELEASED') {
          await client.query('ROLLBACK');
          return res.status(409).json({
            error: 'Duplicate payout blocked: This benefit has already been RELEASED for this milestone year.'
          });
        }

        const updateRes = await client.query(
          `UPDATE claims
           SET status = $1::claim_status,
               updated_by = $2,
               release_venue = COALESCE($3, release_venue),
               osca_review_flag = $4,
               released_at = CASE WHEN $1::text = 'RELEASED' THEN CURRENT_TIMESTAMP ELSE released_at END
           WHERE claim_id = $5
           RETURNING *`,
          [status, req.user.user_id, release_venue, osca_review_flag, existing.rows[0].claim_id]
        );
        savedClaim = updateRes.rows[0];
      } else {
        const insertRes = await client.query(
          `INSERT INTO claims (
             senior_id, benefit_id, updated_by, milestone_year, status,
             identified_date, expiration_date, release_schedule_date, release_venue, released_at, osca_review_flag
           )
           VALUES (
             $1, $2, $3, $4, $5::claim_status,
             CURRENT_DATE, CURRENT_DATE + INTERVAL '1 year', CURRENT_DATE, $6,
             CASE WHEN $5::text = 'RELEASED' THEN CURRENT_TIMESTAMP ELSE NULL END,
             $7
           )
           RETURNING *`,
          [senior_id, benefit_id, req.user.user_id, milestone_year, status, release_venue, osca_review_flag]
        );
        savedClaim = insertRes.rows[0];
      }

      await client.query(
        `INSERT INTO sms_and_audit_logs (user_id, senior_id, claim_id, action_type, details)
         VALUES ($1, $2, $3, 'CLAIM_TRANSITION', $4)`,
        [
          req.user.user_id,
          senior_id,
          savedClaim.claim_id,
          `Claim #${savedClaim.claim_id} set to ${status} for ${seniorCheck.rows[0].osca_id} (${seniorCheck.rows[0].first_name} ${seniorCheck.rows[0].last_name})`
        ]
      );

      await client.query('COMMIT');
      res.status(201).json({ message: `Claim marked as ${status}.`, claim: savedClaim });
    } catch (err) {
      await client.query('ROLLBACK');
      res.status(500).json({ error: 'Failed to process claim release', details: err.message });
    } finally {
      client.release();
    }
  }
);

// 5. Advance or update an existing claim's status directly from the table
router.patch(
  '/:claimId/status',
  authenticateToken,
  authorizeRoles('SYS_ADMIN', 'BRGY_OFFICER'),
  async (req, res) => {
    const { claimId } = req.params;
    const { status } = req.body;

    const allowed = ['IDENTIFIED', 'APPLICATION_SUBMITTED', 'APPROVED', 'READY_FOR_RELEASE', 'RELEASED', 'EXPIRED'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: 'Invalid claim status.' });
    }

    try {
      const result = await pool.query(
        `UPDATE claims
         SET status = $1::claim_status,
             updated_by = $2,
             released_at = CASE WHEN $1::text = 'RELEASED' THEN CURRENT_TIMESTAMP ELSE released_at END
         WHERE claim_id = $3
         RETURNING *`,
        [status, req.user.user_id, claimId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Claim record not found.' });
      }

      const claim = result.rows[0];
      await pool.query(
        `INSERT INTO sms_and_audit_logs (user_id, senior_id, claim_id, action_type, details)
         VALUES ($1, $2, $3, 'CLAIM_TRANSITION', $4)`,
        [req.user.user_id, claim.senior_id, claim.claim_id, `Claim #${claim.claim_id} transitioned to ${status}`]
      );

      res.json({ message: `Claim updated to ${status}.`, claim });
    } catch (err) {
      res.status(500).json({ error: 'Failed to update claim status', details: err.message });
    }
  }
);
// 6. PATCH /api/claims/:id/release - Verify eligibility and record claim release timestamp & officer ID
router.patch(
  '/:id/release',
  authenticateToken,
  authorizeRoles('BRGY_OFFICER', 'SYS_ADMIN'),
  async (req, res) => {
    const { id } = req.params;
    const { release_venue } = req.body || {};

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const claimRes = await client.query(
        `SELECT c.claim_id, c.senior_id, c.status, c.expiration_date, c.milestone_year,
                s.osca_id, s.first_name, s.last_name, s.birthdate_encrypted, s.status AS senior_status,
                b.benefit_name, b.milestone_age
         FROM claims c
         JOIN senior_citizens s ON c.senior_id = s.senior_id
         JOIN benefit_types b ON c.benefit_id = b.benefit_id
         WHERE c.claim_id = $1
         FOR UPDATE`,
        [id]
      );

      if (claimRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Claim record not found.' });
      }

      const claim = claimRes.rows[0];

      if (claim.senior_status !== 'ACTIVE') {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Ineligible claim: Senior citizen status is INACTIVE.' });
      }

      if (claim.status === 'RELEASED') {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'Duplicate release blocked: Claim has already been RELEASED.' });
      }

      if (claim.status === 'EXPIRED' || (claim.expiration_date && new Date(claim.expiration_date) < new Date())) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Ineligible claim: 1-year claim validity window has EXPIRED.' });
      }

      const seniorAge = calculateAge(decrypt(claim.birthdate_encrypted));
      if (claim.milestone_age && seniorAge !== null && seniorAge < claim.milestone_age) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          error: `Ineligible for ${claim.benefit_name}: Senior is ${seniorAge} years old (requires age ${claim.milestone_age}+).`
        });
      }

      const updateRes = await client.query(
        `UPDATE claims
         SET status = 'RELEASED'::claim_status,
             released_at = CURRENT_TIMESTAMP,
             updated_by = $1,
             release_venue = COALESCE($2, release_venue, 'Barangay Sampaloc II Hall')
         WHERE claim_id = $3
         RETURNING claim_id, senior_id, benefit_id, milestone_year, status, released_at, updated_by AS released_by, release_venue`,
        [req.user.user_id, release_venue || null, id]
      );

      await client.query(
        `INSERT INTO sms_and_audit_logs (user_id, senior_id, claim_id, action_type, details)
         VALUES ($1, $2, $3, 'CLAIM_RELEASED', $4)`,
        [
          req.user.user_id,
          claim.senior_id,
          claim.claim_id,
          `Claim #${claim.claim_id} (${claim.benefit_name}) RELEASED to ${claim.osca_id} (${claim.first_name} ${claim.last_name}) by Officer ID #${req.user.user_id}`
        ]
      );

      await client.query('COMMIT');
      res.json({
        message: 'Benefit claim verified and marked as RELEASED.',
        claim: updateRes.rows[0]
      });
    } catch (err) {
      await client.query('ROLLBACK');
      res.status(500).json({ error: 'Failed to release benefit claim', details: err.message });
    } finally {
      client.release();
    }
  }
);
module.exports = router;