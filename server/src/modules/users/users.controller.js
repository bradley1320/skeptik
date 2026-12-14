const { success, error } = require('../../utils/responses');
const { UsersService } = require('./users.service');
const { DAILY_SCAN_LIMIT } = require('../../middleware/rateLimiter');

// --- 2FA brute-force rate limiter (in-memory) ---
const twoFAAttempts = new Map();

function check2FARate(userId, maxAttempts = 5, windowMs = 15 * 60 * 1000) {
  const now = Date.now();
  const record = twoFAAttempts.get(userId);

  if (!record || now > record.resetAt) {
    twoFAAttempts.set(userId, { count: 1, resetAt: now + windowMs });
    return { allowed: true };
  }

  if (record.count >= maxAttempts) {
    const minutesLeft = Math.ceil((record.resetAt - now) / 60000);
    return { allowed: false, minutesLeft };
  }

  record.count++;
  return { allowed: true };
}

let usersService;

function getService(prisma) {
  if (!usersService) {
    usersService = new UsersService(prisma);
  }
  return usersService;
}

async function getProfile(req, res, next) {
  try {
    const service = getService(req.app.get('prisma'));
    const user = await service.getProfile(req.user.userId);

    if (!user) {
      return error(res, 'NOT_FOUND', 'User not found', 404);
    }

    return success(res, user);
  } catch (err) {
    next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    const { email, currentPassword } = req.body;

    if (email === undefined) {
      return error(res, 'VALIDATION_ERROR', 'No valid fields to update');
    }

    if (typeof email !== 'string' || !email.trim()) {
      return error(res, 'VALIDATION_ERROR', 'Email must be a non-empty string');
    }

    const normalizedEmail = email.trim().toLowerCase();

    const emailRegex = /^[a-zA-Z0-9._%+\-']+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(normalizedEmail)) {
      return error(res, 'VALIDATION_ERROR', 'Invalid email format');
    }

    const service = getService(req.app.get('prisma'));
    const user = await service.updateProfile(req.user.userId, { email: normalizedEmail, currentPassword });

    return success(res, user);
  } catch (err) {
    if (err.code === 'P2002') {
      return error(res, 'CONFLICT', 'Email already in use', 409);
    }
    if (['GOOGLE_ACCOUNT', 'PASSWORD_REQUIRED', 'INCORRECT_PASSWORD'].includes(err.code)) {
      return error(res, err.code, err.message, err.statusCode);
    }
    next(err);
  }
}

async function deleteAccount(req, res, next) {
  try {
    const { currentPassword, confirmEmail } = req.body || {};
    const service = getService(req.app.get('prisma'));
    await service.deleteAccount(req.user.userId, { currentPassword, confirmEmail });

    return success(res, { message: 'Account deleted successfully' });
  } catch (err) {
    if (['PASSWORD_REQUIRED', 'INCORRECT_PASSWORD', 'CONFIRMATION_REQUIRED', 'NOT_FOUND'].includes(err.code)) {
      return error(res, err.code, err.message, err.statusCode);
    }
    next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return error(res, 'VALIDATION_ERROR', 'Current password and new password are required');
    }

    if (currentPassword === newPassword) {
      return error(res, 'VALIDATION_ERROR', 'New password must be different from current password');
    }

    if (newPassword.length < 8) {
      return error(res, 'VALIDATION_ERROR', 'Password must be at least 8 characters');
    }

    if (!/\d/.test(newPassword)) {
      return error(res, 'VALIDATION_ERROR', 'Password must contain at least one number');
    }

    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(newPassword)) {
      return error(res, 'VALIDATION_ERROR', 'Password must contain at least one special character');
    }

    if (!/[a-z]/.test(newPassword)) {
      return error(res, 'VALIDATION_ERROR', 'Password must contain at least one lowercase letter');
    }

    if (!/[A-Z]/.test(newPassword)) {
      return error(res, 'VALIDATION_ERROR', 'Password must contain at least one uppercase letter');
    }

    const service = getService(req.app.get('prisma'));
    await service.changePassword(req.user.userId, currentPassword, newPassword, req.cookies?.refreshToken);

    return success(res, { message: 'Password changed. Every other device has been signed out.' });
  } catch (err) {
    if (err.code === 'NOT_FOUND' || err.code === 'INCORRECT_PASSWORD') {
      return error(res, err.code, err.message, err.statusCode);
    }
    next(err);
  }
}

