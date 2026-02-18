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
    from: 'Skeptik <onboarding@resend.dev>',
    to: email,
    subject: 'Verify your Skeptik email',
    html: `
      <h2>Welcome to Skeptik!</h2>
      <p>Click the link below to verify your email address:</p>
      <p><a href="${verifyUrl}">Verify Email</a></p>
      <p>This link expires in 24 hours.</p>
      <p>If you didn't create an account, you can safely ignore this email.</p>
    `,
  });
}

async function sendPasswordResetEmail(email, token) {
  if (!resend) {
    console.warn('RESEND_API_KEY not set — skipping password reset email');
    return;
  }

  const resetUrl = `${config.clientUrl}/reset-password?token=${token}`;

  await resend.emails.send({
    from: 'Skeptik <onboarding@resend.dev>',
    to: email,
    subject: 'Reset your Skeptik password',
    html: `
      <h2>Password Reset</h2>
      <p>Click the link below to reset your password:</p>
      <p><a href="${resetUrl}">Reset Password</a></p>
      <p>This link expires in 1 hour.</p>
      <p>If you didn't request a password reset, you can safely ignore this email.</p>
    `,
  });
}

module.exports = { sendVerificationEmail, sendPasswordResetEmail };
