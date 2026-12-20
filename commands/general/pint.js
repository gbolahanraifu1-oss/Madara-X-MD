// language: JavaScript, file: commands/utility/pint.js
'use strict';
const axios = require('axios');
const { buildSurface, sendA2UI } = require('../../lib/a2ui');

module.exports = {
  name: 'pint',
  aliases: ['pinterest', 'pin', 'pins'],
  category: 'general',
  desc: 'Pinterest image card (A2UI)',
  usage: '.pint <query>',

  async execute(sock, msg, args, ctx) {
    const from = ctx.from || msg.key.remoteJid;
    const query = args.join(' ').trim();
    if (!query) return ctx.reply('🖼️ Usage: .pint bmw');

    let urls = [];
    try {
      const { data } = await axios.get('https://prexzyapis.com/search/pinterest', {
        params: { q: query },
        timeout: 15000
      });
      if (Array.isArray(data?.data)) {
        const seen = new Set();
        urls = data.data
          .map(u => String(u || '').trim())
          .filter(u => /^https?:\/\//i.test(u) && !seen.has(u) && seen.add(u))
          .slice(0, 6);
      }
    } catch {}

    if (!urls.length) return ctx.reply(`❌ No results for ${query}`);

    const sections = [
      buildSurface({
        name: 'Pinterest',
        content: [
          { id: 'root', component: 'Column', children: ['head', ...urls.map((_, i) => `img${i}`), 'callout'] },
          { id: 'head', component: 'Header', title: 'Pinterest Search', subtitle: query },
          ...urls.map((u, i) => ({
            id: `img${i}`,
            component: 'Image',
            url: u,
            description: `${query} ${i + 1}`,
            fit: 'cover',
            variant: 'mediumFeature'
          })),
          { id: 'callout', component: 'Callout', text: `${urls.length} pins · ${query}`, tone: 'neutral' }
        ],
        fallback: urls.join('\n')
      })
    ];

    await sendA2UI(sock, from, sections, { quoted: msg });
  }
};