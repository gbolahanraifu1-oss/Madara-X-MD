'use strict';

const axios = require('axios');

const BASE_URL = String(process.env.MEGAN_API_BASE_URL || 'https://apis.megan.qzz.io').replace(/\/$/, '');
const DEFAULT_TIMEOUT = 45_000;

function getApiKey() {
  return String(process.env.MEGAN_API_KEY || '').trim();
}

function assertConfigured() {
  if (!getApiKey()) throw new Error('Megan API is not configured. Set MEGAN_API_KEY in .env.');
}

function buildUrl(path, params = {}) {
  const url = new URL(path, `${BASE_URL}/`);
  for (const [key, value] of Object.entries({ ...params, api_key: getApiKey() })) {
    if (value !== undefined && value !== null && String(value).trim() !== '') url.searchParams.set(key, String(value));
  }
  return url.toString();
}

async function request(path, params = {}, options = {}) {
  assertConfigured();
  const response = await axios.get(buildUrl(path, params), {
    timeout: options.timeout || DEFAULT_TIMEOUT,
    headers: { Accept: 'application/json', ...(options.headers || {}) },
    validateStatus: () => true,
  });
  const body = response.data;
  if (response.status < 200 || response.status >= 300) {
    const message = body?.error || body?.message || `HTTP ${response.status}`;
    throw new Error(`Megan API: ${message}`);
  }
  if (body && typeof body === 'object' && (body.success === false || body.status === false || body.error)) {
    throw new Error(`Megan API: ${body.error || body.message || 'request failed'}`);
  }
  return body;
}

function collectUrls(value, found = [], seen = new Set()) {
  if (!value || found.length >= 100) return found;
  if (typeof value === 'string') {
    if (/^https?:\/\//i.test(value) && !seen.has(value)) {
      seen.add(value);
      found.push(value);
    }
    return found;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectUrls(item, found, seen);
    return found;
  }
  if (typeof value === 'object') {
    for (const item of Object.values(value)) collectUrls(item, found, seen);
  }
  return found;
}

function findUrl(value, patterns = []) {
  if (typeof value === 'string' && /^https?:\/\//i.test(value)) return value;
  const preferred = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(walk);
    for (const [key, child] of Object.entries(node)) {
      if (typeof child === 'string' && /^https?:\/\//i.test(child)) {
        const score = patterns.findIndex((pattern) => pattern.test(key));
        preferred.push({ value: child, score: score === -1 ? 999 : score });
      } else if (child && typeof child === 'object') walk(child);
    }
  };
  walk(value);
  preferred.sort((a, b) => a.score - b.score);
  return preferred[0]?.value || collectUrls(value)[0] || '';
}

function unwrap(body) {
  return body?.data ?? body?.result ?? body?.results ?? body;
}

function normalizeMedia(body, kind = 'media') {
  const data = unwrap(body);
  const patterns = kind === 'audio'
    ? [/audio/i, /mp3/i, /music/i, /download/i, /url/i]
    : kind === 'video'
      ? [/video/i, /mp4/i, /download/i, /url/i]
      : [/download/i, /media/i, /url/i];
  const url = findUrl(data, patterns);
  if (!url) throw new Error('Megan API returned no downloadable media URL');
  return {
    url,
    title: data?.title || data?.name || body?.title || '',
    thumbnail: data?.thumbnail || data?.thumb || data?.cover || body?.thumbnail || '',
    duration: data?.duration || data?.length || '',
    raw: body,
  };
}

function normalizeSearch(body) {
  const data = unwrap(body);
  if (Array.isArray(data)) return data;
  return data?.items || data?.videos || data?.tracks || data?.torrents || data?.results || body?.items || body?.results || [];
}

module.exports = {
  BASE_URL,
  getApiKey,
  assertConfigured,
  buildUrl,
  request,
  normalizeMedia,
  normalizeSearch,
  collectUrls,
  unwrap,
};
