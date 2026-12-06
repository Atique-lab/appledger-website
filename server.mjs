import http from 'node:http';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import healthHandler from './api/health.js';
import defaultContactHandler from './api/contact.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, 'public');
const PUBLIC_DIR_WITH_SEP = PUBLIC_DIR.endsWith(path.sep) ? PUBLIC_DIR : `${PUBLIC_DIR}${path.sep}`;
const MAX_JSON_BODY_BYTES = 16384;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.ico': 'image/x-icon',
};

function adaptVercelResponse(res) {
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (payload) => {
    if (!res.getHeader('Content-Type')) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    res.end(JSON.stringify(payload));
    return res;
  };
  return res;
}

function sendPlainError(res, statusCode, message) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(message);
}

function sendApiJsonError(res, statusCode, code, message) {
  const requestId = `req_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Request-Id', requestId);
  res.end(
    JSON.stringify({
      error: {
        code,
        message,
        request_id: requestId,
      },
      meta: {
        request_id: requestId,
      },
    })
  );
}

function readJsonRequestBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    req.on('data', (chunk) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8');
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        const err = new Error('Payload too large');
        err.code = 'PAYLOAD_TOO_LARGE';
        fail(err);
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      const text = Buffer.concat(chunks).toString('utf8');
      if (text.trim() === '') {
        const err = new Error('Empty JSON body');
        err.code = 'INVALID_JSON';
        reject(err);
        return;
      }
      try {
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          const err = new Error('Body must be a JSON object');
          err.code = 'INVALID_JSON';
          reject(err);
          return;
        }
        resolve(parsed);
      } catch {
        const err = new Error('Malformed JSON');
        err.code = 'INVALID_JSON';
        reject(err);
      }
    });

    req.on('error', (err) => fail(err));
  });
}

function parseByteRange(rangeHeader, totalSize) {
  if (typeof rangeHeader !== 'string' || !rangeHeader.toLowerCase().startsWith('bytes=')) {
    return { valid: false };
  }
  const spec = rangeHeader.slice(6).trim();
  if (!spec || spec.includes(',')) {
    return { valid: false };
  }

  const dashIdx = spec.indexOf('-');
  if (dashIdx === -1) {
    return { valid: false };
  }

  const startStr = spec.slice(0, dashIdx).trim();
  const endStr = spec.slice(dashIdx + 1).trim();

  if (totalSize === 0) {
    return { valid: false };
  }

  // Suffix byte range: bytes=-suffix
  if (startStr === '') {
    if (!/^\d+$/.test(endStr)) {
      return { valid: false };
    }
    const suffixLength = Number(endStr);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
      return { valid: false };
    }
    const start = Math.max(0, totalSize - suffixLength);
    const end = totalSize - 1;
    return { valid: true, start, end };
  }

  if (!/^\d+$/.test(startStr)) {
    return { valid: false };
  }
  const start = Number(startStr);
  if (!Number.isSafeInteger(start) || start < 0 || start >= totalSize) {
    return { valid: false };
  }

  // Open-ended range: bytes=start-
  if (endStr === '') {
    return { valid: true, start, end: totalSize - 1 };
  }

  if (!/^\d+$/.test(endStr)) {
    return { valid: false };
  }
  let end = Number(endStr);
  if (!Number.isSafeInteger(end) || end < start) {
    return { valid: false };
  }
  if (end >= totalSize) {
    end = totalSize - 1;
  }

  return { valid: true, start, end };
}

const CSP_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data:",
  "media-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

function applySecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', CSP_POLICY);
}

export async function createAppServer({ host = '127.0.0.1', port = 3000, contactHandler } = {}) {
  const activeContactHandler = contactHandler || defaultContactHandler;

  const server = http.createServer(async (req, res) => {
    try {
      const rawUrl = typeof req.url === 'string' ? req.url : '/';
      const queryIndex = rawUrl.indexOf('?');
      const rawPathname = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);

      let decodedPathname;
      try {
        decodedPathname = decodeURIComponent(rawPathname);
      } catch {
        sendPlainError(res, 400, 'Bad Request: Invalid URL encoding');
        return;
      }

      if (decodedPathname.includes('\0')) {
        sendPlainError(res, 400, 'Bad Request');
        return;
      }

      // API parity routes
      if (decodedPathname === '/api/health') {
        applySecurityHeaders(res);
        await healthHandler(req, adaptVercelResponse(res));
        return;
      }

      if (decodedPathname === '/api/contact') {
        applySecurityHeaders(res);
        const method = String(req.method || '').toUpperCase();
        const contentType = String(req.headers?.['content-type'] || '')
          .split(';')[0]
          .trim()
          .toLowerCase();

        if (method === 'POST' && contentType === 'application/json' && req.body === undefined) {
          try {
            req.body = await readJsonRequestBody(req, MAX_JSON_BODY_BYTES);
          } catch (err) {
            if (err?.code === 'PAYLOAD_TOO_LARGE') {
              sendApiJsonError(
                res,
                413,
                'PAYLOAD_TOO_LARGE',
                'Request payload exceeds the 16384-byte limit.'
              );
              return;
            }
            sendApiJsonError(res, 400, 'INVALID_JSON', 'Request body must be a valid JSON object.');
            return;
          }
        }

        await activeContactHandler(req, adaptVercelResponse(res));
        return;
      }

      // Static & media file serving
      const method = String(req.method || 'GET').toUpperCase();
      if (method !== 'GET' && method !== 'HEAD') {
        res.setHeader('Allow', 'GET, HEAD');
        sendPlainError(res, 405, 'Method Not Allowed');
        return;
      }

      const normalizedInput = decodedPathname === '' || decodedPathname === '/'
        ? '/index.html'
        : decodedPathname;

      const relativePath = normalizedInput.replace(/^\/+/, '');
      const resolvedPath = path.resolve(PUBLIC_DIR, relativePath);

      if (!resolvedPath.startsWith(PUBLIC_DIR_WITH_SEP)) {
        sendPlainError(res, 403, 'Forbidden');
        return;
      }

      let realPath;
      let stat;
      try {
        realPath = await fsp.realpath(resolvedPath);
        if (!realPath.startsWith(PUBLIC_DIR_WITH_SEP)) {
          sendPlainError(res, 403, 'Forbidden');
          return;
        }
        stat = await fsp.stat(realPath);
      } catch {
        sendPlainError(res, 404, 'Not Found');
        return;
      }

      if (!stat.isFile()) {
        sendPlainError(res, 404, 'Not Found');
        return;
      }

      const ext = path.extname(resolvedPath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const totalSize = stat.size;

      applySecurityHeaders(res);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Type', contentType);

      const rangeHeader = req.headers?.range;
      if (rangeHeader !== undefined) {
        const parsedRange = parseByteRange(rangeHeader, totalSize);
        if (!parsedRange.valid) {
          res.statusCode = 416;
          res.setHeader('Content-Range', `bytes */${totalSize}`);
          res.end();
          return;
        }

        const { start, end } = parsedRange;
        const chunkLength = end - start + 1;
        res.statusCode = 206;
        res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
        res.setHeader('Content-Length', String(chunkLength));

        if (method === 'HEAD') {
          res.end();
          return;
        }

        const stream = fs.createReadStream(realPath, { start, end });
        stream.on('error', () => {
          if (!res.headersSent) {
            sendPlainError(res, 500, 'Internal Server Error');
          } else {
            res.destroy();
          }
        });
        stream.pipe(res);
        return;
      }

      res.statusCode = 200;
      res.setHeader('Content-Length', String(totalSize));

      if (method === 'HEAD') {
        res.end();
        return;
      }

      const stream = fs.createReadStream(realPath);
      stream.on('error', () => {
        if (!res.headersSent) {
          sendPlainError(res, 500, 'Internal Server Error');
        } else {
          res.destroy();
        }
      });
      stream.pipe(res);
    } catch {
      if (!res.headersSent) {
        sendPlainError(res, 500, 'Internal Server Error');
      } else {
        res.destroy();
      }
    }
  });

  await new Promise((resolve, reject) => {
    const onError = (err) => reject(err);
    server.once('error', onError);
    server.listen(port, host, () => {
      server.removeListener('error', onError);
      resolve();
    });
  });

  const addr = server.address();
  const boundPort = typeof addr === 'object' && addr ? addr.port : port;
  const boundHost = typeof addr === 'object' && addr ? addr.address : host;

  const close = () =>
    new Promise((resolve, reject) => {
      if (typeof server.closeAllConnections === 'function') {
        server.closeAllConnections();
      }
      server.close((err) => {
        if (err) reject(err);
        else resolve();
      });
    });

  return {
    server,
    port: boundPort,
    host: boundHost,
    url: `http://${boundHost}:${boundPort}`,
    close,
  };
}

const isMainModule =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  const envPort = process.env.PORT !== undefined ? Number(process.env.PORT) : 3000;
  const port = Number.isFinite(envPort) ? envPort : 3000;
  const host = process.env.HOST ?? '127.0.0.1';

  const app = await createAppServer({ host, port });
  console.log(`appledger-portfolio server listening at ${app.url}`);

  const shutdown = async () => {
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
