const { Resend } = require('resend');
const config = require('../config');

const resend = config.resend.apiKey ? new Resend(config.resend.apiKey) : null;

async function sendVerificationEmail(email, token) {
  if (!resend) {
    console.warn('RESEND_API_KEY not set — skipping verification email');
    return;
  }

  const verifyUrl = `${config.clientUrl}/verify-email?token=${encodeURIComponent(token)}`;

  await resend.emails.send({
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

  await resend.emails.send({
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

async function sendSubscriptionChangeEmail(email, action) {
  if (!resend) return;

  const subjects = {
    activated: 'Skeptik — Pro activated',
    canceled: 'Skeptik — Pro canceled',
    past_due: 'Skeptik — Payment failed',
  };

  const bodies = {
    activated: `
      <p>Pro is active on your account.</p>
      <p>Unlimited scans, URL scanning, full history, analytics, result sharing, and CSV export are now available.</p>
      <p><a href="${config.clientUrl}/dashboard">Open Dashboard</a></p>
    `,
    canceled: `
      <p>Your Pro subscription has been canceled.</p>
      <p>Pro access continues until the end of your current billing period. After that, your account reverts to the Free plan.</p>
      <p><a href="${config.clientUrl}/pricing">Resubscribe</a></p>
    `,
    past_due: `
      <p>Your latest payment for Skeptik Pro could not be processed.</p>
      <p>Update your payment method to maintain Pro access.</p>
      <p><a href="${config.clientUrl}/settings">Update Payment Method</a></p>
    `,
  };

  await resend.emails.send({
    from: 'Skeptik <noreply@skeptik.app>',
    to: email,
    subject: subjects[action] || 'Skeptik subscription update',
    html: bodies[action] || '<p>Your subscription has been updated.</p>',
  });
}

module.exports = {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendSubscriptionChangeEmail,
};
