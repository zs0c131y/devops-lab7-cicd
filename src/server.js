'use strict';

const http = require('node:http');
const { createApp, buildInfo } = require('./app');

const port = Number(process.env.PORT) || 3000;
const server = http.createServer(createApp());

server.listen(port, () => {
  const info = buildInfo();
  console.log(
    `lab7-cicd ${info.version} (${info.commit}, build ${info.build}, ${info.environment}) listening on port ${port}`,
  );
});

function shutdown(signal) {
  console.log(`${signal} received, closing server`);
  server.close(() => process.exit(0));
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
