const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const config = require('../../config');
const { sendVerificationEmail, sendPasswordResetEmail } = require('../../services/email');
const { timingSafeVerifyTOTP } = require('../../utils/totp');

const googleClient = config.google.clientId ? new OAuth2Client(config.google.clientId) : null;

const SALT_ROUNDS = 12;
const VERIFY_TOKEN_EXPIRY_HOURS = 24;
const RESET_TOKEN_EXPIRY_HOURS = 1;
const TRUSTED_DEVICE_EXPIRY_DAYS = 30;

/**
 * A short grace period for tokens that were just rotated.
 *
 * Refreshing rotates the refresh token: the old row is deleted and the replacement is handed back
 * in a Set-Cookie. That is safe only if the response actually reaches the browser — and sometimes
 * it cannot. Double-clicking reload cancels the first navigation, so its document is torn down
 * before the response is processed. The request still reached us and still rotated the token, but
 * the replacement cookie is discarded. The browser is left holding a token we have deleted, and
 * every subsequent request fails: the retry, the next page load, and every load after a browser
 * restart, because the dead cookie outlives the session by seven days. Only logging in again
 * cleared it.
 *
 * So a rotation is remembered briefly, keyed by the token it replaced, and presenting a
 * superseded token within the window returns the same pair again instead of an error. Rotation
 * becomes idempotent for as long as a lost response could plausibly be retried, which is all the
 * race ever needed.
 *
 * This lives in memory, so it is per-process and does not survive a restart. That is a real
 * limitation with more than one instance, and the durable form is a column on RefreshToken — but
 * this is the whole fix on a single instance, and the worst case is the behaviour we had before.
 *
 * It does not weaken anything: rotation here has never detected token theft (a rejected token
 * revokes nothing), so replaying one for a minute gives an attacker nothing they did not have.
 */
const ROTATION_GRACE_MS = 60 * 1000;
const ROTATION_GRACE_MAX = 1000;
const recentRotations = new Map();

function rememberRotation(oldToken, result) {
  // Bounded, and pruned oldest-first — Map preserves insertion order, and entries are inserted in
  // expiry order because the window is fixed.
  if (recentRotations.size >= ROTATION_GRACE_MAX) {
    const oldest = recentRotations.keys().next().value;
    recentRotations.delete(oldest);
  }
  recentRotations.set(oldToken, { ...result, expiresAt: Date.now() + ROTATION_GRACE_MS });
}

function replayRotation(oldToken) {
  const entry = recentRotations.get(oldToken);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    recentRotations.delete(oldToken);
    return null;
  }
  return { accessToken: entry.accessToken, refreshToken: entry.refreshToken };
}

// Exported for tests; nothing in the application clears this by hand.
function _clearRotationGrace() {
  recentRotations.clear();
}

class AuthService {
  constructor(prisma) {
    this.prisma = prisma;
  }

  async register(email, password) {
    const normalizedEmail = email.trim().toLowerCase();

    const existing = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existing) {
      const err = new Error('An account with this email already exists');
      err.code = 'EMAIL_EXISTS';
      err.statusCode = 409;
      throw err;
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    const rawToken = crypto.randomBytes(32).toString('hex');
    const verifyToken = crypto.createHash('sha256').update(rawToken).digest('hex');
    const verifyTokenExp = new Date(Date.now() + VERIFY_TOKEN_EXPIRY_HOURS * 60 * 60 * 1000);

    const user = await this.prisma.user.create({
      data: { email: normalizedEmail, passwordHash, verifyToken, verifyTokenExp },
    });

    // Fire-and-forget — registration doesn't fail if email fails
    sendVerificationEmail(normalizedEmail, rawToken).catch((err) => {
      console.error('Failed to send verification email:', err.message);
    });

    return {
      message: 'Account created. Please check your email to verify your account before logging in.',
      email: user.email,
    };
  }

  async login(email, password, trustedDeviceToken) {
    const normalizedEmail = email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      const err = new Error('Invalid email or password');
      err.code = 'INVALID_CREDENTIALS';
      err.statusCode = 401;
      throw err;
    }

    if (user.authProvider === 'GOOGLE') {
      const err = new Error('This account uses Google sign-in. Please use the Google button to log in.');
      err.code = 'GOOGLE_ACCOUNT';
      err.statusCode = 400;
      throw err;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      const err = new Error('Invalid email or password');
      err.code = 'INVALID_CREDENTIALS';
      err.statusCode = 401;
      throw err;
    }

