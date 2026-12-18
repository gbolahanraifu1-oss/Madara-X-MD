'use strict';
// commands/media/play.js

const megan             = require('../../lib/megan');
const { downloadMedia } = require('../../lib/media');
const { menuBox }       = require('../../lib/menuBox');
const { field, divider, boldItalic, boxify } = require('../../utils/styleBox');
const database          = require('../../utils/database');
const axios             = require('axios');

// ── Frame helpers ──────────────────────────────────────────────────────────────
// Returns a framed string based on the session's boxstyle + autoframe setting.
// If autoframe is OFF, commands that explicitly want a frame still use menuBox
// (pass forceFrame = true). Plain progress pings respect the toggle.
function frame(phone, emoji, title, lines, forceFrame = false) {
    const auto  = typeof database.getAutoFrame === 'function' && database.getAutoFrame(phone);
    const style = typeof database.getBoxStyle  === 'function' && database.getBoxStyle(phone);

    if (!auto && !forceFrame) {
        // Plain text — no frame
        return `${emoji} *${title}*\n${lines.map(l => l).join('\n')}`;
    }

    if (style === 'stylebox') {
        // boxify — Akatsuki / Crimson Command style
        return boxify(lines.join('\n'), `${emoji} ${title}`);
    }

    // Default: menuBox
    return menuBox(emoji, title, lines);
}

// ─────────────────────────────────────────────────────────────────────────────

module.exports = {
    name    : 'play',
    aliases : ['song', 'music', 'mp3'],
    category: 'media',
    desc    : 'Search and download a song as MP3',
    usage   : '.play <song name>',

    execute: async (sock, msg, args, ctx) => {
        const query = args.join(' ').trim();
        const from  = ctx.from;
        const phone = ctx.sessionPhone || '';

        if (!query) {
            return sock.sendMessage(from, {
                text: frame(phone, '🎵', 'PLAY', [
                    'Provide a song name.',
                    divider(),
                    field('Usage', '.play robbery juice wrld'),
                ], true),
            }, { quoted: msg });
        }

        // ── Searching ──────────────────────────────────────────────────
        await sock.sendMessage(from, {
            text: frame(phone, '🔍', 'SEARCHING', [
                field('Query', query),
            ]),
        }, { quoted: msg });

        // Provider CDN links (123tokyo.xyz and similar mirrors Megan proxies
        // to) are short-lived signed URLs — they commonly 404 by the time the
        // download step runs even though the search itself succeeded. Re-
        // searching gets a freshly-signed URL, so retry the whole
        // search+download pair a couple of times before giving up, instead
        // of failing on what's usually just an expired link.
        const MAX_ATTEMPTS = 3;
        let result, media, lastError;

        for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            try {
                const body = await megan.request('/download/dlmp3', { q: query });
                result = megan.normalizeMedia(body, 'audio');
            } catch (e) {
                console.error(`[play] Megan failed (attempt ${attempt}/${MAX_ATTEMPTS}):`, e.message);
                lastError = e;
                continue;
            }

            if (!result.url) {
                lastError = new Error('No audio URL returned.');
                continue;
            }

            if (attempt === 1) {
                await sock.sendMessage(from, {
                    text: frame(phone, '⬇️', 'DOWNLOADING', [
                        field('Title',    result.title || query),
                        field('Duration', result.duration || '—'),
                    ]),
                });
            }

            try {
                media = await downloadMedia(result.url, { kind: 'audio', timeout: 120000 });
                lastError = null;
                break;
            } catch (e) {
                console.error(`[play] download failed (attempt ${attempt}/${MAX_ATTEMPTS}):`, e.message, result.url);
                lastError = e;
            }
        }

        if (!media) {
            return sock.sendMessage(from, {
                text: frame(phone, '❌', 'DOWNLOAD FAILED', [
                    field('Query', query),
                    field('Error', lastError?.message || 'Unknown error'),
                    `Tried ${MAX_ATTEMPTS} times — the provider's link kept expiring before download. Try again in a moment.`,
                ], true),
            }, { quoted: msg });
        }

        const title    = result.title    || query;
        const duration = result.duration || '—';
        const thumb    = result.thumbnail;
        const botName  = ctx.settings?.botName || 'MADARA X-MD';

        // ── Music poster (thumbnail) ───────────────────────────────────
        // Poster always uses full frame (forceFrame) — it's the media card
        const posterCaption = frame(phone, '🎵', 'NOW PLAYING', [
            field('Title',    title),
            field('Duration', duration),
            field('Source',   'Megan APIs'),
            divider(),
            boldItalic(`© ${botName}`),
        ], true);

        if (thumb && /^https?:\/\//i.test(thumb)) {
            try {
                const imgRes = await axios.get(thumb, {
                    responseType    : 'arraybuffer',
                    timeout         : 15000,
                    maxContentLength: 10 * 1024 * 1024,
                    validateStatus  : () => true,
                });
                if (imgRes.status >= 200 && imgRes.status < 300 && imgRes.data?.length) {
                    const ct   = String(imgRes.headers['content-type'] || '').split(';')[0].trim();
                    const mime = /^image\//i.test(ct) ? ct : 'image/jpeg';
                    await sock.sendMessage(from, {
                        image   : Buffer.from(imgRes.data),
                        mimetype: mime,
                        caption : posterCaption,
                    }, { quoted: msg });
                }
            } catch (_) { /* poster is optional — skip on any error */ }
        }

        // ── Audio ──────────────────────────────────────────────────────
        const safeName = title.replace(/[^\w\s\-]/g, '').trim() || 'audio';
        await sock.sendMessage(from, {
            audio   : media.buffer,
            mimetype: media.mimetype || 'audio/mpeg',
            fileName: `${safeName}.mp3`,
        }, { quoted: msg });
    },
};
