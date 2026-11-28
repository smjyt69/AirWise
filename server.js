import { createApp } from './src/app.js';

const PORT = Number(process.env.PORT) || 8080;
const SHUTDOWN_GRACE_MS = 5000;

const server = createApp();
server.listen(PORT, '0.0.0.0', () => {
  console.log(`AirWise listening on port ${PORT}`);
  console.log(
    process.env.GEMINI_API_KEY
      ? 'Gemini: key found, AI features enabled.'
      : 'Gemini: GEMINI_API_KEY is empty or missing, AI features are OFF (rule-based plan only).',
  );
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), SHUTDOWN_GRACE_MS).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
