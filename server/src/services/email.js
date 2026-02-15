const { Resend } = require('resend');
const config = require('../config');

const resend = config.resend.apiKey ? new Resend(config.resend.apiKey) : null;

async function sendVerificationEmail(email, token) {
  if (!resend) {
    console.warn('RESEND_API_KEY not set — skipping verification email');
    return;
  }

  const verifyUrl = `${config.clientUrl}/verify-email?token=${token}`;

  await resend.emails.send({
    from: 'ScamShield <onboarding@resend.dev>',
    to: email,
    subject: 'Verify your ScamShield email',
    html: `
      <h2>Welcome to ScamShield!</h2>
      <p>Click the link below to verify your email address:</p>
      <p><a href="${verifyUrl}">Verify Email</a></p>
      <p>This link expires in 24 hours.</p>
      <p>If you didn't create an account, you can safely ignore this email.</p>
    `,
  });
}

module.exports = { sendVerificationEmail };