    if (!user.emailVerified) {
      const err = new Error('Please verify your email before logging in. Check your inbox for a verification link.');
      err.code = 'EMAIL_NOT_VERIFIED';
      err.statusCode = 403;
      throw err;
    }

    // If 2FA is enabled, check for a trusted device cookie first
    if (user.twoFactorEnabled) {
      if (trustedDeviceToken) {
        const tokenHash = crypto.createHash('sha256').update(trustedDeviceToken).digest('hex');
        const trusted = await this.prisma.trustedDevice.findFirst({
          where: { tokenHash, userId: user.id, expiresAt: { gt: new Date() } },
        });
        if (trusted) {
          const tokens = await this._generateTokens(user);
          return {
            user: { id: user.id, email: user.email, emailVerified: user.emailVerified, authProvider: user.authProvider, createdAt: user.createdAt },
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
          };
        }
      }

      const tempToken = jwt.sign(
        { userId: user.id, purpose: '2fa' },
        config.jwt.twoFactorSecret,
        { expiresIn: '5m' }
      );
      return { requires2FA: true, tempToken };
    }

    const tokens = await this._generateTokens(user);

    return {
      user: { id: user.id, email: user.email, emailVerified: user.emailVerified, authProvider: user.authProvider, createdAt: user.createdAt },
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async verify2FA(tempToken, code, rememberDevice) {
    let decoded;
    try {
      decoded = jwt.verify(tempToken, config.jwt.twoFactorSecret, { algorithms: ['HS256'] });
    } catch {
      const err = new Error('Invalid or expired 2FA token');
      err.code = 'INVALID_TOKEN';
      err.statusCode = 401;
      throw err;
    }

    if (decoded.purpose !== '2fa') {
      const err = new Error('Invalid token');
      err.code = 'INVALID_TOKEN';
      err.statusCode = 401;
      throw err;
    }

    const user = await this.prisma.user.findUnique({ where: { id: decoded.userId } });
    if (!user || !user.twoFactorEnabled || !user.twoFactorSecret) {
      const err = new Error('Invalid token');
      err.code = 'INVALID_TOKEN';
      err.statusCode = 401;
      throw err;
    }

    if (!timingSafeVerifyTOTP(code, user.twoFactorSecret)) {
      const err = new Error('Invalid TOTP code');
      err.code = 'INVALID_CODE';
      err.statusCode = 400;
      throw err;
    }

    const tokens = await this._generateTokens(user);

    const result = {
      user: { id: user.id, email: user.email, emailVerified: user.emailVerified, authProvider: user.authProvider, createdAt: user.createdAt },
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };

    if (rememberDevice) {
      const rawDeviceToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawDeviceToken).digest('hex');
      await this.prisma.trustedDevice.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt: new Date(Date.now() + TRUSTED_DEVICE_EXPIRY_DAYS * 24 * 60 * 60 * 1000),
        },
      });
      result.trustedDeviceToken = rawDeviceToken;
    }

    return result;
  }

  async googleLogin(idToken) {
    if (!googleClient) {
      const err = new Error('Google login is not configured');
      err.code = 'GOOGLE_NOT_CONFIGURED';
      err.statusCode = 500;
      throw err;
    }

    let payload;
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken,
        audience: config.google.clientId,
      });
      payload = ticket.getPayload();
    } catch {
      const err = new Error('Invalid Google token');
      err.code = 'INVALID_GOOGLE_TOKEN';
      err.statusCode = 401;
      throw err;
    }

    // Google will mint a token for an address the user has not proven they own. Trusting it
    // would create an account with emailVerified: true and walk straight past requireVerified —
    // and two identities collapsing into one account means shared scan history.
    if (!payload.email || payload.email_verified !== true) {
      const err = new Error('Invalid Google token');
      err.code = 'INVALID_GOOGLE_TOKEN';
      err.statusCode = 401;
      throw err;
    }

    const email = payload.email.toLowerCase();

    let user = await this.prisma.user.findUnique({ where: { email } });

    if (user && user.authProvider === 'LOCAL') {
      const err = new Error('An account with this email already exists. Please log in with your password.');
      err.code = 'EMAIL_EXISTS_LOCAL';
      err.statusCode = 409;
      throw err;
    }

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email,
          authProvider: 'GOOGLE',
          emailVerified: true,
        },
      });
    }

    const tokens = await this._generateTokens(user);

    return {
      user: { id: user.id, email: user.email, emailVerified: user.emailVerified, authProvider: user.authProvider, createdAt: user.createdAt },
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async refresh(refreshToken) {
    // No cookie at all is the only proof that there is no session. A cookie we reject is not:
    // rotation deletes the old row, so two page loads racing with the same cookie leave the
    // loser holding a token that no longer exists even though the session is perfectly alive.
    // The client relies on this distinction to decide whether to stop trying — see
    // client/src/utils/session.js.
    if (!refreshToken) {
      const err = new Error('No session');
      err.code = 'NO_SESSION';
      err.statusCode = 401;
      throw err;
    }

    const record = await this.prisma.refreshToken.findUnique({
      where: { token: refreshToken },
    });

    // The row is gone. If we rotated it moments ago, the caller is holding a token whose
    // replacement never reached it — hand back the same replacement rather than an error.
    if (!record) {
      const replayed = replayRotation(refreshToken);
      if (replayed) return replayed;
    }

    if (!record || record.expiresAt < new Date()) {
      // Clean up expired record if it exists
      if (record) {
        await this.prisma.refreshToken.delete({ where: { id: record.id } });
      }
      const err = new Error('Invalid or expired refresh token');
      err.code = 'INVALID_TOKEN';
      err.statusCode = 401;
      throw err;
    }

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, config.jwt.refreshSecret, { algorithms: ['HS256'] });
    } catch {
      await this.prisma.refreshToken.delete({ where: { id: record.id } });
      const err = new Error('Invalid or expired refresh token');
      err.code = 'INVALID_TOKEN';
      err.statusCode = 401;
      throw err;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: decoded.userId },
    });

    if (!user) {
      await this.prisma.refreshToken.delete({ where: { id: record.id } });
      const err = new Error('Invalid or expired refresh token');
      err.code = 'INVALID_TOKEN';
      err.statusCode = 401;
      throw err;
    }

    const accessToken = jwt.sign(
      { userId: user.id, email: user.email },
      config.jwt.accessSecret,
      { expiresIn: config.jwt.accessExpiresIn }
    );

    // Rotate: delete old refresh token and issue a new one.
    //
    // deleteMany rather than delete, because two requests carrying the same cookie can both get
    // past the lookup above and only one can win the delete. `delete` raises Prisma's P2025,
    // which the error handler turns into a 404 NOT_FOUND — a database detail leaking out of a
    // public endpoint, and a code the client has no reason to understand. Losing this race means
    // exactly what losing the earlier one means, so report it identically and let the client
    // retry with the token the winner just issued.
    //
    // The new token is signed before the transaction, so its row is created with the real value.
    // It used to be created as the literal 'placeholder' and updated afterwards: token is
    // @unique, so two users refreshing at the same moment collided on that value (P2002, a 409
    // that signed the loser out), and a crash between the two writes left a 'placeholder' row
    // that failed every later rotation for every user.
    const tokenId = crypto.randomUUID();
    const newRefreshToken = jwt.sign(
      { userId: user.id, tokenId },
      config.jwt.refreshSecret,
      { expiresIn: config.jwt.refreshExpiresIn }
    );

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.refreshToken.deleteMany({ where: { id: record.id } });
      if (count === 0) {
        // The winner is mid-flight and may not have recorded its rotation yet, so there is
        // nothing to replay. The client retries, and by then there will be.
        const err = new Error('Invalid or expired refresh token');
        err.code = 'INVALID_TOKEN';
        err.statusCode = 401;
        throw err;
      }
      await tx.refreshToken.create({
        data: {
          id: tokenId,
          userId: user.id,
          token: newRefreshToken,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });
    });

    const result = { accessToken, refreshToken: newRefreshToken };
    rememberRotation(refreshToken, result);
    return result;
  }

  async logout(refreshToken) {
    if (!refreshToken) return;

    await this.prisma.refreshToken.deleteMany({
      where: { token: refreshToken },
    });
  }

  async verifyEmail(rawToken) {
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

    const user = await this.prisma.user.findUnique({
      where: { verifyToken: hashedToken },
    });

    if (!user) {
      const err = new Error('Invalid or expired verification token');
      err.code = 'INVALID_TOKEN';
      err.statusCode = 400;
      throw err;
    }

    if (user.emailVerified) {
      return { message: 'Email already verified' };
    }

    if (user.verifyTokenExp < new Date()) {
      const err = new Error('Verification token has expired');
      err.code = 'TOKEN_EXPIRED';
      err.statusCode = 400;
      throw err;
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: true, verifyToken: null, verifyTokenExp: null },
    });

    return { message: 'Email verified successfully' };
  }

  async resendVerification(userId) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      const err = new Error('User not found');
      err.code = 'NOT_FOUND';
      err.statusCode = 404;
      throw err;
    }

    if (user.emailVerified) {
      const err = new Error('Email is already verified');
      err.code = 'ALREADY_VERIFIED';
      err.statusCode = 400;
      throw err;
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const verifyToken = crypto.createHash('sha256').update(rawToken).digest('hex');
    const verifyTokenExp = new Date(Date.now() + VERIFY_TOKEN_EXPIRY_HOURS * 60 * 60 * 1000);

    await this.prisma.user.update({
      where: { id: userId },
      data: { verifyToken, verifyTokenExp },
    });

    await sendVerificationEmail(user.email, rawToken);

    return { message: 'Verification email sent' };
  }

  /**
   * Resend a verification link by email address, for someone who cannot log in.
   * The authenticated variant above is useless to them: login 403s on an unverified account,
   * so they can never obtain the token it requires. Mirrors forgotPassword — always resolves
   * quietly so the endpoint cannot be used to enumerate registered addresses.
   */
  async resendVerificationByEmail(email) {
    const normalizedEmail = email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });

    // Nothing to do for unknown addresses, already-verified accounts, or Google sign-ins
    // (which have no verification step). Caller reports success either way.
    if (!user || user.emailVerified || user.authProvider === 'GOOGLE') {
      return;
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const verifyToken = crypto.createHash('sha256').update(rawToken).digest('hex');
    const verifyTokenExp = new Date(Date.now() + VERIFY_TOKEN_EXPIRY_HOURS * 60 * 60 * 1000);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { verifyToken, verifyTokenExp },
    });

    // This endpoint answers the same whether or not the account exists. An error here would
    // answer differently for real accounts, so a failed send is logged, not returned.
    await sendVerificationEmail(user.email, rawToken).catch((err) => {
      console.error('Failed to send verification email:', err.message);
    });
  }

  async forgotPassword(email) {
    const normalizedEmail = email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    // Silently return to prevent email enumeration (also for Google OAuth users)
    if (!user || user.authProvider === 'GOOGLE') return;

    const rawToken = crypto.randomBytes(32).toString('hex');
    const resetToken = crypto.createHash('sha256').update(rawToken).digest('hex');
    const resetTokenExp = new Date(Date.now() + RESET_TOKEN_EXPIRY_HOURS * 60 * 60 * 1000);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { resetToken, resetTokenExp },
    });

    // Same reason as resendVerificationByEmail: log a failed send rather than reveal the account.
    await sendPasswordResetEmail(normalizedEmail, rawToken).catch((err) => {
      console.error('Failed to send password reset email:', err.message);
    });
  }

  async resetPassword(rawToken, newPassword) {
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

    const user = await this.prisma.user.findUnique({
      where: { resetToken: hashedToken },
    });

    if (!user) {
      const err = new Error('Invalid or expired reset token');
      err.code = 'INVALID_TOKEN';
      err.statusCode = 400;
      throw err;
    }

    if (user.authProvider === 'GOOGLE') {
      const err = new Error('Password reset is not available for Google accounts');
      err.code = 'GOOGLE_ACCOUNT';
      err.statusCode = 400;
      throw err;
    }

    if (user.resetTokenExp < new Date()) {
      const err = new Error('Reset token has expired');
      err.code = 'TOKEN_EXPIRED';
      err.statusCode = 400;
      throw err;
    }

    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);

    // Atomic: update password + revoke all sessions + trusted devices in one transaction
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        // Completing a reset proves control of the mailbox, which is the same thing email
        // verification establishes. Without this, a user whose 24h verification link expired
        // is trapped: login 403s, and resend needs an access token they cannot obtain.
        data: { passwordHash, resetToken: null, resetTokenExp: null, emailVerified: true },
      }),
      this.prisma.refreshToken.deleteMany({
        where: { userId: user.id },
      }),
      this.prisma.trustedDevice.deleteMany({
        where: { userId: user.id },
      }),
    ]);
  }

  async _generateTokens(user) {
    const accessToken = jwt.sign(
      { userId: user.id, email: user.email },
      config.jwt.accessSecret,
      { expiresIn: config.jwt.accessExpiresIn }
    );

    // Generate a random token ID upfront so we can sign the JWT before the DB write
    const tokenId = crypto.randomUUID();
    const refreshToken = jwt.sign(
      { userId: user.id, tokenId },
      config.jwt.refreshSecret,
      { expiresIn: config.jwt.refreshExpiresIn }
    );

    await this.prisma.refreshToken.create({
      data: {
        id: tokenId,
        userId: user.id,
        token: refreshToken,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    return { accessToken, refreshToken };
  }
}

module.exports = AuthService;
module.exports._clearRotationGrace = _clearRotationGrace;
