'use strict';
// commands/media/play.js

const megan       = require('../../lib/megan');
const { downloadMedia } = require('../../lib/media');
const { menuBox } = require('../../lib/menuBox');
const { field, divider, boldItalic } = require('../../lib/styleBox');
const axios       = require('axios');

module.exports = {
    name    : 'play',
    aliases : ['song', 'music', 'mp3'],
    category: 'media',
    desc    : 'Search and download a song as MP3',
    usage   : '.play <song name>',

    execute: async (sock, msg, args, ctx) => {
        const query = args.join(' ').trim();
        const from  = ctx.from;

        if (!query) {
            return sock.sendMessage(from, {
                text: menuBox('🎵', 'PLAY', [
                    'Provide a song name.',
                    divider(),
                    field('Usage', '.play robbery juice wrld'),
                ]),
            }, { quoted: msg });
        }

        // ── Searching ─────────────────────────────────────────────────
        await sock.sendMessage(from, {
            text: menuBox('🔍', 'SEARCHING', [
                field('Query', query),
            ]),
        }, { quoted: msg });

        let result;
        try {
            const body = await megan.request('/download/dlmp3', { q: query });
            result = megan.normalizeMedia(body, 'audio');
        } catch (e) {
            console.error('[play] Megan failed:', e.message);
            return sock.sendMessage(from, {
                text: menuBox('❌', 'SEARCH FAILED', [
                    field('Error', e.message),
                ]),
            }, { quoted: msg });
        }

        if (!result.url) {
            return sock.sendMessage(from, {
                text: menuBox('❌', 'NOT FOUND', [
                    field('Query', query),
                    'No audio URL returned.',
                ]),
            }, { quoted: msg });
        }

        // ── Downloading ───────────────────────────────────────────────
        await sock.sendMessage(from, {
            text: menuBox('⬇️', 'DOWNLOADING', [
                field('Title', result.title || query),
                field('Duration', result.duration || '—'),
            ]),
        });

        let media;
        try {
            media = await downloadMedia(result.url, { kind: 'audio', timeout: 120000 });
        } catch (e) {
            console.error('[play] download failed:', e.message);
            return sock.sendMessage(from, {
                text: menuBox('❌', 'DOWNLOAD FAILED', [
                    field('Error', e.message),
                    field('URL', result.url),
                ]),
            }, { quoted: msg });
        }

        const title    = result.title    || query;
        const duration = result.duration || '—';
        const thumb    = result.thumbnail;

        // ── Music poster (thumbnail) ───────────────────────────────────
        if (thumb && /^https?:\/\//i.test(thumb)) {
            try {
                const imgRes = await axios.get(thumb, {
                    responseType: 'arraybuffer',
                    timeout: 15000,
                    maxContentLength: 10 * 1024 * 1024,
                    validateStatus: () => true,
                });
                if (imgRes.status >= 200 && imgRes.status < 300 && imgRes.data?.length) {
                    const ct = String(imgRes.headers['content-type'] || '').split(';')[0].trim();
                    const mime = /^image\//i.test(ct) ? ct : 'image/jpeg';
                    await sock.sendMessage(from, {
                        image  : Buffer.from(imgRes.data),
                        mimetype: mime,
                        caption: menuBox('🎵', 'NOW PLAYING', [
                            field('Title',    title),
                            field('Duration', duration),
                            field('Source',   'Megan APIs'),
                            divider(),
                            boldItalic(`© ${(ctx.settings?.botName) || 'MADARA X-MD'}`),
                        ]),
                    }, { quoted: msg });
                }
            } catch (_) { /* poster is optional — skip on any error */ }
        }

        // ── Audio ─────────────────────────────────────────────────────
        const safeName = title.replace(/[^\w\s\-]/g, '').trim() || 'audio';
        await sock.sendMessage(from, {
            audio   : media.buffer,
            mimetype: media.mimetype || 'audio/mpeg',
            fileName: `${safeName}.mp3`,
        }, { quoted: msg });
    },
};
