// language: JavaScript, file: commands/system/status.js
'use strict';

const os = require('os');

let a2ui = null;
try { a2ui = require('../../lib/a2ui'); } catch (_) {}

module.exports = {
    name: 'status',
    aliases: ['health', 'status2', 'pong'],
    category: 'system',
    desc: 'Bot status card (A2UI v1)',
    usage: '.status',

    async execute(sock, msg, args, ctx) {
        const from = ctx?.from || msg.key.remoteJid;
        const reply = ctx?.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });

        const uptime = process.uptime();
        const h = Math.floor(uptime / 3600);
        const m = Math.floor((uptime % 3600) / 60);
        const s = Math.floor(uptime % 60);
        const mem = process.memoryUsage();
        const rss = Math.round(mem.rss / 1024 / 1024);
        const heapPct = Math.min(100, Math.round((mem.heapUsed / mem.heapTotal) * 100));

        if (a2ui && typeof a2ui.buildSurface === 'function' && typeof a2ui.sendA2UI === 'function') {
            const sections = [
                a2ui.buildSurface({
                    name: 'Status',
                    catalog: 1,
                    content: [
                        { id: 'root', component: 'Card', child: 'main' },
                        {
                            id: 'main', component: 'Column',
                            children: ['title', 'div', 'r1', 'r2', 'r3', 'r4', 'prog', 'callout']
                        },
                        { id: 'title', component: 'Text', text: '📡 Status', variant: 'h2' },
                        { id: 'div', component: 'Divider', axis: 'horizontal' },

                        { id: 'r1', component: 'Row', justify: 'spaceBetween', children: ['k1', 'v1'] },
                        { id: 'k1', component: 'Text', text: 'Uptime' },
                        { id: 'v1', component: 'Text', text: `${h}h ${m}m ${s}s` },

                        { id: 'r2', component: 'Row', justify: 'spaceBetween', children: ['k2', 'v2'] },
                        { id: 'k2', component: 'Text', text: 'RSS' },
                        { id: 'v2', component: 'Text', text: `${rss} MB` },

                        { id: 'r3', component: 'Row', justify: 'spaceBetween', children: ['k3', 'v3'] },
                        { id: 'k3', component: 'Text', text: 'Platform' },
                        { id: 'v3', component: 'Text', text: `${os.platform()} ${os.arch()}` },

                        { id: 'r4', component: 'Row', justify: 'spaceBetween', children: ['k4', 'v4'] },
                        { id: 'k4', component: 'Text', text: 'Node' },
                        { id: 'v4', component: 'Text', text: process.version },

                        { id: 'prog', component: 'ProgressBar', label: 'Heap usage', value: heapPct, max: 100 },
                        { id: 'callout', component: 'Callout', text: 'All systems online', tone: 'positive' }
                    ],
                    fallback: `Status: Online\nUptime: ${h}h ${m}m ${s}s\nRSS: ${rss}MB`
                })
            ];

            try {
                const sent = await a2ui.sendA2UI(sock, from, sections, { quoted: msg });
                if (sent) return;
            } catch (e) {
                console.error('[status:a2ui]', e.message);
            }
        }

        await reply(`Status: Online\nUptime: ${h}h ${m}m ${s}s\nRSS: ${rss}MB`);
    }
};