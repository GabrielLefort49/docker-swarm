const { createServer } = require('./server');

const port = Number.parseInt(process.env.PORT ?? '3000', 10);
const host = '0.0.0.0';

if (Number.isNaN(port) || port <= 0) {
  throw new Error('PORT must be a positive integer.');
}

const server = createServer();

server.listen(port, host, () => {
  console.log(JSON.stringify({
    level: 'info',
    event: 'server_started',
    host,
    port,
    time: new Date().toISOString()
  }));
});
