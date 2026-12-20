// language: JavaScript, file: commands/utility/pint.js
'use strict';

const axios = require('axios');

let a2ui = null;
try { a2ui = require('../../lib/a2ui'); } catch (_) {}

function buildPintSections(query, urls) {
    if (!a2ui || typeof a2ui.buildSurface !== 'function') return null;

    const children = ['title', 'div', 'r1', 'callout'];
    const comps = [
        { id: 'root', component: 'Card', child: 'main' },
        { id: 'main', component: 'Column', children },

        { id: 'title', component: 'Text', text: `🖼️ Pinterest · ${query}`, variant: 'h2' },
        { id: 'div', component: 'Divider', axis: 'horizontal' },

        { id: 'r1', component: 'Row', justify: 'spaceBetween', children: ['k1', 'v1'] },
        { id: 'k1', component: 'Text', text: 'Results' },
        { id: 'v1', component: 'Text', text: String(urls.length) },

        { id: 'callout', component: 'Callout', text: `Pins for ${query}`, tone: 'positive' }
    ];

    urls.slice(0, 4).forEach((u, i) => {
        comps.push({
            id: `img${i}`,
            component: 'Image',
            url: u,
            description: `${query} ${i + 1}`,
            fit: 'cover',
            variant: 'mediumFeature'
        });
        children.splice(2 + i, 0, `img${i}`);
    });

    return [
        a2ui.buildSurface({
            name: 'Pinterest',
            catalog: 1,
            content: comps,
            fallback: urls.join('\n')
        })
    ];
}

module.exports = {
    name: 'pint',
    aliases: ['pinterest', 'pin', 'pins'],
    category: 'general',
    desc: 'Pinterest image card (A2UI)',
    usage: '.pint <query>',

    async execute(sock, msg, args, ctx) {
        const from = ctx?.from || msg.key.remoteJid;
        const reply = ctx?.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });

        const query = (args || []).join(' ').trim();
        if (!query) return reply('🖼️ Usage: .pint bmw');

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
        } catch (e) {
            console.error('[pint:search]', e.message);
        }

        if (!urls.length) return reply(`❌ No results for ${query}`);

        const sections = buildPintSections(query, urls);
        if (sections && a2ui && typeof a2ui.sendA2UI === 'function') {
            try {
                const sent = await a2ui.sendA2UI(sock, from, sections, { quoted: msg });
                if (sent) return;
            } catch (e) {
                console.error('[pint:a2ui]', e.message);
            }
        }

        // Fallback text
        await reply(urls.join('\n'));
    }
};