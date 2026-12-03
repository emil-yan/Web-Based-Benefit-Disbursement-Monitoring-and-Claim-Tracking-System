const express = require('express');
const pool = require('../config/db');
const { encrypt, decrypt } = require('../utils/encryption');
const { authenticateToken, authorizeRoles } = require('../middleware/rbac');

const router = express.Router();

// View & search senior citizens
router.get('/', authenticateToken, async (req, res) => {
  const { search = '' } = req.query;
  try {
    const query = `
      SELECT senior_id, osca_id, first_name, middle_name, last_name,
             birthdate_encrypted, birthdate_mmdd, purok_zone, contact_number, status
      FROM senior_citizens
      WHERE first_name ILIKE $1 OR last_name ILIKE $1 OR osca_id ILIKE $1
      ORDER BY last_name ASC
    `;
    const result = await pool.query(query, [`%${search}%`]);

    const seniors = result.rows.map((row) => ({
      ...row,
      birthdate: decrypt(row.birthdate_encrypted),
      birthdate_encrypted: undefined
    }));

    res.json(seniors);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch senior records', details: err.message });
  }
});

// Encode new senior citizen
router.post(
  '/',
  authenticateToken,
  authorizeRoles('SYS_ADMIN', 'ASSOC_OFFICER', 'BRGY_OFFICER'),
  async (req, res) => {
    const {
      osca_id,
      first_name,
      middle_name,
      last_name,
      birthdate, // YYYY-MM-DD
      purok_zone,
      contact_number
    } = req.body;

    try {
      const dupCheck = await pool.query(
        'SELECT senior_id, osca_id FROM senior_citizens WHERE osca_id = $1 OR (LOWER(first_name) = LOWER($2) AND LOWER(last_name) = LOWER($3))',
        [osca_id, first_name, last_name]
      );
      if (dupCheck.rows.length > 0) {
        return res.status(409).json({
          error: 'Potential duplicate senior citizen record detected',
          existing: dupCheck.rows[0]
        });
      }

      const encryptedBirthdate = encrypt(birthdate);
      const birthdateMmdd = birthdate.slice(5); // MM-DD

      const insertQuery = `
        INSERT INTO senior_citizens
          (osca_id, first_name, middle_name, last_name, birthdate_encrypted, birthdate_mmdd, purok_zone, contact_number, encoded_by)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING senior_id, osca_id, first_name, last_name, purok_zone, status
      `;
      const result = await pool.query(insertQuery, [
        osca_id,
        first_name,
        middle_name || null,
        last_name,
        encryptedBirthdate,
        birthdateMmdd,
        purok_zone,
        contact_number || null,
        req.user.user_id
      ]);

      res.status(201).json({ message: 'Senior citizen registered', senior: result.rows[0] });
    } catch (err) {
      res.status(500).json({ error: 'Failed to register senior citizen', details: err.message });
    }
  }
);

module.exports = router;