const Sentry = require('@sentry/node');

function errorHandler(err, req, res, next) {
  console.error(`[ERROR] ${err.message}`);

  // JSON parse errors
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Invalid JSON in request body',
    });
  }

  // Body too large
  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      error: 'PAYLOAD_TOO_LARGE',
      message: 'Request body exceeds the 100KB limit.',
    });
  }

  // Prisma unique constraint violation
  if (err.code === 'P2002') {
    return res.status(409).json({
      error: 'CONFLICT',
      message: 'A record with this value already exists.',
    });
  }

  // Prisma record not found
  if (err.code === 'P2025') {
    return res.status(404).json({
      error: 'NOT_FOUND',
      message: 'Record not found.',
    });
  }

  // Custom errors with statusCode
  const statusCode = err.statusCode || 500;

  if (statusCode >= 500) {
    Sentry.captureException(err);
  }

  const message =
    process.env.NODE_ENV === 'production'
      ? 'An unexpected error occurred.'
      : err.message;

  res.status(statusCode).json({
    error: err.errorCode || 'INTERNAL_ERROR',
    message,
  });
}

module.exports = errorHandler;
