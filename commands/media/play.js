// language: JavaScript, file: commands/media/play.js
'use strict';
const axios = require('axios');
const { buildSurface, sendA2UI } = require('../../lib/a2ui');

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
    return new Promise((resolve, reject) => {
      stream.on('data', c => chunks.push(c));
      stream.on('end', () => resolve(Buffer.concat(chunks)));
      stream.on('error', reject);
    });
  } catch { return null; }
}

module.exports = {
  name: 'play',
  aliases: ['song', 'music', 'mp3'],
  category: 'media',
  desc: 'Search and play a track with A2UI card',
  usage: '.play <song name>',

  async execute(sock, msg, args, ctx) {
    const from = ctx.from || msg.key.remoteJid;
    const query = args.join(' ').trim();
    if (!query) return ctx.reply('❌ Usage: .play <song name>');

    const video = await ytSearch(query);
    if (!video?.url) return ctx.reply(`❌ No result for: ${query}`);

    const title = video.title || query;
    const author = video.author?.name || 'Unknown';
    const duration = video.seconds || 0;
    const thumb = video.thumbnail || '';

    const sections = [
      buildSurface({
        name: 'Play',
        content: [
          { id: 'root', component: 'Column', children: ['head', 'img', 'message', 'stats', 'callout'] },
          { id: 'head', component: 'Header', title: 'Now Playing', subtitle: title },
          ...(thumb ? [{ id: 'img', component: 'Image', url: thumb, description: title, fit: 'contain', variant: 'mediumFeature' }] : []),
          {
            id: 'message',
            component: 'Message',
            sender: author,
            subject: title,
            body: `${duration ? duration + 's' : ''}`
          },
          {
            id: 'stats',
            component: 'Stats',
            layout: 'grid',
            items: [
              { label: 'Title', value: title },
              { label: 'Author', value: author },
              { label: 'Duration', value: duration ? `${duration}s` : '—' }
            ]
          },
          { id: 'callout', component: 'Callout', text: `Source: YouTube`, tone: 'positive' }
        ],
        fallback: `Now playing: ${title} — ${author}`
      })
    ];

    await sendA2UI(sock, from, sections, { quoted: msg });

    // Try audio download/send
    try {
      const buf = await downloadAudio(video.url);
      if (buf?.length) {
        await sock.sendMessage(from, {
          audio: buf,
          mimetype: 'audio/mpeg',
          fileName: `${title.replace(/[^\w\s-]/g, '').slice(0, 40)}.mp3`
        }, { quoted: msg });
      }
    } catch (e) {
      console.error('[play:audio]', e.message);
    }
  }
};