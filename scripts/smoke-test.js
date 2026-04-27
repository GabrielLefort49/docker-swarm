const assert = require('node:assert/strict');

async function main() {
  const baseUrl = process.env.APP_BASE_URL;

  if (!baseUrl) {
    throw new Error('APP_BASE_URL is required.');
  }

  const healthResponse = await fetch(`${baseUrl}/health`);
  assert.equal(healthResponse.status, 200, 'GET /health must return 200');

  const rootResponse = await fetch(`${baseUrl}/`);
  assert.equal(rootResponse.status, 200, 'GET / must return 200');

  const rootBody = await rootResponse.json();
  assert.equal(typeof rootBody.hostname, 'string', 'GET / must return a hostname string');
  assert.ok(rootBody.hostname.length > 0, 'hostname must not be empty');

  console.log('Smoke test OK');
  console.log(`GET /health -> ${healthResponse.status}`);
  console.log(`GET / -> hostname=${rootBody.hostname}`);
}

main().catch((error) => {
  console.error('Smoke test failed');
  console.error(error);
  process.exit(1);
});
