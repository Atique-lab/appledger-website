import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const MAX_BODY_BYTES = 16384;
const ALLOWED_SERVICES = new Set([
  'web_development',
  'data_automation',
  'social_motion',
  'full_stack_retainer',
]);
const SERVICE_LABELS = {
  web_development: 'Custom Website',
  data_automation: 'Data & Automation',
  social_motion: 'Social Media & Motion Reels',
  full_stack_retainer: 'Combined / Ongoing Support',
};

const CONTROL_CHARS_RE = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;
const LINE_BREAKS_RE = /[\r\n]+/g;
const SCRIPT_TAG_RE = /<script\b/i;
const DANGEROUS_TAG_RE = /<(?:iframe|object|embed)\b/i;
const INLINE_HANDLER_RE = /<[a-z][^>]*\bon[a-z]+\s*=/i;
const JS_URI_RE = /(?:javascript|vbscript):/i;
const DATA_HTML_RE = /data:\s*text\/html/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_CHARS_RE = /^[0-9+\-\s()]{7,20}$/;
const PRIVATE_HOST_RE = /^(?:localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|0\.0\.0\.0|\[?::1\]?)/i;

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isAllowedOrigin(originHeader, hostHeader) {
  if (typeof originHeader !== 'string' || originHeader.trim() === '') {
    return true;
  }
  let parsed;
  try {
    parsed = new URL(originHeader.trim());
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return false;
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'appledger.in' ||
    hostname === 'www.appledger.in' ||
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname === '[::1]'
  ) {
    return true;
  }
  if (typeof hostHeader === 'string' && hostHeader.trim() !== '') {
    const reqHost = hostHeader.split(',')[0].trim().toLowerCase();
    if (parsed.host.toLowerCase() === reqHost) {
      return true;
    }
  }
  return false;
}

function isSafeWebhookUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || rawUrl.trim() === '') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    if (PRIVATE_HOST_RE.test(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

async function deliverInquiry({
  inquiryId,
  requestId,
  name,
  email,
  phone,
  service,
  budget,
  message,
  receivedAt,
}) {
  const serviceLabel = SERVICE_LABELS[service] || service;
  const resendKey = String(process.env.RESEND_API_KEY || '').trim();
  const webhookUrl = String(process.env.INQUIRY_WEBHOOK_URL || '').trim();

  if (resendKey) {
    const fromEmail =
      String(process.env.RESEND_FROM_EMAIL || '').trim() || 'A. Rahman <support@appledger.in>';
    const primaryOwner =
      String(process.env.CONTACT_TO_EMAIL || '').trim() || 'shaikhatique693@gmail.com';
    const extraOwner = String(process.env.SITE_SUPPORT_EMAIL || '').trim();
    const toList = [primaryOwner];
    if (extraOwner && EMAIL_RE.test(extraOwner) && extraOwner.toLowerCase() !== primaryOwner.toLowerCase()) {
      toList.push(extraOwner);
    }

    const safeName = escapeHtml(name);
    const safeEmail = escapeHtml(email);
    const safePhone = phone ? escapeHtml(phone) : 'Not provided';
    const safeBudget = budget ? escapeHtml(budget) : 'Not specified';
    const safeService = escapeHtml(serviceLabel);
    const safeMessage = escapeHtml(message).replace(/\r?\n/g, '<br>');

    const adminHtml = [
      `<h2 style="margin:0 0 12px;font-family:sans-serif;">New Portfolio Inquiry (${escapeHtml(inquiryId)})</h2>`,
      `<p style="font-family:sans-serif;line-height:1.6;">`,
      `<strong>Name:</strong> ${safeName}<br>`,
      `<strong>Email:</strong> ${safeEmail}<br>`,
      `<strong>Phone / WhatsApp:</strong> ${safePhone}<br>`,
      `<strong>Service:</strong> ${safeService}<br>`,
      `<strong>Budget:</strong> ${safeBudget}</p>`,
      `<p style="font-family:sans-serif;line-height:1.6;"><strong>Project Brief:</strong><br>${safeMessage}</p>`,
      `<hr><p style="font-family:monospace;font-size:12px;color:#666;">ID: ${escapeHtml(inquiryId)} | Request: ${escapeHtml(requestId)} | Received: ${escapeHtml(receivedAt)}</p>`,
    ].join('');

    const adminText = [
      `New Portfolio Inquiry (${inquiryId})`,
      `Name: ${name}`,
      `Email: ${email}`,
      `Phone / WhatsApp: ${phone || 'Not provided'}`,
      `Service: ${serviceLabel}`,
      `Budget: ${budget || 'Not specified'}`,
      '',
      'Project Brief:',
      message,
      '',
      `Request: ${requestId} | Received: ${receivedAt}`,
    ].join('\n');

    try {
      const ownerRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: toList,
          reply_to: email,
          subject: `[appledger.in] ${serviceLabel} inquiry from ${name}`,
          html: adminHtml,
          text: adminText,
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (!ownerRes.ok) {
        console.error(
          JSON.stringify({
            event: 'inquiry_email_error',
            inquiry_id: inquiryId,
            request_id: requestId,
            status: ownerRes.status,
          })
        );
        return 'delivery_failed';
      }

      // Best-effort solo confirmation auto-reply to sender
      try {
        const replyHtml = [
          `<p style="font-family:sans-serif;line-height:1.6;">Hi <strong>${safeName}</strong>,</p>`,
          `<p style="font-family:sans-serif;line-height:1.6;">Thank you for reaching out via appledger.in. I received your brief regarding <strong>${safeService}</strong> (reference <code>${escapeHtml(inquiryId)}</code>) and will reply directly within 24 hours.</p>`,
          `<p style="font-family:sans-serif;line-height:1.6;">For urgent notes, message WhatsApp directly at <strong>+91 87997 83853</strong>.</p>`,
          `<p style="font-family:sans-serif;line-height:1.6;">Regards,<br><strong>A. Rahman (Md Atiqur Rahman)</strong><br><a href="https://appledger.in/">appledger.in</a></p>`,
        ].join('');
        const replyText = [
          `Hi ${name},`,
          '',
          `Thank you for reaching out via appledger.in. I received your brief regarding ${serviceLabel} (reference ${inquiryId}) and will reply directly within 24 hours.`,
          'For urgent notes, message WhatsApp directly at +91 87997 83853.',
          '',
          'Regards,',
          'A. Rahman (Md Atiqur Rahman)',
          'https://appledger.in/',
        ].join('\n');

        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [email],
            reply_to: primaryOwner,
            subject: `Brief received (${inquiryId}) - A. Rahman`,
            html: replyHtml,
            text: replyText,
          }),
          signal: AbortSignal.timeout(6000),
        });
      } catch {
        // Non-fatal if client confirmation email fails after owner delivery succeeded
      }

      return 'email_sent';
    } catch {
      console.error(
        JSON.stringify({
          event: 'inquiry_email_exception',
          inquiry_id: inquiryId,
          request_id: requestId,
        })
      );
      return 'delivery_failed';
    }
  }

  if (isSafeWebhookUrl(webhookUrl)) {
    try {
      const hookRes = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inquiry_id: inquiryId,
          request_id: requestId,
          name,
          email,
          phone: phone || '',
          service,
          service_label: serviceLabel,
          budget: budget || '',
          message,
          received_at: receivedAt,
        }),
        signal: AbortSignal.timeout(8000),
      });
      return hookRes.ok ? 'webhook_sent' : 'delivery_failed';
    } catch {
      return 'delivery_failed';
    }
  }

  return 'logged_only';
}

function makeRequestId() {
  return `req_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function makeInquiryId() {
  return `inq_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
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

function getClientIp(req) {
  const vercelIp = req?.headers?.['x-vercel-forwarded-for'];
  if (typeof vercelIp === 'string' && vercelIp.trim() !== '') {
    return vercelIp.split(',')[0].trim();
  }
  const xff = req?.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim() !== '') {
    return xff.split(',')[0].trim();
  }
  if (Array.isArray(xff) && xff.length > 0 && typeof xff[0] === 'string') {
    return xff[0].split(',')[0].trim();
  }
  return req?.socket?.remoteAddress || req?.connection?.remoteAddress || '127.0.0.1';
}

function readRawBody(req, limitBytes) {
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
      if (totalBytes > limitBytes) {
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
      resolve(Buffer.concat(chunks).toString('utf8'));
    });

    req.on('error', (err) => {
      fail(err);
    });
  });
}

