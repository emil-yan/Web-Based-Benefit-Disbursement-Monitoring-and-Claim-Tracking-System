const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { authenticateToken, authorizeRoles } = require('../middleware/rbac');

const router = express.Router();

// GET /api/users - List all staff accounts (SYS_ADMIN only)
router.get('/', authenticateToken, authorizeRoles('SYS_ADMIN'), async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT user_id, username, full_name, role, is_active, created_at FROM users ORDER BY user_id ASC'
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load staff accounts', details: err.message });
  }
});

// POST /api/users - Create a new staff account (SYS_ADMIN only)
router.post('/', authenticateToken, authorizeRoles('SYS_ADMIN'), async (req, res) => {
  const { username, full_name, role, password } = req.body;
  const allowedRoles = ['SYS_ADMIN', 'ASSOC_OFFICER', 'BRGY_OFFICER'];

  if (!username || !full_name || !password || !allowedRoles.includes(role)) {
    return res.status(400).json({ error: 'Valid username, full_name, role, and password are required.' });
  }

  try {
    const dup = await pool.query('SELECT user_id FROM users WHERE LOWER(username) = LOWER($1)', [
      username.trim()
    ]);
    if (dup.rows.length > 0) {
      return res.status(409).json({ error: `Username "${username.trim()}" already exists.` });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const inserted = await pool.query(
      `INSERT INTO users (username, password_hash, full_name, role, is_active)
       VALUES ($1, $2, $3, $4, true)
       RETURNING user_id, username, full_name, role, is_active, created_at`,
      [username.trim(), passwordHash, full_name.trim(), role]
    );

    res.status(201).json(inserted.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create staff account', details: err.message });
  }
});

// PATCH /api/users/:id/status - Activate or deactivate staff account (SYS_ADMIN only)
router.patch('/:id/status', authenticateToken, authorizeRoles('SYS_ADMIN'), async (req, res) => {
  const targetId = Number(req.params.id);
  const { is_active } = req.body;

  if (Number(req.user.user_id) === targetId) {
    return res.status(400).json({ error: 'You cannot deactivate your own active session.' });
  }

  try {
    const updated = await pool.query(
      `UPDATE users SET is_active = $1 WHERE user_id = $2
       RETURNING user_id, username, full_name, role, is_active, created_at`,
      [Boolean(is_active), targetId]
    );
    if (updated.rows.length === 0) {
      return res.status(404).json({ error: 'Staff account not found.' });
    }
    res.json(updated.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update staff status', details: err.message });
  }
});

module.exports = router;