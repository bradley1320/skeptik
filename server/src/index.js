const { app, prisma } = require('./app');
const config = require('./config');

const server = app.listen(config.port, () => {
  console.log(`[Skeptik] Server running on port ${config.port}`);
  console.log(`[Skeptik] Health check: http://localhost:${config.port}/api/health`);
});

// Last line of defence. Node's default for an unhandled rejection is to throw, which takes the
// whole process down mid-request — a single slow query should not be able to do that. Log it
// (Sentry picks these up via its global handlers) and keep serving.
process.on('unhandledRejection', (reason) => {
  console.error('[Skeptik] Unhandled promise rejection:', reason);
});

// An uncaught exception leaves the process in an unknown state, so here we do exit — but only
// after giving in-flight requests a chance to finish and the logger a chance to flush.
process.on('uncaughtException', (err) => {
  console.error('[Skeptik] Uncaught exception:', err);
  server.close(() => process.exit(1));
  setTimeout(() => process.exit(1), 10000).unref();
});

// Railway sends SIGTERM on redeploy; drain in-flight requests, then release the Prisma pool.
function shutdown(signal) {
  return () => {
    console.log(`[Skeptik] ${signal} received, shutting down`);
    server.close(async () => {
      try {
        await prisma.$disconnect();
      } catch {
        // Already closing — nothing useful left to do.
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 10000).unref();
  };
}

process.on('SIGTERM', shutdown('SIGTERM'));
process.on('SIGINT', shutdown('SIGINT'));
