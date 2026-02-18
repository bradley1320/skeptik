const { success, error } = require('../../utils/responses');
const { UsersService } = require('./users.service');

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
    const { email } = req.body;

    if (email === undefined) {
      return error(res, 'VALIDATION_ERROR', 'No valid fields to update');
    }

    if (typeof email !== 'string' || !email.trim()) {
      return error(res, 'VALIDATION_ERROR', 'Email must be a non-empty string');
    }

    const normalizedEmail = email.trim().toLowerCase();

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalizedEmail)) {
      return error(res, 'VALIDATION_ERROR', 'Invalid email format');
    }

    const service = getService(req.app.get('prisma'));
    const user = await service.updateProfile(req.user.userId, { email: normalizedEmail });

    return success(res, user);
  } catch (err) {
    if (err.code === 'P2002') {
      return error(res, 'CONFLICT', 'Email already in use', 409);
    }
    next(err);
  }
}

async function deleteAccount(req, res, next) {
  try {
    const service = getService(req.app.get('prisma'));
    await service.deleteAccount(req.user.userId);

    return success(res, { message: 'Account deleted successfully' });
  } catch (err) {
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

    const service = getService(req.app.get('prisma'));
    await service.changePassword(req.user.userId, currentPassword, newPassword);

    return success(res, { message: 'Password changed successfully.' });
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
    const used = await service.getMonthlyUsage(req.user.userId);
    const tier = req.user.tier || 'FREE';
    const limit = tier === 'PRO' ? null : 5;

    return success(res, { used, limit, tier });
  } catch (err) {
    next(err);
  }
}

module.exports = { getProfile, updateProfile, deleteAccount, changePassword, getUsage };
