// language: JavaScript, file: commands/ai/generate.js
'use strict';

const axios = require('axios');
const { generateImage } = require('../../utils/smartAI');
const { sendImageCarousel, sendFallbackImages } = require('../../lib/mediaCarousel');

const UNSPLASH_ACCESS_KEY = process.env.UNSPLASH_ACCESS_KEY || '';

async function fetchFromUnsplash(prompt) {
    if (!UNSPLASH_ACCESS_KEY) return null;
    try {
        const { data } = await axios.get('https://api.unsplash.com/photos/random', {
            params: { query: prompt, orientation: 'squarish', count: 1 },
            headers: { Authorization: `Client-ID ${UNSPLASH_ACCESS_KEY}` },
            timeout: 30000
        });
        const item = Array.isArray(data) ? data[0] : data;
        const url = item?.urls?.regular || item?.urls?.full || item?.urls?.small;
        if (!url) return null;
        const res = await axios.get(url, { responseType: 'arraybuffer', timeout: 60000 });
        const buf = Buffer.from(res.data);
        if (!buf || buf.length < 1024) return null;
        return {
            buf,
            url,
            credit: item?.user?.name ? `Photo by ${item.user.name} on Unsplash` : 'Unsplash',
            model: 'Unsplash'
        };
    } catch (e) {
        console.error('[generate:unsplash]', e.message);
        return null;
    }
}

module.exports = {
    name: 'generate',
    aliases: ['gen', 'img'],
    description: 'Generate AI images and send as carousel',
    category: 'ai',
    usage: '.generate <prompt> [count]',

    async execute(sockOrBag, msgArg, argsArg, ctxArg) {
        let sock = sockOrBag, msg = msgArg, args = argsArg, ctx = ctxArg;
        if (sockOrBag && sockOrBag.sock && !msgArg) {
            const bag = sockOrBag;
            sock = bag.sock;
            msg = bag.msg;
            args = bag.args || [];
            ctx = bag;
        }

        const from = ctx?.from || ctx?.chat || msg?.key?.remoteJid;
        const reply = ctx?.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });

        if (!args?.length) {
            return reply(
                `🎨 *AI Image Generator*\n\n` +
                `Usage: .generate <description> [count]\n` +
                `Example: .generate cat in spacesuit 3`
            );
        }

        let count = 1;
        const last = String(args[args.length - 1]);
        if (/^[1-4]$/.test(last)) {
            count = parseInt(last, 10);
            args = args.slice(0, -1);
        }

        const prompt = args.join(' ').trim();
        if (!prompt) return reply('❌ Prompt missing.');

        await reply(`🎨 *Generating ${count} image(s)...* please wait.`);

        const items = [];
        for (let i = 0; i < count; i++) {
            let result = null;
            const buf = await generateImage(prompt);
            if (buf) result = { buf, credit: null, model: 'Pollinations AI (Flux)' };
            if (!result) result = await fetchFromUnsplash(prompt);
            if (!result?.buf?.length) continue;

            items.push({
                buffer: result.buf,
                title: prompt.slice(0, 40),
                caption: `🎨 ${prompt}\nSource: ${result.model}${result.credit ? '\n' + result.credit : ''}`,
                url: result.url || undefined,
                buttonText: result.url ? 'Open source' : undefined
            });
        }

        if (!items.length) {
            return reply('❌ Image generation is temporarily unavailable. Please try again shortly.');
        }

        if (items.length === 1) {
            try {
                await sock.sendMessage(from, {
                    image: items[0].buffer,
                    caption: items[0].caption
                }, { quoted: msg });
                return;
            } catch (e) {
                console.error('[generate:single]', e.message);
            }
        }

        try {
            await sendImageCarousel(sock, from, items, {
                title: `🎨 ${prompt}`,
                footer: 'MADARA X-MD · AI Image',
                headerTitle: '✦ AI IMAGE CAROUSEL ✦',
                quoted: msg
            });
            return;
        } catch (e) {
            console.error('[generate:carousel]', e.message);
        }

        try {
            await sendFallbackImages(sock, from, items, { quoted: msg });
        } catch (e) {
            console.error('[generate:fallback]', e.message);
            await reply('❌ Failed to send generated images.');
        }
    }
};