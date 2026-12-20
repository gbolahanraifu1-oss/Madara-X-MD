// language: JavaScript, file: commands/system/dashboard.js
'use strict';
const os = require('os');
const { buildSurface, sendA2UI } = require('../../lib/a2ui');

module.exports = {
  name: 'dashboard',
  aliases: ['sysinfo', 'sysdash'],
  category: 'system',
  desc: 'A2UI system dashboard',
  usage: '.dashboard',

  async execute(sock, msg, args, ctx) {
    const from = ctx.from || msg.key.remoteJid;
    const uptime = process.uptime();
    const h = Math.floor(uptime / 3600);
    const m = Math.floor((uptime % 3600) / 60);
    const s = Math.floor(uptime % 60);
    const mem = process.memoryUsage();
    const rss = Math.round(mem.rss / 1024 / 1024);
    const heapPct = Math.min(100, Math.round((mem.heapUsed / mem.heapTotal) * 100));
    const load = os.loadavg()[0].toFixed(2);

    const sections = [
      buildSurface({
        name: 'Dashboard',
        catalog: 1,
        content: [
          { id: 'root', component: 'Card', child: 'main' },
          { id: 'main', component: 'Column', children: ['title', 'sub', 'div', 'rows', 'prog', 'callout'] },
          { id: 'title', component: 'Text', text: 'MADARA X-MD Dashboard', variant: 'h2' },
          { id: 'sub', component: 'Text', text: 'System Overview', variant: 'subtitle' },
          { id: 'div', component: 'Divider', axis: 'horizontal' },
          {
            id: 'rows', component: 'Column', children: ['r1', 'r2', 'r3', 'r4', 'r5']
          },
          { id: 'r1', component: 'Row', justify: 'spaceBetween', children: ['u1', 'v1'] },
          { id: 'u1', component: 'Text', text: 'Uptime' },
          { id: 'v1', component: 'Text', text: `${h}h ${m}m ${s}s` },
          { id: 'r2', component: 'Row', justify: 'spaceBetween', children: ['u2', 'v2'] },
          { id: 'u2', component: 'Text', text: 'RSS' },
          { id: 'v2', component: 'Text', text: `${rss} MB` },
          { id: 'r3', component: 'Row', justify: 'spaceBetween', children: ['u3', 'v3'] },
          { id: 'u3', component: 'Text', text: 'Heap' },
          { id: 'v3', component: 'Text', text: `${heapPct}%` },
          { id: 'r4', component: 'Row', justify: 'spaceBetween', children: ['u4', 'v4'] },
          { id: 'u4', component: 'Text', text: 'Load' },
          { id: 'v4', component: 'Text', text: `${load}` },
          { id: 'r5', component: 'Row', justify: 'spaceBetween', children: ['u5', 'v5'] },
          { id: 'u5', component: 'Text', text: 'Node' },
          { id: 'v5', component: 'Text', text: process.version },
          { id: 'prog', component: 'ProgressBar', label: 'Heap usage', value: heapPct, max: 100 },
          { id: 'callout', component: 'Callout', text: 'All systems online', tone: 'positive' }
        ],
        fallback: `MADARA X-MD Dashboard\nUptime: ${h}h ${m}m ${s}s | RSS: ${rss}MB | Heap: ${heapPct}% | Load: ${load}`
      })
    ];

    await sendA2UI(sock, from, sections, { quoted: msg });
  }
};