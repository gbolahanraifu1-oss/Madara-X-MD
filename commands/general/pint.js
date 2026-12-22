// language: JavaScript, file: commands/utility/pint.js
'use strict';

const axios = require('axios');
const { sendImageCarousel, sendFallbackImages } = require('../../lib/mediaCarousel');

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

async function fetchUrls(query) {
    try {
        const { data } = await axios.get('https://prexzyapis.com/search/pinterest', {
            params: { q: query },
            timeout: 15000,
            headers: { 'User-Agent': BROWSER_UA }
        });
        const seen = new Set();
        return Array.isArray(data?.data)
            ? data.data.map(u => String(u || '').trim())
                .filter(u => /^https?:\/\//i.test(u) && !seen.has(u) && seen.add(u))
                .slice(0, 6)
            : [];
    } catch (e) {
        console.error('[pint:search]', e.message);
        return [];
    }
}

async function fetchBuffer(url) {
    const res = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 20000,
        maxContentLength: 8 * 1024 * 1024,
        headers: {
            'User-Agent': BROWSER_UA,
            'Referer': 'https://www.pinterest.com/',
            'Accept': 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8'
        }
    });
    return Buffer.from(res.data);
}

module.exports = {
    name: 'pint',
    aliases: ['pinterest', 'pin', 'pins'],
    category: 'general',
    desc: 'Pinterest image carousel with regenerate',
    usage: '.pint <query>',

    async execute(sock, msg, args, ctx) {
        const from = ctx?.from || msg.key.remoteJid;
        const prefix = ctx?.settings?.prefix || '.';
        const reply = ctx?.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });

        const query = (args || []).join(' ').trim();
        if (!query) return reply('🖼️ Usage: .pint bmw');

        const urls = await fetchUrls(query);
        if (!urls.length) return reply(`❌ No results for ${query}`);

        const regenId = `regen:${prefix}pint ${query}`;

        const items = [];
        for (let i = 0; i < urls.length; i++) {
            try {
                const buf = await fetchBuffer(urls[i]);
                if (!buf?.length) continue;
                items.push({
                    buffer: buf,
                    title: `${query} · ${i + 1}`,
                    caption: `📌 ${query} (${i + 1}/${urls.length})`,
                    id: `pint_${Date.now()}_${i}`,
                    buttonText: "I'm interested",
                    url: urls[i],
                    regenId
                });
            } catch (e) {
                console.error('[pint:fetch]', urls[i], e.message);
            }
        }

        if (!items.length) return reply('❌ Images unusable.');

        try {
            await sendImageCarousel(sock, from, items, {
                title: `📌 ${query}`,
                footer: 'Pinterest · MADARA X-MD',
                headerTitle: `✦ ${query} ✦`,
                quoted: msg
            });
            return;
        } catch (e) {
            console.error('[pint:carousel]', e.message);
        }

        try {
            const sent = await sendFallbackImages(sock, from, items, { quoted: msg });
            if (!sent) await reply('❌ Failed to send images.');
        } catch (e) {
            console.error('[pint:fallback]', e.message);
            await reply('❌ Failed to send images.');
        }
    }
};