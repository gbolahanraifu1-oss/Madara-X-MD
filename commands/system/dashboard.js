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
    const rss = Math.round(process.memoryUsage().rss / 1024 / 1024);
    const heap = process.memoryUsage();
    const heapPct = Math.min(100, Math.round((heap.heapUsed / heap.heapTotal) * 100));
    const load = os.loadavg()[0].toFixed(2);

    const sections = [
      buildSurface({
        name: 'MADARA X-MD · Dashboard',
        model: { status: 'All systems online', load, rss, heapPct, uptime: `${h}h ${m}m ${s}s` },
        content: [
          { id: 'root', component: 'Column', children: ['head', 'status', 'stats', 'progress', 'timeline'] },
          { id: 'head', component: 'Header', title: 'MADARA X-MD', subtitle: 'System Dashboard' },
          { id: 'status', component: 'Callout', text: 'All systems online', tone: 'positive' },
          {
            id: 'stats',
            component: 'Stats',
            layout: 'grid',
            items: [
              { label: 'Uptime', value: `${h}h ${m}m ${s}s` },
              { label: 'RSS', value: `${rss} MB` },
              { label: 'Heap', value: `${heapPct}%` },
              { label: 'Load', value: load },
              { label: 'Platform', value: `${os.platform()} ${os.arch()}` },
              { label: 'Node', value: process.version }
            ]
          },
          { id: 'progress', component: 'ProgressBar', label: 'Heap usage', value: heapPct, max: 100 },
          {
            id: 'timeline',
            component: 'Timeline',
            marker: 'dot',
            items: [
              { title: 'Boot', time: '00:00', state: 'done' },
              { title: 'Running', time: `${h}:${String(m).padStart(2, '0')}`, state: 'current' }
            ]
          }
        ],
        fallback: `MADARA X-MD Dashboard\nUptime: ${h}h ${m}m ${s}s | RSS: ${rss}MB | Heap: ${heapPct}% | Load: ${load}`
      })
    ];

    await sendA2UI(sock, from, sections, { quoted: msg });
  }
};