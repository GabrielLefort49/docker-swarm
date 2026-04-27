const http = require('node:http');
const os = require('node:os');

function log(level, message, extra = {}) {
  console.log(JSON.stringify({
    level,
    message,
    ...extra
  }));
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8'
  });
  response.end(JSON.stringify(payload));
}

function createServer() {
  return http.createServer((request, response) => {
    response.on('finish', () => {
      log('info', 'http_request', {
        method: request.method,
        path: request.url,
        statusCode: response.statusCode
      });
    });

    if (request.method === 'GET' && request.url === '/') {
      return sendJson(response, 200, {
        hostname: os.hostname()
      });
    }

    if (request.method === 'GET' && request.url === '/health') {
      return sendJson(response, 200, {
        status: 'OK'
      });
    }

    return sendJson(response, 404, {
      error: 'Not Found'
    });
  });
}

module.exports = {
  createServer
};
