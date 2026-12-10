const express = require('express');
const pool = require('../config/db');
const { authenticateToken, authorizeRoles } = require('../middleware/rbac');
const { sendSeniorSms } = require('../utils/smsService');

const router = express.Router();

// 1. GET /api/sms/logs - Fetch SMS notification history (TC-015, TC-016, TC-017)
router.get('/logs', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT l.log_id, l.action_type, l.details, l.created_at,
             s.osca_id, s.first_name, s.last_name, s.contact_number,
             u.full_name AS triggered_by
      FROM sms_and_audit_logs l
      LEFT JOIN senior_citizens s ON l.senior_id = s.senior_id
      LEFT JOIN users u ON l.user_id = u.user_id
      WHERE l.action_type IN ('SMS_SENT', 'SMS_SKIPPED')
      ORDER BY l.created_at DESC
      LIMIT 100
    `);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load SMS logs', details: err.message });
  }
});

// 2. GET /api/sms/audit-logs - Fetch full system audit trail for SYS_ADMIN & ASSOC_OFFICER
router.get(
  '/audit-logs',
  authenticateToken,
  authorizeRoles('SYS_ADMIN', 'ASSOC_OFFICER'),
  async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT l.log_id, l.action_type, l.details, l.created_at,
               s.osca_id, s.first_name, s.last_name,
               u.full_name AS actor_name, u.role AS actor_role
        FROM sms_and_audit_logs l
        LEFT JOIN senior_citizens s ON l.senior_id = s.senior_id
        LEFT JOIN users u ON l.user_id = u.user_id
        ORDER BY l.created_at DESC
        LIMIT 200
      `);
      res.json(result.rows);
    } catch (err) {
      res.status(500).json({ error: 'Failed to load audit logs', details: err.message });
    }
  }
);

// 3. POST /api/sms/send - Send/test an individual payout or RA 11982 milestone SMS alert
router.post(
  '/send',
  authenticateToken,
  authorizeRoles('SYS_ADMIN', 'ASSOC_OFFICER', 'BRGY_OFFICER'),
  async (req, res) => {
    const { senior_id, message, alert_category = 'MILESTONE_ALERT' } = req.body;
    if (!senior_id || !message) {
      return res.status(400).json({ error: 'senior_id and message are required.' });
    }

    try {
      const seniorRes = await pool.query(
        'SELECT senior_id, osca_id, first_name, last_name, contact_number FROM senior_citizens WHERE senior_id = $1',
        [senior_id]
      );
      if (seniorRes.rows.length === 0) {
        return res.status(404).json({ error: 'Senior citizen not found.' });
      }

      const senior = seniorRes.rows[0];
      const result = await sendSeniorSms({
        userId: req.user.user_id,
        seniorId: senior.senior_id,
        contactNumber: senior.contact_number,
        message: message.trim(),
        alertCategory: alert_category
      });

      res.status(201).json({ message: 'SMS notification processed.', result });
    } catch (err) {
      res.status(500).json({ error: 'Failed to send SMS notification', details: err.message });
    }
  }
);

module.exports = router;