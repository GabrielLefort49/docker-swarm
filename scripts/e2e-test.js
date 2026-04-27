const assert = require('node:assert/strict');

async function getJson(pathname, expectedStatus) {
  const baseUrl = process.env.APP_BASE_URL;

  if (!baseUrl) {
    throw new Error('APP_BASE_URL is required.');
  }

  const response = await fetch(`${baseUrl}${pathname}`);
  const contentType = response.headers.get('content-type') || '';

  assert.equal(response.status, expectedStatus, `${pathname} should return ${expectedStatus}`);
  assert.match(contentType, /^application\/json\b/, `${pathname} should return JSON`);

  return response.json();
}

async function main() {
  const health = await getJson('/health', 200);
  assert.deepEqual(health, { status: 'OK' }, '/health payload is not correct');

  const root = await getJson('/', 200);
  assert.equal(typeof root.hostname, 'string', '/ should return a hostname string');
  assert.ok(root.hostname.length > 0, 'hostname should not be empty');

  const missing = await getJson('/missing', 404);
  assert.deepEqual(missing, { error: 'Not Found' }, '/missing payload is not correct');

  console.log('E2E test OK');
  console.log(`GET /health -> ${JSON.stringify(health)}`);
  console.log(`GET / -> ${JSON.stringify(root)}`);
  console.log(`GET /missing -> ${JSON.stringify(missing)}`);
}

main().catch((error) => {
  console.error('E2E test failed');
  console.error(error);
  process.exit(1);
});
