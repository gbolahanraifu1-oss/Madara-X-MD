// language: JavaScript, file: commands/system/allmenu.js
'use strict';

const fs = require('fs');
const path = require('path');

let a2ui = null;
try { a2ui = require('../../lib/a2ui'); } catch (_) {}

function getCategories() {
    const dir = path.resolve('./commands');
    const map = new Map();
    if (!fs.existsSync(dir)) return map;

    for (const cat of fs.readdirSync(dir)) {
        const catPath = path.join(dir, cat);
        if (!fs.statSync(catPath).isDirectory()) continue;
        const files = fs.readdirSync(catPath).filter(f => f.endsWith('.js'));
        if (!files.length) continue;
        map.set(cat, files.map(f => f.replace(/\.js$/, '')));
    }
    return map;
}

module.exports = {
    name: 'allmenu',
    aliases: ['menu', 'help', 'allcmds', 'commands'],
    category: 'system',
    desc: 'Command list (A2UI CheckBox rows)',
    usage: '.allmenu',

    async execute(sock, msg, args, ctx) {
        const from = ctx?.from || msg.key.remoteJid;
        const reply = ctx?.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });

        const prefix = ctx?.settings?.prefix || '.';
        const cats = getCategories();
        if (!cats.size) return reply('❌ No commands loaded.');

        const entries = [...cats.entries()].sort((a, b) => a[0].localeCompare(b[0]));

        if (a2ui?.buildSurface && a2ui?.sendA2UI) {
            const components = [
                { id: 'root', component: 'Card', child: 'main' },
                { id: 'main', component: 'Column', children: ['title', 'div', 'sub', 'rows'] },
                { id: 'title', component: 'Text', text: '📦 COMMANDS', variant: 'h2' },
                { id: 'div', component: 'Divider', axis: 'horizontal' },
                { id: 'sub', component: 'Text', text: `${cats.size} categories · ${prefix}` }
            ];

            const rowIds = [];
            entries.forEach(([cat, cmds], i) => {
                components.push({
                    id: `h${i}`,
                    component: 'Text',
                    text: `${cat.toUpperCase()} (${cmds.length})`,
                    variant: 'h3'
                });
                components.push({
                    id: `cb${i}`,
                    component: 'CheckBox',
                    label: cmds.slice(0, 15).map(c => `${prefix}${c}`).join(' · ') + (cmds.length > 15 ? ' …' : ''),
                    value: false
                });
                rowIds.push(`h${i}`, `cb${i}`);
            });

            components.push({
                id: 'rows',
                component: 'Column',
                children: rowIds
            });

            const fallback = entries
                .map(([cat, cmds]) => `${cat.toUpperCase()} (${cmds.length}): ${cmds.slice(0, 12).map(c => prefix + c).join(', ')}`)
                .join('\n');

            try {
                const sent = await a2ui.sendA2UI(sock, from, [
                    a2ui.buildSurface({
                        name: 'All Menu',
                        catalog: 1,
                        content: components,
                        fallback: fallback.slice(0, 1800)
                    })
                ], { quoted: msg });
                if (sent) return;
            } catch (e) {
                console.error('[allmenu:a2ui]', e.message);
            }
        }

        const text = entries
            .map(([cat, cmds]) => `*${cat.toUpperCase()}* (${cmds.length})\n${cmds.map(c => prefix + c).join(' · ')}`)
            .join('\n\n');
        await reply(text);
    }
};