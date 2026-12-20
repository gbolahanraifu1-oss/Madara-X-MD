// language: JavaScript, file: commands/system/status.js
'use strict';
const os = require('os');
const { buildSurface, sendA2UI } = require('../../lib/a2ui');

module.exports = {
  name: 'status',
  aliases: ['health', 'status2', 'pong'],
  category: 'system',
  desc: 'Bot status card',
  usage: '.status',

  async execute(sock, msg, args, ctx) {
    const from = ctx.from || msg.key.remoteJid;
    const uptime = process.uptime();
    const h = Math.floor(uptime / 3600);
    const m = Math.floor((uptime % 3600) / 60);
    const s = Math.floor(uptime % 60);
    const mem = process.memoryUsage();
    const rss = Math.round(mem.rss / 1024 / 1024);

    const sections = [
      buildSurface({
        name: 'Status',
        content: [
          { id: 'root', component: 'Column', children: ['head', 'hero', 'stats', 'callout'] },
          { id: 'head', component: 'Header', title: 'Status', subtitle: 'MADARA X-MD' },
          { id: 'hero', component: 'Hero', value: `${h}h`, unit: '', label: 'Uptime' },
          {
            id: 'stats',
            component: 'Stats',
            layout: 'grid',
            items: [
              { label: 'Uptime', value: `${h}h ${m}m ${s}s` },
              { label: 'RSS', value: `${rss} MB` },
              { label: 'Platform', value: `${os.platform()} ${os.arch()}` }
            ]
          },
          { id: 'callout', component: 'Callout', text: 'All systems operational', tone: 'positive' }
        ],
        fallback: `Status: Online\nUptime: ${h}h ${m}m ${s}s\nRSS: ${rss}MB`
      })
    ];

    await sendA2UI(sock, from, sections, { quoted: msg });
  }
};