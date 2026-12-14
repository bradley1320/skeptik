const { Resend } = require('resend');
const config = require('../config');

const resend = config.resend.apiKey ? new Resend(config.resend.apiKey) : null;

// The SDK reports a rejected send (quota, rate limit, unverified domain) in its return value and
// never throws, so awaiting it alone treated every failure as delivered: the user was told
// "Verification email sent" and nothing was logged. Turn a rejection into an error.
async function deliver(message) {
  const { error } = await resend.emails.send(message);
  if (error) {
    throw new Error(`Email not sent (${error.name}): ${error.message}`);
  }
}

async function sendVerificationEmail(email, token) {
  if (!resend) {
    console.warn('RESEND_API_KEY not set — skipping verification email');
    return;
  }

  const verifyUrl = `${config.clientUrl}/verify-email?token=${encodeURIComponent(token)}`;

  await deliver({
    from: 'Skeptik <noreply@skeptik.app>',
    to: email,
    subject: 'Skeptik — Verify your email',
    html: `
      <p>Verify your email to start scanning.</p>
      <p><a href="${verifyUrl}">Verify Email</a></p>
      <p>Link expires in 24 hours.</p>
      <p>If you didn't create this account, ignore this email.</p>
    `,
  });
}

async function sendPasswordResetEmail(email, token) {
  if (!resend) {
    console.warn('RESEND_API_KEY not set — skipping password reset email');
    return;
  }

  const resetUrl = `${config.clientUrl}/reset-password?token=${encodeURIComponent(token)}`;

  await deliver({
    from: 'Skeptik <noreply@skeptik.app>',
    to: email,
    subject: 'Skeptik — Password reset',
    html: `
      <p>A password reset was requested for this account.</p>
      <p><a href="${resetUrl}">Reset Password</a></p>
      <p>Link expires in 1 hour.</p>
      <p>If you didn't request this, ignore this email. Your password has not been changed.</p>
    `,
  });
}

module.exports = {
  sendVerificationEmail,
  sendPasswordResetEmail,
};
