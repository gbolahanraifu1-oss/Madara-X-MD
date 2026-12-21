// language: JavaScript, file: commands/system/allmenu.js
'use strict';

const fs = require('fs');
const path = require('path');

let a2ui = null;
try { a2ui = require('../../lib/a2ui'); } catch (_) {}

const CATS_PER_PAGE = 8;
const CMDS_PER_TAB = 40;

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

function buildPlain(entries, prefix) {
    return entries
        .map(([cat, cmds]) => {
            const list = cmds.slice(0, 15).map(c => prefix + c).join(' · ');
            const more = cmds.length > 15 ? ` … +${cmds.length - 15} more` : '';
            return `*${cat.toUpperCase()}* (${cmds.length})\n${list}${more}`;
        })
        .join('\n\n');
}

function buildTabsSurface(entries, prefix, page, totalPages) {
    const tabs = entries.map(([cat], i) => ({
        title: cat.slice(0, 14).toUpperCase(),
        child: `tab_${i}`
    }));

    const children = ['title', 'sub', 'div', 'tabs', 'callout'];
    const comps = [
        { id: 'root', component: 'Card', child: 'main' },
        { id: 'main', component: 'Column', children },
        { id: 'title', component: 'Text', text: '📦 COMMANDS', variant: 'h2' },
        { id: 'sub', component: 'Text', text: `Page ${page}/${totalPages} · ${entries.length} categories` },
        { id: 'div', component: 'Divider', axis: 'horizontal' },
        { id: 'tabs', component: 'Tabs', tabs }
    ];

    entries.forEach(([cat, cmds], i) => {
        const lines = cmds.slice(0, CMDS_PER_TAB).map(c => `${prefix}${c}`);
        const extra = cmds.length > CMDS_PER_TAB ? `\n… +${cmds.length - CMDS_PER_TAB} more` : '';
        comps.push({
            id: `tab_${i}`,
            component: 'Column',
            children: [`th_${i}`, `tt_${i}`]
        });
        comps.push({
            id: `th_${i}`,
            component: 'Text',
            text: `${cat.toUpperCase()} (${cmds.length})`,
            variant: 'h3'
        });
        comps.push({
            id: `tt_${i}`,
            component: 'Text',
            text: lines.join('\n') + extra
        });
    });

    const start = entries[0][0].toUpperCase();
    const end = entries[entries.length - 1][0].toUpperCase();
    comps.push({
        id: 'callout',
        component: 'Callout',
        text: `Showing ${start} → ${end}${page < totalPages ? ` · use ${prefix}allmenu ${page + 1} for next page` : ''}`,
        tone: 'positive'
    });

    return a2ui.buildSurface({
        name: 'All Menu',
        catalog: 1,
        content: comps,
        fallback: buildPlain(entries, prefix).slice(0, 1800)
    });
}

module.exports = {
    name: 'allmenu',
    aliases: ['menu', 'help', 'allcmds', 'commands'],
    category: 'system',
    desc: 'Tabs-based command list (paginated)',
    usage: '.allmenu [page]',

    async execute(sockOrBag, msgArg, argsArg, ctxArg) {
        let sock = sockOrBag, msg = msgArg, args = argsArg, ctx = ctxArg;
        if (sockOrBag && sockOrBag.sock && !msgArg) {
            const bag = sockOrBag;
            sock = bag.sock;
            msg = bag.msg;
            args = bag.args || [];
            ctx = bag;
        }

        const from = ctx?.from || msg?.key?.remoteJid;
        const reply = ctx?.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });

        const prefix = ctx?.settings?.prefix || '.';
        const cats = getCategories();
        if (!cats.size) return reply('❌ No commands loaded.');

        const allEntries = [...cats.entries()].sort((a, b) => a[0].localeCompare(b[0]));
        const totalCmds = allEntries.reduce((n, [, c]) => n + c.length, 0);
        const totalPages = Math.max(1, Math.ceil(allEntries.length / CATS_PER_PAGE));

        let page = parseInt(args?.[0], 10);
        if (!Number.isFinite(page) || page < 1) page = 1;
        if (page > totalPages) page = totalPages;

        const startIdx = (page - 1) * CATS_PER_PAGE;
        const pageEntries = allEntries.slice(startIdx, startIdx + CATS_PER_PAGE);

        if (a2ui?.buildSurface && a2ui?.sendA2UI) {
            try {
                const section = buildTabsSurface(pageEntries, prefix, page, totalPages);
                const sent = await a2ui.sendA2UI(sock, from, [section], { quoted: msg });
                if (sent) return;
            } catch (e) {
                console.error('[allmenu:a2ui]', e.message);
            }
        }

        const header = `📦 *COMMANDS* — ${totalCmds} cmds · ${allEntries.length} cats · page ${page}/${totalPages}\n\n`;
        const footer = page < totalPages ? `\n\n_${prefix}allmenu ${page + 1} → next page_` : '';
        await reply(header + buildPlain(pageEntries, prefix) + footer);
    }
};