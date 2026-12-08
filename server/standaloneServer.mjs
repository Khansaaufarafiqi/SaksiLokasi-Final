import http from 'node:http';
import { createLocalBackendHandler } from './localBackendPlugin.js';

const PORT = Number(process.env.PORT || 3001);
const handler = createLocalBackendHandler();

const server = http.createServer((req, res) => {
  handler(req, res, () => {
    res.statusCode = 404;
    res.end('Not found');
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[SaksiLokasi Local Backend] berjalan di http://localhost:${PORT}`);
});
