require('dotenv').config();
const express = require('express');
const cors = require('cors');
const pool = require('./config/db');

const authRoutes = require('./routes/auth');
const seniorRoutes = require('./routes/seniors');
const benefitRoutes = require('./routes/benefits');
const claimRoutes = require('./routes/claims');
const smsRoutes = require('./routes/sms');
const userRoutes = require('./routes/users');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Health Check Endpoint
app.get('/api/health', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');
    res.json({
      status: 'OK',
      database: 'Connected',
      timestamp: result.rows[0].now
    });
  } catch (err) {
    res.status(500).json({
      status: 'ERROR',
      database: 'Disconnected',
      error: err.message
    });
  }
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/seniors', seniorRoutes);
app.use('/api/benefits', benefitRoutes);
app.use('/api/claims', claimRoutes);
app.use('/api/sms', smsRoutes);
app.use('/api/users', userRoutes);


// Health check endpoint for deployment & database connectivity verification
app.get('/api/health', async (req, res) => {
  try {
    const dbCheck = await pool.query('SELECT NOW() AS server_time');
    res.status(200).json({
      status: 'OK',
      service: 'Senior Citizen Benefit Disbursement API',
      database: 'CONNECTED (Neon PostgreSQL)',
      sms_gateway: process.env.SEMAPHORE_API_KEY ? 'SEMAPHORE_CONFIGURED' : 'AUDIT_LOG_FALLBACK',
      timestamp: dbCheck.rows[0].server_time
    });
  } catch (err) {
    res.status(503).json({
      status: 'ERROR',
      database: 'DISCONNECTED',
      error: err.message
    });
  }
});

app.listen(PORT, () => {
  console.log(`Benefit Disbursement API server running on http://localhost:${PORT}`);
});