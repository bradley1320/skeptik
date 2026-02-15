const { app } = require('./app');
const config = require('./config');

app.listen(config.port, () => {
  console.log(`[Skeptik] Server running on port ${config.port}`);
  console.log(`[Skeptik] Health check: http://localhost:${config.port}/api/health`);
});