async function parseJsonPayload(req) {
  if (req.body !== undefined) {
    if (Buffer.isBuffer(req.body)) {
      if (req.body.length > MAX_BODY_BYTES) {
        const err = new Error('Payload too large');
        err.code = 'PAYLOAD_TOO_LARGE';
        throw err;
      }
      const parsed = JSON.parse(req.body.toString('utf8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        const err = new Error('Body must be a JSON object');
        err.code = 'INVALID_JSON';
        throw err;
      }
      return parsed;
    }

    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > MAX_BODY_BYTES) {
        const err = new Error('Payload too large');
        err.code = 'PAYLOAD_TOO_LARGE';
        throw err;
      }
      const parsed = JSON.parse(req.body);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        const err = new Error('Body must be a JSON object');
        err.code = 'INVALID_JSON';
        throw err;
      }
      return parsed;
    }

    if (typeof req.body === 'object' && req.body !== null && !Array.isArray(req.body)) {
      const approxBytes = Buffer.byteLength(JSON.stringify(req.body), 'utf8');
      if (approxBytes > MAX_BODY_BYTES) {
        const err = new Error('Payload too large');
        err.code = 'PAYLOAD_TOO_LARGE';
        throw err;
      }
      return req.body;
    }

    const err = new Error('Body must be a JSON object');
    err.code = 'INVALID_JSON';
    throw err;
  }

  const rawText = await readRawBody(req, MAX_BODY_BYTES);
  if (rawText.trim() === '') {
    const err = new Error('Empty JSON body');
    err.code = 'INVALID_JSON';
    throw err;
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    const err = new Error('Malformed JSON body');
    err.code = 'INVALID_JSON';
    throw err;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    const err = new Error('Body must be a JSON object');
    err.code = 'INVALID_JSON';
    throw err;
  }

  return parsed;
}

function sanitizeOptionalString(rawValue, fieldName, fields, { singleLine = false } = {}) {
  if (rawValue === undefined || rawValue === null) {
    return undefined;
  }
  if (typeof rawValue !== 'string') {
    fields.push({
      field: fieldName,
      code: 'INVALID_TYPE',
      message: `${fieldName} must be a string.`,
    });
    return undefined;
  }
  let cleaned = rawValue.replace(CONTROL_CHARS_RE, '');
  if (singleLine) {
    cleaned = cleaned.replace(LINE_BREAKS_RE, ' ');
  }
  cleaned = cleaned.trim();
  if (cleaned === '') {
    return undefined;
  }
  return cleaned;
}

function sanitizeRequiredString(rawValue, fieldName, fields, { singleLine = false } = {}) {
  if (rawValue === undefined || rawValue === null) {
    fields.push({
      field: fieldName,
      code: 'REQUIRED',
      message: `${fieldName} is required.`,
    });
    return undefined;
  }
  if (typeof rawValue !== 'string') {
    fields.push({
      field: fieldName,
      code: 'INVALID_TYPE',
      message: `${fieldName} must be a string.`,
    });
    return undefined;
  }
  let cleaned = rawValue.replace(CONTROL_CHARS_RE, '');
  if (singleLine) {
    cleaned = cleaned.replace(LINE_BREAKS_RE, ' ');
  }
  cleaned = cleaned.trim();
  if (cleaned === '') {
    fields.push({
      field: fieldName,
      code: 'REQUIRED',
      message: `${fieldName} is required.`,
    });
    return undefined;
  }
  return cleaned;
}

function hasUnsafeScript(value) {
  return (
    SCRIPT_TAG_RE.test(value) ||
    DANGEROUS_TAG_RE.test(value) ||
    INLINE_HANDLER_RE.test(value) ||
    JS_URI_RE.test(value) ||
    DATA_HTML_RE.test(value)
  );
}

