import http from 'node:http';
import rpcHandler from '../api/_handler';

const PORT = Number(process.env.PORT || 8080);

/**
 * Portable Node.js HTTP server for Google Cloud Run (asia-south1) or any container host.
 * Avoids vendor lock-in to Vercel Hobby and keeps all api/_lib handlers unchanged.
 */
const server = http.createServer(async (req, res) => {
  const url = (req.url || '/').split('?')[0];

  // Security headers for direct container serving
  res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');

  if (url === '/healthz' || url === '/api/health') {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        ok: true,
        service: 'indexhms-api',
        region: process.env.CLOUD_REGION || 'asia-south1',
        env: process.env.NODE_ENV || 'production',
        ts: new Date().toISOString()
      })
    );
    return;
  }

  if (url === '/api/rpc') {
    await rpcHandler(req, res);
    return;
  }

  res.statusCode = 404;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ ok: false, error: { code: 'not-found', message: 'Route not found.' } }));
});

server.listen(PORT, '0.0.0.0', () => {
  console.info(JSON.stringify({ event: 'server_listen', port: PORT, region: process.env.CLOUD_REGION || 'asia-south1' }));
});
