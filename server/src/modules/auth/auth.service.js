const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const config = require('../../config');

const SALT_ROUNDS = 12;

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

    const user = await this.prisma.user.create({
      data: { email: normalizedEmail, passwordHash },
    });

    const tokens = await this._generateTokens(user);

    return {
      user: { id: user.id, email: user.email, tier: user.tier, createdAt: user.createdAt },
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async login(email, password) {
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

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      const err = new Error('Invalid email or password');
      err.code = 'INVALID_CREDENTIALS';
      err.statusCode = 401;
      throw err;
    }

    const tokens = await this._generateTokens(user);

    return {
      user: { id: user.id, email: user.email, tier: user.tier, createdAt: user.createdAt },
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async refresh(refreshToken) {
    if (!refreshToken) {
      const err = new Error('Invalid or expired refresh token');
      err.code = 'INVALID_TOKEN';
      err.statusCode = 401;
      throw err;
    }

    const record = await this.prisma.refreshToken.findUnique({
      where: { token: refreshToken },
    });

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
      { userId: user.id, email: user.email, tier: user.tier },
      config.jwt.accessSecret,
      { expiresIn: config.jwt.accessExpiresIn }
    );

    return { accessToken };
  }

  async logout(refreshToken) {
    if (!refreshToken) return;

    await this.prisma.refreshToken.deleteMany({
      where: { token: refreshToken },
    });
  }

  async _generateTokens(user) {
    const accessToken = jwt.sign(
      { userId: user.id, email: user.email, tier: user.tier },
      config.jwt.accessSecret,
      { expiresIn: config.jwt.accessExpiresIn }
    );

    const refreshTokenRecord = await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: 'placeholder',
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    const refreshToken = jwt.sign(
      { userId: user.id, tokenId: refreshTokenRecord.id },
      config.jwt.refreshSecret,
      { expiresIn: config.jwt.refreshExpiresIn }
    );

    await this.prisma.refreshToken.update({
      where: { id: refreshTokenRecord.id },
      data: { token: refreshToken },
    });

    return { accessToken, refreshToken };
  }
}

module.exports = AuthService;