async function getUsage(req, res, next) {
  try {
    const service = getService(req.app.get('prisma'));
    const { used } = await service.getDailyUsage(req.user.userId);

    return success(res, {
      used,
      limit: DAILY_SCAN_LIMIT,
    });
  } catch (err) {
    next(err);
  }
}

async function setup2FA(req, res, next) {
  try {
    const service = getService(req.app.get('prisma'));
    const result = await service.setup2FA(req.user.userId);
    return success(res, result);
  } catch (err) {
    if (err.code === 'ALREADY_ENABLED' || err.code === 'GOOGLE_ACCOUNT') {
      return error(res, err.code, err.message, err.statusCode);
    }
    next(err);
  }
}

async function verify2FASetup(req, res, next) {
  try {
    const { code } = req.body;
    if (!code) {
      return error(res, 'VALIDATION_ERROR', 'TOTP code is required');
    }

    const rateCheck = check2FARate(req.user.userId);
    if (!rateCheck.allowed) {
      return error(res, 'RATE_LIMITED', `Too many attempts. Try again in ${rateCheck.minutesLeft} minute(s)`, 429);
    }

    const service = getService(req.app.get('prisma'));
    const result = await service.verify2FASetup(req.user.userId, code);
    twoFAAttempts.delete(req.user.userId);
    return success(res, result);
  } catch (err) {
    if (err.code === 'INVALID_CODE' || err.code === 'NOT_SETUP') {
      return error(res, err.code, err.message, err.statusCode);
    }
    next(err);
  }
}

async function disable2FA(req, res, next) {
  try {
    const { code } = req.body;
    if (!code) {
      return error(res, 'VALIDATION_ERROR', 'TOTP code is required');
    }

    const rateCheck = check2FARate(req.user.userId);
    if (!rateCheck.allowed) {
      return error(res, 'RATE_LIMITED', `Too many attempts. Try again in ${rateCheck.minutesLeft} minute(s)`, 429);
    }

    const service = getService(req.app.get('prisma'));
    await service.disable2FA(req.user.userId, code);
    twoFAAttempts.delete(req.user.userId);
    return success(res, { message: '2FA disabled successfully' });
  } catch (err) {
    if (err.code === 'INVALID_CODE' || err.code === 'NOT_ENABLED') {
      return error(res, err.code, err.message, err.statusCode);
    }
    next(err);
  }
}

async function getSessions(req, res, next) {
  try {
    const service = getService(req.app.get('prisma'));
    const currentToken = req.cookies?.refreshToken;
    const sessions = await service.getSessions(req.user.userId, currentToken);
    return success(res, sessions);
  } catch (err) {
    next(err);
  }
}

async function revokeSession(req, res, next) {
  try {
    const { id } = req.params;
    const service = getService(req.app.get('prisma'));
    await service.revokeSession(req.user.userId, id);
    return success(res, { message: 'Session revoked' });
  } catch (err) {
    if (err.code === 'NOT_FOUND') {
      return error(res, err.code, err.message, err.statusCode);
    }
    next(err);
  }
}

async function revokeAllSessions(req, res, next) {
  try {
    const service = getService(req.app.get('prisma'));
    const currentToken = req.cookies?.refreshToken;
    const count = await service.revokeAllSessions(req.user.userId, currentToken);
    return success(res, { message: `Revoked ${count} session(s)` });
  } catch (err) {
    next(err);
  }
}

async function updateNotificationPreferences(req, res, next) {
  try {
    const { emailNotifications } = req.body;
    if (typeof emailNotifications !== 'boolean') {
      return error(res, 'VALIDATION_ERROR', 'emailNotifications must be a boolean');
    }
    const service = getService(req.app.get('prisma'));
    const user = await service.updateNotificationPreferences(req.user.userId, emailNotifications);
    return success(res, user);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getProfile, updateProfile, deleteAccount, changePassword, getUsage,
  setup2FA, verify2FASetup, disable2FA,
  getSessions, revokeSession, revokeAllSessions,
  updateNotificationPreferences,
};
