const assert = require('node:assert/strict');

const { createServer } = require('../src/server');

async function startServer() {
  const server = createServer();

  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });

  const address = server.address();

  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}`
  };
}

async function stopServer(server) {
  await new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

async function runTest(name, fn) {
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    console.error(error);
    process.exitCode = 1;
  }
}

async function testRootEndpoint() {
  const { server, baseUrl } = await startServer();

  try {
    const response = await fetch(`${baseUrl}/`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'application/json; charset=utf-8');
    assert.equal(typeof body.hostname, 'string');
    assert.ok(body.hostname.length > 0);
  } finally {
    await stopServer(server);
  }
}

async function testHealthEndpoint() {
  const { server, baseUrl } = await startServer();

  try {
    const response = await fetch(`${baseUrl}/health`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(body, { status: 'OK' });
  } finally {
    await stopServer(server);
  }
}

async function testMissingEndpoint() {
  const { server, baseUrl } = await startServer();

  try {
    const response = await fetch(`${baseUrl}/missing`);
    const body = await response.json();

    assert.equal(response.status, 404);
    assert.deepEqual(body, { error: 'Not Found' });
  } finally {
    await stopServer(server);
  }
}

async function main() {
  await runTest('GET / returns hostname JSON', testRootEndpoint);
  await runTest('GET /health returns OK JSON', testHealthEndpoint);
  await runTest('Unknown routes return JSON 404', testMissingEndpoint);

  if (process.exitCode) {
    process.exit(process.exitCode);
  }

  console.log('All tests passed.');
}

main().catch((error) => {
  console.error('Unexpected test runner failure');
  console.error(error);
  process.exit(1);
});
