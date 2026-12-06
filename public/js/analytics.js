/**
 * Lightweight Event Taxonomy Tracker ([Object]_[Action]_[Context])
 * Stores bounded telemetry (max 100 entries) in window.__APPLEDGER_ANALYTICS__
 * Zero PII: never records email, phone, name, or message contents.
 */

const MAX_EVENTS = 100;
const PII_KEYS = new Set(['name', 'email', 'phone', 'message', 'website']);
const EVENT_NAME_PATTERN = /^[a-z0-9]+_[a-z0-9]+_[a-z0-9_]+$/;

function ensureStore() {
  if (!Array.isArray(window.__APPLEDGER_ANALYTICS__)) {
    window.__APPLEDGER_ANALYTICS__ = [];
  }
  return window.__APPLEDGER_ANALYTICS__;
}

function sanitizeMetadata(meta) {
  if (!meta || typeof meta !== 'object') {
    return {};
  }
  const safe = {};
  for (const [key, value] of Object.entries(meta)) {
    if (PII_KEYS.has(key.toLowerCase())) {
      continue;
    }
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      safe[key] = typeof value === 'string' ? value.slice(0, 80) : value;
    }
  }
  return safe;
}

export function trackEvent(eventName, metadata = {}) {
  if (typeof eventName !== 'string' || !EVENT_NAME_PATTERN.test(eventName)) {
    return null;
  }

  const store = ensureStore();
  const entry = {
    event: eventName,
    timestamp: new Date().toISOString(),
    meta: sanitizeMetadata(metadata)
  };

  store.push(entry);
  if (store.length > MAX_EVENTS) {
    store.splice(0, store.length - MAX_EVENTS);
  }
  return entry;
}

ensureStore();
