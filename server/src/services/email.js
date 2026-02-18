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

  const resetUrl = `${config.clientUrl}/reset-password?token=${encodeURIComponent(token)}`;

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

async function sendScamAlertEmail(email, scanUrl) {
  if (!resend) return;

  await resend.emails.send({
    from: 'Skeptik <onboarding@resend.dev>',
    to: email,
    subject: 'Scam Alert: A posting you scanned was flagged',
    html: `
      <h2>Scam Alert</h2>
      <p>A job posting you recently scanned has been flagged as a <strong>scam</strong>.</p>
      <p>We recommend avoiding this posting and reporting it to the platform where you found it.</p>
      <p><a href="${config.clientUrl}/dashboard">View your scan history</a></p>
      <p style="color: #666; font-size: 12px;">You can disable these alerts in your <a href="${config.clientUrl}/settings">notification settings</a>.</p>
    `,
  });
}

async function sendSubscriptionChangeEmail(email, action) {
  if (!resend) return;

  const subjects = {
    activated: 'Welcome to Skeptik Pro!',
    canceled: 'Your Skeptik Pro subscription has been canceled',
    past_due: 'Action required: Payment failed for Skeptik Pro',
  };

  const bodies = {
    activated: `
      <h2>Welcome to Pro!</h2>
      <p>Your Skeptik Pro subscription is now active. You now have access to:</p>
      <ul>
        <li>Unlimited scans</li>
        <li>URL scanning</li>
        <li>Full scan history &amp; analytics</li>
        <li>Result sharing &amp; CSV export</li>
      </ul>
      <p><a href="${config.clientUrl}/dashboard">Start scanning</a></p>
    `,
    canceled: `
      <h2>Subscription Canceled</h2>
      <p>Your Skeptik Pro subscription has been canceled. You'll continue to have Pro access until the end of your current billing period.</p>
      <p>After that, your account will revert to the Free plan (5 scans/month).</p>
      <p><a href="${config.clientUrl}/pricing">Resubscribe anytime</a></p>
    `,
    past_due: `
      <h2>Payment Failed</h2>
      <p>We were unable to process your payment for Skeptik Pro. Please update your payment method to continue your Pro subscription.</p>
      <p><a href="${config.clientUrl}/settings">Update payment method</a></p>
    `,
  };

  await resend.emails.send({
    from: 'Skeptik <onboarding@resend.dev>',
    to: email,
    subject: subjects[action] || 'Skeptik subscription update',
    html: bodies[action] || '<p>Your subscription has been updated.</p>',
  });
}

module.exports = {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendScamAlertEmail,
  sendSubscriptionChangeEmail,
};
