// language: JavaScript, file: commands/utility/pint.js
'use strict';

const {
    generateWAMessageFromContent,
    generateWAMessageContent,
    proto
} = require('@itsliaaa/baileys');

const COOLDOWN_MS = 45_000;
const FETCH_DELAY_MS = 400;
const MAX_RESULTS = 6;
const MAX_IMAGE_BYTES = 7 * 1024 * 1024;
const USER_AGENT = 'MADARA-MD/3.0 image-search';
const FETCH_TIMEOUT_MS = 15_000;
const cooldowns = new Map();

const META_AI_QUOTE = {
    key: {
        participant: "13135550002@s.whatsapp.net",
        remoteJid: "status@broadcast",
        fromMe: false
    },
    message: {
        conversation: "卍 𝙈𝙖𝙙𝙖𝙧𝙖"
    }
};

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function trimCooldowns() {
    const now = Date.now();
    for (const [k, exp] of cooldowns) if (exp <= now) cooldowns.delete(k);
}

async function fetchJson(url, label) {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!res.ok) throw new Error(`${label} HTTP ${res.status}`);
    return res.json();
}

async function findImages(query, limit = MAX_RESULTS) {
    const url = new URL('https://prexzyapis.com/search/pinterest');
    url.search = new URLSearchParams({ q: query });
    const payload = await fetchJson(url, 'Prexzy');
    if (payload?.status !== true || Number(payload?.statusCode) !== 200 || !Array.isArray(payload?.data)) {
        throw new Error('Prexzy invalid response');
    }
    const seen = new Set();
    return payload.data.map(v => String(v || '').trim())
        .filter(v => /^https?:\/\/[^\s]+$/i.test(v) && !seen.has(v) && seen.add(v))
        .slice(0, limit)
        .map((u, i) => ({ url: u, title: `${query} · ${i + 1}` }));
}

async function fetchImage(url) {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const ct = String(res.headers.get('content-type') || '').toLowerCase();
    if (!ct.startsWith('image/')) throw new Error('not image');
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length || buf.length > MAX_IMAGE_BYTES) throw new Error('bad size');
    return buf;
}

function ctaUrl(text, url) {
    return { name: 'cta_url', buttonParamsJson: JSON.stringify({ display_text: text, url, merchant_url: url }) };
}

function nativeFlowBizNode() {
    return [{
        tag: 'biz', attrs: {},
        content: [{
            tag: 'interactive', attrs: { type: 'native_flow', v: '1' },
            content: [{ tag: 'native_flow', attrs: { v: '9', name: 'carousel_card_metadata' } }],
        }],
    }];
}

async function buildCard({ sock, buffer, index, total, query, title, pinterestUrl }) {
    const uploadFn = typeof sock.waUploadToServer === 'function'
        ? sock.waUploadToServer.bind(sock)
        : sock.waUploadToServer;
    const content = await generateWAMessageContent(
        { image: buffer },
        { upload: uploadFn }
    );
    const imageMessage = content?.imageMessage;
    if (!imageMessage) throw new Error('no imageMessage');

    return proto.Message.InteractiveMessage.fromObject({
        header: proto.Message.InteractiveMessage.Header.fromObject({
            title: `${query} · ${index}/${total}`,
            hasMediaAttachment: true,
            imageMessage,
        }),
        body: proto.Message.InteractiveMessage.Body.fromObject({
            text: `📌 *${query}* ${index}/${total}${title ? `\n_${title.slice(0, 100)}_` : ''}`,
        }),
        footer: proto.Message.InteractiveMessage.Footer.fromObject({ text: 'Pinterest · MADARA X-MD' }),
        nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.fromObject({
            buttons: [ctaUrl('Open in Pinterest', pinterestUrl)],
            messageVersion: 1,
        }),
    });
}

async function sendCarousel({ sock, msg, from, query, cards }) {
    const interactiveMessage = proto.Message.InteractiveMessage.fromObject({
        body: { text: `📌 *${query}*\nSwipe through ${cards.length} results.` },
        footer: { text: 'MADARA X-MD · PINTEREST SEARCH' },
        header: { title: '✦ PINTEREST SEARCH ✦', hasMediaAttachment: false },
        carouselMessage: proto.Message.InteractiveMessage.CarouselMessage.fromObject({
            cards,
            messageVersion: 1,
            carouselCardType: 1,
        }),
    });

    const wrapped = generateWAMessageFromContent(from, {
        viewOnceMessage: {
            message: {
                messageContextInfo: {
                    deviceListMetadataVersion: 2,
                    deviceListMetadata: {
                        senderKeyHash: Buffer.alloc(32, 1),
                        senderTimestamp: Date.now(),
                        senderKeyIndexes: [0],
                        senderAccountType: 0,
                        receiverAccountType: 0,
                    },
                },
                interactiveMessage,
            },
        },
    }, { userJid: sock.user?.id, quoted: META_AI_QUOTE });

    const relay = typeof sock.relayMessage === 'function' ? sock.relayMessage.bind(sock) : sock.relayMessage;
    await relay(from, wrapped.message, {
        messageId: wrapped.key.id,
        additionalNodes: nativeFlowBizNode(),
    });
}

async function sendFallbackImages({ sock, msg, from, query, buffers, pinterestUrl }) {
    for (let i = 0; i < buffers.length; i++) {
        await sock.sendMessage(from, {
            image: buffers[i].buffer,
            caption: `📌 *${query}* ${i + 1}/${buffers.length}\n🔗 ${pinterestUrl}`,
        }, i === 0 ? { quoted: META_AI_QUOTE } : undefined);
        if (i < buffers.length - 1) await sleep(400);
    }
}

module.exports = {
    name: 'pint',
    aliases: ['pinterest', 'pin', 'pins'],
    category: 'general',
    desc: 'Find six Pinterest-style images',
    usage: '.pint bmw',

    async execute(sock, msg, args, ctx) {
        const from = ctx?.from || msg?.key?.remoteJid;
        const reply = ctx?.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(from, { text: t }, { quoted: META_AI_QUOTE });

        trimCooldowns();
        const query = String(Array.isArray(args) ? args.join(' ') : (args || '')).trim();
        if (!query) return reply('🖼️ Usage: *.pint bmw*');

        try {
            await reply(`🔎 Searching six images for *${query}*...`);
            const results = await findImages(query);
            if (!results.length) return reply('❌ No results.');

            const pinterestUrl = `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(query)}`;
            const fetched = [];
            for (const r of results) {
                try {
                    const buffer = await fetchImage(r.url);
                    fetched.push({ buffer, title: r.title });
                    if (fetched.length < results.length) await sleep(FETCH_DELAY_MS);
                } catch (e) { console.error('[pint:fetch]', e.message); }
            }
            if (!fetched.length) return reply('❌ Images unusable.');

            let cards;
            try {
                cards = await Promise.all(fetched.map((item, i) =>
                    buildCard({ sock, buffer: item.buffer, index: i + 1, total: fetched.length, query, title: item.title, pinterestUrl })
                ));
            } catch (e) {
                console.error('[pint:build-cards]', e);
                await sendFallbackImages({ sock, msg, from, query, buffers: fetched, pinterestUrl });
                return;
            }

            try {
                await sendCarousel({ sock, msg, from, query, cards });
            } catch (e) {
                console.error('[pint:carousel]', e);
                await sendFallbackImages({ sock, msg, from, query, buffers: fetched, pinterestUrl });
            }
        } catch (e) {
            console.error('[pint]', e);
            return reply(`❌ Image search error: ${e.message}`);
        }
    },
};