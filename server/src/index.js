const { app } = require('./app');
const config = require('./config');

app.listen(config.port, () => {
  console.log(`[ScamShield] Server running on port ${config.port}`);
  console.log(`[ScamShield] Health check: http://localhost:${config.port}/api/health`);
});