export function createContactHandler({ maxRequests = 5, windowMs = 60000, deliverFn = deliverInquiry } = {}) {
  const rateBuckets = new Map();

  function checkAndRecordRateLimit(ip, now) {
    if (rateBuckets.size > 2000) {
      for (const [key, stamps] of rateBuckets.entries()) {
        const fresh = stamps.filter((ts) => now - ts < windowMs);
        if (fresh.length === 0) {
          rateBuckets.delete(key);
        } else {
          rateBuckets.set(key, fresh);
        }
      }
    }

    const existing = rateBuckets.get(ip) || [];
    const recent = existing.filter((ts) => now - ts < windowMs);

    if (recent.length >= maxRequests) {
      rateBuckets.set(ip, recent);
      const retryAfterSeconds = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    recent.push(now);
    rateBuckets.set(ip, recent);
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - recent.length),
      retryAfterSeconds: 0,
    };
  }

  return async function contactHandler(req, res) {
    const requestId = makeRequestId();
    const method = String(req?.method || '').toUpperCase();

    if (method !== 'POST') {
      sendJson(
        res,
        405,
        {
          error: {
            code: 'METHOD_NOT_ALLOWED',
            message: 'Only POST requests are allowed on /api/contact.',
            request_id: requestId,
          },
        },
        { Allow: 'POST', 'X-Request-Id': requestId }
      );
      return;
    }

    if (!isAllowedOrigin(req?.headers?.origin, req?.headers?.['x-forwarded-host'] || req?.headers?.host)) {
      sendJson(
        res,
        403,
        {
          error: {
            code: 'FORBIDDEN_ORIGIN',
            message: 'Cross-origin submissions are not permitted.',
            request_id: requestId,
          },
        },
        { 'X-Request-Id': requestId }
      );
      return;
    }

    const rawContentType = String(req?.headers?.['content-type'] || '');
    const mediaType = rawContentType.split(';')[0].trim().toLowerCase();
    if (mediaType !== 'application/json') {
      sendJson(
        res,
        415,
        {
          error: {
            code: 'UNSUPPORTED_MEDIA_TYPE',
            message: 'Content-Type must be application/json.',
            request_id: requestId,
          },
        },
        { 'X-Request-Id': requestId }
      );
      return;
    }

    const clientIp = getClientIp(req);
    const rate = checkAndRecordRateLimit(clientIp, Date.now());
    const rateHeaders = {
      'X-Request-Id': requestId,
      'X-RateLimit-Limit': String(maxRequests),
      'X-RateLimit-Remaining': String(rate.remaining),
    };

    if (!rate.allowed) {
      sendJson(
        res,
        429,
        {
          error: {
            code: 'RATE_LIMITED',
            message: 'Rate limit exceeded. Please wait before submitting another inquiry.',
            request_id: requestId,
          },
        },
        {
          ...rateHeaders,
          'Retry-After': String(rate.retryAfterSeconds),
        }
      );
      return;
    }

    let body;
    try {
      body = await parseJsonPayload(req);
    } catch (err) {
      if (err?.code === 'PAYLOAD_TOO_LARGE') {
        sendJson(
          res,
          413,
          {
            error: {
              code: 'PAYLOAD_TOO_LARGE',
              message: 'Request payload exceeds the 16384-byte limit.',
              request_id: requestId,
            },
          },
          rateHeaders
        );
        return;
      }

      sendJson(
        res,
        400,
        {
          error: {
            code: 'INVALID_JSON',
            message: 'Request body must be a valid JSON object.',
            request_id: requestId,
          },
        },
        rateHeaders
      );
      return;
    }

    const fields = [];
    const website = sanitizeOptionalString(body.website, 'website', fields);
    if (website !== undefined) {
      sendJson(
        res,
        400,
        {
          error: {
            code: 'SPAM_DETECTED',
            message: 'Inquiry rejected by automated spam protection.',
            request_id: requestId,
          },
        },
        rateHeaders
      );
      return;
    }

    const name = sanitizeRequiredString(body.name, 'name', fields, { singleLine: true });
    const email = sanitizeRequiredString(body.email, 'email', fields, { singleLine: true });
    const phone = sanitizeOptionalString(body.phone, 'phone', fields, { singleLine: true });
    const service = sanitizeRequiredString(body.service, 'service', fields, { singleLine: true });
    const budget = sanitizeOptionalString(body.budget, 'budget', fields, { singleLine: true });
    const message = sanitizeRequiredString(body.message, 'message', fields);

    if (name !== undefined) {
      if (hasUnsafeScript(name)) {
        fields.push({
          field: 'name',
          code: 'UNSAFE_INPUT',
          message: 'name contains disallowed script content.',
        });
      } else if (name.length < 2 || name.length > 80) {
        fields.push({
          field: 'name',
          code: 'INVALID_LENGTH',
          message: 'name must be between 2 and 80 characters.',
        });
      }
    }

    if (email !== undefined) {
      if (hasUnsafeScript(email)) {
        fields.push({
          field: 'email',
          code: 'UNSAFE_INPUT',
          message: 'email contains disallowed script content.',
        });
      } else if (email.length > 120 || !EMAIL_RE.test(email) || email.includes('..')) {
        fields.push({
          field: 'email',
          code: 'INVALID_EMAIL',
          message: 'email must be a valid email address under 120 characters.',
        });
      }
    }

    if (phone !== undefined) {
      if (hasUnsafeScript(phone)) {
        fields.push({
          field: 'phone',
          code: 'UNSAFE_INPUT',
          message: 'phone contains disallowed script content.',
        });
      } else {
        const digitsCount = phone.replace(/\D/g, '').length;
        if (!PHONE_CHARS_RE.test(phone) || digitsCount < 7) {
          fields.push({
            field: 'phone',
            code: 'INVALID_PHONE',
            message: 'phone must be 7 to 20 characters using digits, spaces, +, -, or parentheses.',
          });
        }
      }
    }

    if (service !== undefined) {
      if (hasUnsafeScript(service)) {
        fields.push({
          field: 'service',
          code: 'UNSAFE_INPUT',
          message: 'service contains disallowed script content.',
        });
      } else if (!ALLOWED_SERVICES.has(service)) {
        fields.push({
          field: 'service',
          code: 'INVALID_ENUM',
          message:
            'service must be one of web_development, data_automation, social_motion, or full_stack_retainer.',
        });
      }
    }

    if (budget !== undefined) {
      if (hasUnsafeScript(budget)) {
        fields.push({
          field: 'budget',
          code: 'UNSAFE_INPUT',
          message: 'budget contains disallowed script content.',
        });
      } else if (budget.length > 60) {
        fields.push({
          field: 'budget',
          code: 'INVALID_LENGTH',
          message: 'budget must be 60 characters or fewer.',
        });
      }
    }

    if (message !== undefined) {
      if (hasUnsafeScript(message)) {
        fields.push({
          field: 'message',
          code: 'UNSAFE_INPUT',
          message: 'message contains disallowed script content.',
        });
      } else if (message.length < 10 || message.length > 1500) {
        fields.push({
          field: 'message',
          code: 'INVALID_LENGTH',
          message: 'message must be between 10 and 1500 characters.',
        });
      }
    }

    if (fields.length > 0) {
      sendJson(
        res,
        422,
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Request validation failed.',
            details: { fields },
            request_id: requestId,
          },
        },
        rateHeaders
      );
      return;
    }

    const inquiryId = makeInquiryId();
    const receivedAt = new Date().toISOString();
    const delivery = await deliverFn({
      inquiryId,
      requestId,
      name,
      email,
      phone,
      service,
      budget,
      message,
      receivedAt,
    });

    console.info(
      JSON.stringify({
        event: 'inquiry_received',
        request_id: requestId,
        inquiry_id: inquiryId,
        service,
        delivery,
        has_phone: Boolean(phone),
        has_budget: Boolean(budget),
        received_at: receivedAt,
      })
    );

    if (process.env.LOCAL_INQUIRY_LOG === '1') {
      const logPath = path.join(os.tmpdir(), 'appledger-inquiries.ndjson');
      const record = {
        inquiry_id: inquiryId,
        request_id: requestId,
        service,
        delivery,
        has_budget: Boolean(budget),
        message_length: message.length,
        received_at: receivedAt,
      };
      try {
        await fs.appendFile(logPath, `${JSON.stringify(record)}\n`, 'utf8');
      } catch {
        // Non-fatal in read-only or restricted environments
      }
    }

    sendJson(
      res,
      201,
      {
        data: {
          inquiry_id: inquiryId,
          status: 'received',
          delivery,
          recipient: 'Md Atiqur Rahman',
          reply_channels: {
            whatsapp: '+91 87997 83853',
            email: 'shaikhatique693@gmail.com',
          },
          received_at: receivedAt,
        },
        meta: {
          request_id: requestId,
        },
      },
      rateHeaders
    );
  };
}

export default createContactHandler();
