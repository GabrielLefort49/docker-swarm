const http = require('node:http');
const os = require('node:os');

function writeLog(data) {
  console.log(JSON.stringify({
    time: new Date().toISOString(),
    ...data
  }));
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8'
  });
  response.end(JSON.stringify(payload));
}

function notFound(response) {
  sendJson(response, 404, {
    error: 'Not Found'
  });
}

function requestHandler(request, response) {
  response.on('finish', () => {
    writeLog({
      level: 'info',
      event: 'http_request',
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

  return notFound(response);
}

function createServer() {
  return http.createServer(requestHandler);
}

module.exports = {
  createServer
};
