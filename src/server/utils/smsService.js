const pool = require('../config/db');

function normalizePHNumber(raw) {
  if (!raw) return null;
  const digits = String(raw).replace(/\D/g, '');
  if (/^09\d{9}$/.test(digits)) return digits;
  if (/^639\d{9}$/.test(digits)) return `0${digits.slice(2)}`;
  return null;
}

async function sendSeniorSms({
  dbClient = pool,
  userId = null,
  seniorId,
  claimId = null,
  contactNumber,
  message,
  alertCategory = 'PAYOUT_ALERT'
}) {
  const formattedPhone = normalizePHNumber(contactNumber);

  if (!formattedPhone) {
    const skippedDetails = `[${alertCategory}] SMS_SKIPPED (Missing/Invalid Phone) | Msg: "${message}"`;
    await dbClient.query(
      `INSERT INTO sms_and_audit_logs (user_id, senior_id, claim_id, action_type, details)
       VALUES ($1, $2, $3, 'SMS_SKIPPED', $4)`,
      [userId, seniorId, claimId, skippedDetails]
    );
    return { status: 'SKIPPED', reason: 'Missing or invalid Philippine mobile number' };
  }

  let deliveryMode = 'OUTBOX_LOGGED';
  let semaphoreMessageId = null;
  let gatewayError = null;

  if (process.env.SEMAPHORE_API_KEY) {
    try {
      const payload = {
        apikey: process.env.SEMAPHORE_API_KEY,
        number: formattedPhone,
        message
      };

      if (process.env.SEMAPHORE_SENDER_NAME && process.env.SEMAPHORE_SENDER_NAME !== 'SEMAPHORE') {
        payload.sendername = process.env.SEMAPHORE_SENDER_NAME;
      }

      const res = await fetch('https://api.semaphore.co/api/v4/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();

      if (res.ok && Array.isArray(data) && data[0]?.message_id) {
        deliveryMode = 'REAL_SMS_SENT_SEMAPHORE';
        semaphoreMessageId = data[0].message_id;
      } else {
        gatewayError = typeof data === 'object' ? JSON.stringify(data) : String(data);
        deliveryMode = 'SEMAPHORE_FAILED_FALLBACK';
      }
    } catch (err) {
      gatewayError = err.message;
      deliveryMode = 'SEMAPHORE_FAILED_FALLBACK';
    }
  }

  const refTag = semaphoreMessageId ? ` (MsgID: ${semaphoreMessageId})` : '';
  const errTag = gatewayError ? ` (${gatewayError})` : '';
  const logDetails = `[${alertCategory}] ${deliveryMode} to ${formattedPhone}${refTag}${errTag} | Msg: "${message}"`;

  await dbClient.query(
    `INSERT INTO sms_and_audit_logs (user_id, senior_id, claim_id, action_type, details)
     VALUES ($1, $2, $3, 'SMS_SENT', $4)`,
    [userId, seniorId, claimId, logDetails]
  );

  return {
    status: deliveryMode === 'REAL_SMS_SENT_SEMAPHORE' ? 'SENT_VIA_SEMAPHORE' : 'LOGGED_FALLBACK',
    mode: deliveryMode,
    to: formattedPhone,
    message_id: semaphoreMessageId,
    message,
    ...(gatewayError ? { error: gatewayError } : {})
  };
}

module.exports = { sendSeniorSms, normalizePHNumber };