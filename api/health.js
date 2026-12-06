import { randomUUID } from 'node:crypto';

function makeRequestId() {
  return `req_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  for (const [key, value] of Object.entries(extraHeaders)) {
    res.setHeader(key, value);
  }
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    res.status(statusCode).json(payload);
    return;
  }
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
}

export default function handler(req, res) {
  const requestId = makeRequestId();
  const method = String(req?.method || 'GET').toUpperCase();

  if (method !== 'GET' && method !== 'HEAD') {
    sendJson(
      res,
      405,
      {
        error: {
          code: 'METHOD_NOT_ALLOWED',
          message: 'Only GET requests are supported on /api/health.',
          request_id: requestId,
        },
      },
      { Allow: 'GET, HEAD', 'X-Request-Id': requestId }
    );
    return;
  }

  if (method === 'HEAD') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Request-Id', requestId);
    res.statusCode = 200;
    res.end();
    return;
  }

  sendJson(
    res,
    200,
    {
      data: {
        status: 'ok',
        service: 'appledger-portfolio',
        owner: 'Md Atiqur Rahman',
        timestamp: new Date().toISOString(),
      },
      meta: {
        request_id: requestId,
      },
    },
    { 'X-Request-Id': requestId }
  );
}
