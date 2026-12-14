const config = require('../../config');
const { success, error } = require('../../utils/responses');

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/',
};

const TRUSTED_DEVICE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  maxAge: 30 * 24 * 60 * 60 * 1000,
  path: '/',
};

function makeController(authService) {
  async function register(req, res, next) {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return error(res, 'VALIDATION_ERROR', 'Email and password are required', 400);
      }

      const emailRegex = /^[a-zA-Z0-9._%+\-']+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/;
      if (!emailRegex.test(email.trim())) {
        return error(res, 'VALIDATION_ERROR', 'Invalid email format', 400);
      }

      if (password.length < 8) {
        return error(res, 'VALIDATION_ERROR', 'Password must be at least 8 characters', 400);
      }

      if (!/\d/.test(password)) {
        return error(res, 'VALIDATION_ERROR', 'Password must contain at least one number', 400);
      }

      if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
        return error(res, 'VALIDATION_ERROR', 'Password must contain at least one special character', 400);
      }

      if (!/[a-z]/.test(password)) {
        return error(res, 'VALIDATION_ERROR', 'Password must contain at least one lowercase letter', 400);
      }

      if (!/[A-Z]/.test(password)) {
        return error(res, 'VALIDATION_ERROR', 'Password must contain at least one uppercase letter', 400);
      }

      const result = await authService.register(email, password);

      return success(res, { message: result.message, email: result.email }, 201);
    } catch (err) {
      if (err.code === 'EMAIL_EXISTS') {
        return error(res, err.code, err.message, err.statusCode);
      }
      next(err);
    }
  }

  async function login(req, res, next) {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return error(res, 'VALIDATION_ERROR', 'Email and password are required', 400);
      }

      const emailRegex = /^[a-zA-Z0-9._%+\-']+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/;
      if (!emailRegex.test(email.trim())) {
        return error(res, 'VALIDATION_ERROR', 'Invalid email format', 400);
      }

      const trustedDeviceToken = req.cookies?.trustedDevice;
      const result = await authService.login(email, password, trustedDeviceToken);

      if (result.requires2FA) {
        return success(res, { requires2FA: true, tempToken: result.tempToken });
      }

      res.cookie('refreshToken', result.refreshToken, COOKIE_OPTIONS);
      return success(res, { user: result.user, accessToken: result.accessToken });
    } catch (err) {
      if (err.code === 'INVALID_CREDENTIALS' || err.code === 'GOOGLE_ACCOUNT' || err.code === 'EMAIL_NOT_VERIFIED') {
        return error(res, err.code, err.message, err.statusCode);
      }
      next(err);
    }
  }

  async function refresh(req, res, next) {
    try {
      const refreshToken = req.cookies?.refreshToken;
      const result = await authService.refresh(refreshToken);

      // Rotate: set the new refresh token cookie
      if (result.refreshToken) {
        res.cookie('refreshToken', result.refreshToken, COOKIE_OPTIONS);
      }

      return success(res, { accessToken: result.accessToken });
    } catch (err) {
      if (err.code === 'INVALID_TOKEN' || err.code === 'NO_SESSION') {
        return error(res, err.code, err.message, err.statusCode);
      }
      next(err);
    }
  }

  async function logout(req, res, next) {
    try {
      const refreshToken = req.cookies?.refreshToken;
      await authService.logout(refreshToken);
      res.clearCookie('refreshToken', { path: '/' });
      // The trustedDevice cookie deliberately survives logout. Clearing it made "remember this
      // device for 30 days" mean "until you log out" — which is exactly when it should apply.
      // Safe to keep, because revocation is server-side: changing a password, disabling 2FA,
      // revoking sessions and resetting a password all delete the trustedDevice rows, after
      // which the cookie matches nothing. Login also re-checks the hash, the owning user, and
      // the expiry on every use.
      return success(res, { message: 'Logged out successfully' });
    } catch (err) {
      next(err);
    }
  }

  async function verifyEmail(req, res, next) {
    try {
      const { token } = req.query;

      if (!token) {
        return error(res, 'VALIDATION_ERROR', 'Verification token is required', 400);
      }

      const result = await authService.verifyEmail(token);
      return success(res, result);
    } catch (err) {
      if (err.code === 'INVALID_TOKEN' || err.code === 'TOKEN_EXPIRED') {
        return error(res, err.code, err.message, err.statusCode);
      }
      next(err);
    }
  }

  // Unauthenticated counterpart, for users locked out by an expired verification link.
  async function resendVerificationPublic(req, res, next) {
    try {
      const { email } = req.body;

      if (!email) {
        return error(res, 'VALIDATION_ERROR', 'Email is required', 400);
      }

      const emailRegex = /^[a-zA-Z0-9._%+\-']+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/;
      if (!emailRegex.test(email.trim())) {
        return error(res, 'VALIDATION_ERROR', 'Invalid email format', 400);
      }

      await authService.resendVerificationByEmail(email);

      // Always return success to prevent email enumeration
      return success(res, {
        message: 'If that email needs verifying, a new link has been sent.',
      });
    } catch (err) {
      next(err);
    }
  }

  async function resendVerification(req, res, next) {
    try {
      const result = await authService.resendVerification(req.user.userId);
      return success(res, result);
    } catch (err) {
      if (err.code === 'NOT_FOUND' || err.code === 'ALREADY_VERIFIED') {
        return error(res, err.code, err.message, err.statusCode);
      }
      next(err);
    }
  }

  async function forgotPassword(req, res, next) {
    try {
      const { email } = req.body;

      if (!email) {
        return error(res, 'VALIDATION_ERROR', 'Email is required', 400);
      }

      const emailRegex = /^[a-zA-Z0-9._%+\-']+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/;
      if (!emailRegex.test(email.trim())) {
        return error(res, 'VALIDATION_ERROR', 'Invalid email format', 400);
      }

      await authService.forgotPassword(email);

      // Always return success to prevent email enumeration
      return success(res, { message: 'If an account with that email exists, a password reset link has been sent.' });
    } catch (err) {
      next(err);
    }
  }

  async function resetPassword(req, res, next) {
    try {
      const { token, password } = req.body;

      if (!token) {
        return error(res, 'VALIDATION_ERROR', 'Reset token is required', 400);
      }

      if (!password) {
        return error(res, 'VALIDATION_ERROR', 'Password is required', 400);
      }

      if (password.length < 8) {
        return error(res, 'VALIDATION_ERROR', 'Password must be at least 8 characters', 400);
      }

      if (!/\d/.test(password)) {
        return error(res, 'VALIDATION_ERROR', 'Password must contain at least one number', 400);
      }

      if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
        return error(res, 'VALIDATION_ERROR', 'Password must contain at least one special character', 400);
      }

      if (!/[a-z]/.test(password)) {
        return error(res, 'VALIDATION_ERROR', 'Password must contain at least one lowercase letter', 400);
      }

      if (!/[A-Z]/.test(password)) {
        return error(res, 'VALIDATION_ERROR', 'Password must contain at least one uppercase letter', 400);
      }

      await authService.resetPassword(token, password);

      return success(res, { message: 'Password has been reset successfully.' });
    } catch (err) {
      if (err.code === 'INVALID_TOKEN' || err.code === 'TOKEN_EXPIRED') {
        return error(res, err.code, err.message, err.statusCode);
      }
      next(err);
    }
  }

  async function googleLogin(req, res, next) {
    try {
      const { credential } = req.body;

      if (!credential) {
        return error(res, 'VALIDATION_ERROR', 'Google credential is required', 400);
      }

      const result = await authService.googleLogin(credential);

      res.cookie('refreshToken', result.refreshToken, COOKIE_OPTIONS);
      return success(res, { user: result.user, accessToken: result.accessToken });
    } catch (err) {
      if (['INVALID_GOOGLE_TOKEN', 'EMAIL_EXISTS_LOCAL', 'GOOGLE_NOT_CONFIGURED', 'GOOGLE_ACCOUNT'].includes(err.code)) {
        return error(res, err.code, err.message, err.statusCode);
      }
      next(err);
    }
  }

  async function verify2FA(req, res, next) {
    try {
      const { tempToken, code, rememberDevice } = req.body;

      if (!tempToken || !code) {
        return error(res, 'VALIDATION_ERROR', 'Token and code are required', 400);
      }

      const result = await authService.verify2FA(tempToken, code, !!rememberDevice);

      res.cookie('refreshToken', result.refreshToken, COOKIE_OPTIONS);
      if (result.trustedDeviceToken) {
        res.cookie('trustedDevice', result.trustedDeviceToken, TRUSTED_DEVICE_COOKIE_OPTIONS);
      }
      return success(res, { user: result.user, accessToken: result.accessToken });
    } catch (err) {
      if (err.code === 'INVALID_TOKEN' || err.code === 'INVALID_CODE') {
        return error(res, err.code, err.message, err.statusCode);
      }
      next(err);
    }
  }

  return { register, login, googleLogin, verify2FA, refresh, logout, verifyEmail, resendVerification, resendVerificationPublic, forgotPassword, resetPassword };
}

module.exports = makeController;
