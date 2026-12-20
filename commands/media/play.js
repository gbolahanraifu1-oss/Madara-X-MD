// language: JavaScript, file: commands/media/play.js
'use strict';

const axios = require('axios');

let a2ui = null;
try { a2ui = require('../../lib/a2ui'); } catch (_) {}

async function ytSearch(query) {
    try {
        const yts = require('yt-search');
        const r = await yts(query);
        return r?.videos?.[0] || null;
    } catch { return null; }
}

async function downloadAudio(url) {
    try {
        const ytdl = require('ytdl-core');
        const stream = ytdl(url, { filter: 'audioonly', quality: 'highestaudio' });
        const chunks = [];
        return await new Promise((resolve, reject) => {
            stream.on('data', c => chunks.push(c));
            stream.on('end', () => resolve(Buffer.concat(chunks)));
            stream.on('error', reject);
        });
    } catch { return null; }
}

function buildPlaySections(video, query) {
    if (!a2ui || typeof a2ui.buildSurface !== 'function') return null;
    const title = video.title || query;
    const author = video.author?.name || 'Unknown';
    const duration = video.seconds || 0;
    const durStr = duration ? `${Math.floor(duration / 60)}:${String(duration % 60).padStart(2, '0')}` : '—';

    const children = ['title', 'div', 'r1', 'r2', 'r3', 'callout'];
    const comps = [
        { id: 'root', component: 'Card', child: 'main' },
        { id: 'main', component: 'Column', children },

        { id: 'title', component: 'Text', text: '🎵 Now Playing', variant: 'h2' },
        { id: 'div', component: 'Divider', axis: 'horizontal' },

        { id: 'r1', component: 'Row', justify: 'spaceBetween', children: ['k1', 'v1'] },
        { id: 'k1', component: 'Text', text: 'Title' },
        { id: 'v1', component: 'Text', text: String(title) },

        { id: 'r2', component: 'Row', justify: 'spaceBetween', children: ['k2', 'v2'] },
        { id: 'k2', component: 'Text', text: 'Author' },
        { id: 'v2', component: 'Text', text: String(author) },

        { id: 'r3', component: 'Row', justify: 'spaceBetween', children: ['k3', 'v3'] },
        { id: 'k3', component: 'Text', text: 'Duration' },
        { id: 'v3', component: 'Text', text: durStr },

        { id: 'callout', component: 'Callout', text: 'Source: YouTube', tone: 'positive' }
    ];

    if (video.thumbnail && /^https?:\/\//i.test(video.thumbnail)) {
        comps.splice(2, 0, {
            id: 'img',
            component: 'Image',
            url: video.thumbnail,
            description: title,
            fit: 'contain',
            variant: 'mediumFeature'
        });
        children.splice(1, 0, 'img');
    }

    return [
        a2ui.buildSurface({
            name: 'Play',
            catalog: 1,
            content: comps,
            fallback: `🎵 Now Playing\n${title} — ${author}\nDuration: ${durStr}`
        })
    ];
}

module.exports = {
    name: 'play',
    aliases: ['song', 'music', 'mp3'],
    category: 'media',
    desc: 'Search and play a track with A2UI card',
    usage: '.play <song name>',

    async execute(sock, msg, args, ctx) {
        const from = ctx?.from || msg.key.remoteJid;
        const reply = ctx?.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });

        const query = (args || []).join(' ').trim();
        if (!query) return reply('❌ Usage: .play <song name>');

        const video = await ytSearch(query);
        if (!video?.url) return reply(`❌ No result for: ${query}`);

        const sections = buildPlaySections(video, query);
        if (sections && a2ui && typeof a2ui.sendA2UI === 'function') {
            try {
                const sent = await a2ui.sendA2UI(sock, from, sections, { quoted: msg });
                if (!sent) throw new Error('a2ui fallback');
            } catch (e) {
                console.error('[play:a2ui]', e.message);
                await reply(`🎵 Now playing: ${video.title || query} — ${video.author?.name || 'Unknown'}`);
            }
        } else {
            await reply(`🎵 Now playing: ${video.title || query} — ${video.author?.name || 'Unknown'}`);
        }

        try {
            const buf = await downloadAudio(video.url);
            if (buf?.length) {
                const safe = String(video.title || query).replace(/[^\w\s-]/g, '').slice(0, 40) || 'audio';
                await sock.sendMessage(from, {
                    audio: buf,
                    mimetype: 'audio/mpeg',
                    fileName: `${safe}.mp3`
                }, { quoted: msg });
            }
        } catch (e) {
            console.error('[play:audio]', e.message);
        }
    }
};