const axios = require('axios');
const { spawn } = require('child_process');
const ffmpeg = require('ffmpeg-static');

const MAX_BYTES = 200 * 1024 * 1024;

function contentType(headers) {
  return String(headers?.['content-type'] || '').split(';')[0].toLowerCase();
}

function assertMediaType(type, kind) {
  if (!type || type === 'application/octet-stream') return;
  if (/^(text\/html|application\/json|text\/plain)$/i.test(type)) {
    throw new Error(`provider returned ${type}, not media`);
  }
  if (kind === 'video' && !/^video\//i.test(type) && type !== 'application/vnd.apple.mpegurl') {
    throw new Error(`provider returned ${type}, not video`);
  }
  if (kind === 'audio' && !/^audio\//i.test(type)) {
    throw new Error(`provider returned ${type}, not audio`);
  }
  if (kind === 'image' && !/^image\//i.test(type)) {
    throw new Error(`provider returned ${type}, not image`);
  }
}

function looksLikeWebPage(buffer) {
  const sample = buffer.slice(0, 512).toString('utf8').trim().toLowerCase();
  return sample.startsWith('<!doctype html') || sample.startsWith('<html') || sample.startsWith('{"') || sample.startsWith('{\n') || sample.startsWith('[');
}

function ffmpegBuffer(url, headers = {}) {
  return new Promise((resolve, reject) => {
    if (!ffmpeg) return reject(new Error('ffmpeg is unavailable for this stream'));
    const headerText = Object.entries(headers).map(([key, value]) => `${key}: ${value}`).join('\r\n');
    const args = [];
    if (headerText) args.push('-headers', `${headerText}\r\n`);
    args.push('-i', url, '-c', 'copy', '-f', 'mp4', 'pipe:1');
    const child = spawn(ffmpeg, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks = [];
    let total = 0;
    let errorText = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), 120000);
    child.stdout.on('data', chunk => {
      total += chunk.length;
      if (total > MAX_BYTES) child.kill('SIGKILL');
      else chunks.push(chunk);
    });
    child.stderr.on('data', chunk => { errorText += chunk.toString(); });
    child.on('error', error => { clearTimeout(timer); reject(error); });
    child.on('close', code => {
      clearTimeout(timer);
      if (code !== 0 || !chunks.length) return reject(new Error(errorText.trim().slice(-300) || 'stream conversion failed'));
      resolve(Buffer.concat(chunks));
    });
  });
}

async function downloadMedia(url, options = {}) {
  if (!/^https?:\/\//i.test(url)) throw new Error('provider returned an invalid media URL');
  const headers = options.headers || {};
  const kind = options.kind;
  if (/\.m3u8(?:$|\?)/i.test(url) || options.hls) {
    return { buffer: await ffmpegBuffer(url, headers), mimetype: 'video/mp4' };
  }

  const response = await axios.get(url, {
    headers,
    responseType: 'arraybuffer',
    timeout: options.timeout || 120000,
    maxContentLength: MAX_BYTES,
    maxBodyLength: MAX_BYTES,
    validateStatus: () => true
  });
  if (response.status < 200 || response.status >= 400) {
    throw new Error(`provider returned HTTP ${response.status}`);
  }
  const type = contentType(response.headers);
  assertMediaType(type, kind);
  const buffer = Buffer.from(response.data);
  if (!buffer.length) throw new Error('provider returned an empty media file');
  if (looksLikeWebPage(buffer)) throw new Error('provider returned a webpage or JSON, not media');
  return { buffer, mimetype: type || options.mimetype || 'application/octet-stream' };
}

module.exports = { downloadMedia, MAX_BYTES };
