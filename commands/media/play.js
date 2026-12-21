'use strict';
const { buildSurface, sendA2UI } = require('../../lib/a2ui');

async function ytSearch(query) {
  try { const yts = require('yt-search'); const r = await yts(query); return r?.videos?.[0] || null; } catch { return null; }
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

module.exports = {
  name: 'play', aliases: ['song', 'music', 'mp3'], category: 'media',
  desc: 'Play track with A2UI card', usage: '.play <song>',
  async execute(sock, msg, args, ctx) {
    const from = ctx?.from || msg.key.remoteJid;
    const reply = ctx?.reply ? (t) => ctx.reply(t) : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });
    const query = (args || []).join(' ').trim();
    if (!query) return reply('❌ Usage: .play <song>');
    const video = await ytSearch(query);
    if (!video?.url) return reply(`❌ No result for: ${query}`);
    const title = video.title || query, author = video.author?.name || 'Unknown';
    const dur = video.seconds || 0;
    const durStr = dur ? `${Math.floor(dur / 60)}:${String(dur % 60).padStart(2, '0')}` : '—';
    const sections = [buildSurface({
      name: 'Play', catalog: 1,
      content: [
        { id: 'root', component: 'Card', child: 'main' },
        { id: 'main', component: 'Column', children: ['title', 'div', 'r1', 'r2', 'r3', 'callout'] },
        { id: 'title', component: 'Text', text: '🎵 Now Playing', variant: 'h2' },
        { id: 'div', component: 'Divider', axis: 'horizontal' },
        { id: 'r1', component: 'Row', justify: 'spaceBetween', children: ['k1', 'v1'] },
        { id: 'k1', component: 'Text', text: 'Title' }, { id: 'v1', component: 'Text', text: String(title) },
        { id: 'r2', component: 'Row', justify: 'spaceBetween', children: ['k2', 'v2'] },
        { id: 'k2', component: 'Text', text: 'Author' }, { id: 'v2', component: 'Text', text: String(author) },
        { id: 'r3', component: 'Row', justify: 'spaceBetween', children: ['k3', 'v3'] },
        { id: 'k3', component: 'Text', text: 'Duration' }, { id: 'v3', component: 'Text', text: durStr },
        { id: 'callout', component: 'Callout', text: 'Source: YouTube', tone: 'positive' }
      ],
      fallback: `🎵 Now Playing\n${title} — ${author}\nDuration: ${durStr}`
    })];
    try { await sendA2UI(sock, from, sections, { quoted: msg }); } catch (e) { console.error('[play]', e.message); }
    try {
      const buf = await downloadAudio(video.url);
      if (buf?.length) {
        const safe = String(title).replace(/[^\w\s-]/g, '').slice(0, 40) || 'audio';
        await sock.sendMessage(from, { audio: buf, mimetype: 'audio/mpeg', fileName: `${safe}.mp3` }, { quoted: msg });
      }
    } catch (e) { console.error('[play:audio]', e.message); }
  }
};