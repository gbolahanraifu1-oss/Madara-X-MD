// language: JavaScript, file: commands/media/play.js
'use strict';
// commands/media/play.js

const megan             = require('../../lib/megan');
const { downloadMedia } = require('../../lib/media');
const { menuBox }       = require('../../lib/menuBox');
const { field, divider, boldItalic, boxify } = require('../../utils/styleBox');
const database          = require('../../utils/database');
const axios             = require('axios');
const crypto            = require('crypto');

function frame(phone, emoji, title, lines, forceFrame = false) {
    const auto  = typeof database.getAutoFrame === 'function' && database.getAutoFrame(phone);
    const style = typeof database.getBoxStyle  === 'function' && database.getBoxStyle(phone);

    if (!auto && !forceFrame) {
        return `${emoji} *${title}*\n${lines.map(l => l).join('\n')}`;
    }

    if (style === 'stylebox') {
        return boxify(lines.join('\n'), `${emoji} ${title}`);
    }

    return menuBox(emoji, title, lines);
}

function buildEmbeddedMusic(result, mediaBuffer) {
    const title  = result.title || 'Unknown Title';
    const author = result.author || result.artist || result.channel || 'Unknown Artist';
    const songId = result.videoId || result.id || crypto.createHash('md5').update(`${title}:${author}`).digest('hex');
    const sha256 = crypto.createHash('sha256').update(mediaBuffer || title).digest('base64');

    return {
        musicContentMediaId: `music_${songId}`,
        songId: String(songId),
        author: String(author),
        title: String(title),
        artworkDirectPath: result.thumbnail || '',
        artworkSha256: sha256,
        artworkEncSha256: sha256,
        artistAttribution: author,
        countryBlocklist: '',
        isExplicit: false,
        artworkMediaKey: '',
        musicSongStartTimeInMs: 0,
        derivedContentStartTimeInMs: 0,
        overlapDurationInMs: 0
    };
}

module.exports = {
    name    : 'play',
    aliases : ['song', 'music', 'mp3'],
    category: 'media',
    desc    : 'Search and download a song as MP3 with music widget',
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

        await sock.sendMessage(from, {
            text: frame(phone, '🔍', 'SEARCHING', [
                field('Query', query),
            ]),
        }, { quoted: msg });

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
            } catch (_) {}
        }

        // ── Audio + Music Widget ───────────────────────────────────────
        const safeName = title.replace(/[^\w\s\-]/g, '').trim() || 'audio';
        const embeddedMusic = buildEmbeddedMusic(result, media.buffer);

        const audioPayload = {
            audio: media.buffer,
            mimetype: media.mimetype || 'audio/mpeg',
            fileName: `${safeName}.mp3`,
            ptt: false,
            contextInfo: {
                // attach music metadata via context/fallback
                musicMetadata: embeddedMusic
            }
        };

        await sock.sendMessage(from, audioPayload, { quoted: msg });

        // Also send the MusicMessage widget bubble (visual card + lyrics/metadata)
        try {
            await sock.sendMessage(from, {
                musicMessage: {
                    embeddedMusic,
                    songUri: result.url || '',
                    artworkUri: thumb || '',
                    style: 1 // VINYL
                }
            }, { quoted: msg });
        } catch (e) {
            console.error('[play] music widget failed:', e.message);
        }
    },
};