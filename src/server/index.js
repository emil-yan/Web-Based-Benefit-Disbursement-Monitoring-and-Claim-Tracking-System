const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const pool = require('./config/db');
const authRoutes = require('./routes/auth');
const seniorRoutes = require('./routes/seniors');
const claimRoutes = require('./routes/claims');
const benefitRoutes = require('./routes/benefits');
const smsRoutes = require('./routes/sms');

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', async (req, res) => {
  try {
    const dbCheck = await pool.query('SELECT NOW() AS server_time');
    res.json({ status: 'OK', database: 'Connected', time: dbCheck.rows[0].server_time });
  } catch (err) {
    res.status(500).json({ status: 'ERROR', database: err.message });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/seniors', seniorRoutes);
app.use('/api/claims', claimRoutes);
app.use('/api/benefits', benefitRoutes);
app.use('/api/sms', smsRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});