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

// Meta AI status quote with Akatsuki's Eye sigil instead of </>
const META_AI_QUOTE = {
    key: {
        participant: "13135550002@s.whatsapp.net",
        remoteJid: "status@broadcast",
        fromMe: false
    },
    message: {
        conversation: "卍 𝘼𝙠𝙖𝙩𝙨𝙪𝙠𝙞'𝙨 𝙀𝙮𝙚"
    }
};

function sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
function trimCooldowns() {
    const now = Date.now();
    for (const [key, expires] of cooldowns) if (expires <= now) cooldowns.delete(key);
}

async function fetchJson(url, label) {
    const response = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`${label} returned HTTP ${response.status}`);
    return response.json();
}

async function findImages(query, limit = MAX_RESULTS) {
    const url = new URL('https://prexzyapis.com/search/pinterest');
    url.search = new URLSearchParams({ q: query });
    const payload = await fetchJson(url, 'Prexzy Pinterest search');
    if (payload?.status !== true || Number(payload?.statusCode) !== 200 || !Array.isArray(payload?.data)) {
        throw new Error('Prexzy returned an invalid Pinterest response');
    }

    const seen = new Set();
    return payload.data
        .map(v => String(v || '').trim())
        .filter(v => /^https?:\/\/[^\s]+$/i.test(v) && !seen.has(v) && seen.add(v))
        .slice(0, Math.max(1, Number(limit) || MAX_RESULTS))
        .map((imageUrl, index) => ({
            url: imageUrl,
            title: `${query} · result ${index + 1}`,
            mime: '',
            size: 0,
        }));
}

async function fetchImage(url) {
    const response = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`image returned HTTP ${response.status}`);
    const contentType = String(response.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('image/')) throw new Error('search result was not an image');
    const length = Number(response.headers.get('content-length') || 0);
    if (length > MAX_IMAGE_BYTES) throw new Error('image is too large');
    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) throw new Error('invalid image size');
    return buffer;
}

function ctaUrl(displayText, url) {
    return {
        name: 'cta_url',
        buttonParamsJson: JSON.stringify({
            display_text: displayText,
            url,
            merchant_url: url,
        }),
    };
}

function nativeFlowBizNode() {
    return [{
        tag: 'biz',
        attrs: {},
        content: [{
            tag: 'interactive',
            attrs: { type: 'native_flow', v: '1' },
            content: [{
                tag: 'native_flow',
                attrs: { v: '9', name: 'carousel_card_metadata' },
            }],
        }],
    }];
}

function aiContextInfo() {
    return {
        forwardingScore: 1,
        isForwarded: true,
        forwardOrigin: 4,
        forwardedAiBotMessageInfo: { botJid: '0@bot' },
        aiProvenance: {
            c2PaMetadata: { createdWithGenAi: true, editedWithGenAi: true },
            iptcMetadata: { createdWithGenAi: true, editedWithGenAi: true },
        },
    };
}

async function buildImageMessage(sock, buffer) {
    const content = await generateWAMessageContent(
        { image: buffer },
        { upload: sock.waUploadToServer }
    );
    if (!content?.imageMessage) throw new Error('generateWAMessageContent returned no imageMessage');
    return content.imageMessage;
}

async function buildCard({ sock, buffer, index, total, query, title, pinterestUrl }) {
    const imageMessage = await buildImageMessage(sock, buffer);

    return proto.Message.InteractiveMessage.fromObject({
        header: proto.Message.InteractiveMessage.Header.fromObject({
            title: `${query} · ${index}/${total}`,
            hasMediaAttachment: true,
            imageMessage,
        }),
        body: proto.Message.InteractiveMessage.Body.fromObject({
            text: `📌 *${query}*\n${index}/${total}${title ? `\n_${title.slice(0, 120)}_` : ''}`,
        }),
        footer: proto.Message.InteractiveMessage.Footer.fromObject({
            text: 'Pinterest · MADARA X-MD',
        }),
        nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.fromObject({
            buttons: [ctaUrl('Open in Pinterest', pinterestUrl)],
            messageVersion: 1,
        }),
        contextInfo: aiContextInfo()
    });
}

async function sendCarousel({ sock, msg, from, query, cards }) {
    if (!proto?.Message?.InteractiveMessage?.CarouselMessage) {
        throw new Error('Baileys build lacks CarouselMessage proto');
    }

    const interactiveMessage = proto.Message.InteractiveMessage.fromObject({
        body: { text: `📌 *${query}*\nSwipe through ${cards.length} results below.` },
        footer: { text: 'MADARA X-MD · PINTEREST-STYLE SEARCH' },
        header: { title: '✦ PINTEREST-STYLE SEARCH ✦', hasMediaAttachment: false },
        contextInfo: aiContextInfo(),
        carouselMessage: proto.Message.InteractiveMessage.CarouselMessage.fromObject({
            cards,
            messageVersion: 1,
            carouselCardType: 1, // HSCROLL_CARDS
        }),
    });

    const wrapped = generateWAMessageFromContent(from, {
        messageContextInfo: {
            deviceListMetadataVersion: 2,
            deviceListMetadata: {
                senderKeyHash: Buffer.alloc(32, 1),
                senderTimestamp: Date.now(),
                senderKeyIndexes: [0],
                senderAccountType: 0,
                receiverAccountType: 0,
            },
            botMetadata: {
                personaId: 'madara-x-md',
                botResponseId: `resp_${Date.now()}`,
                capabilityMetadata: {
                    capabilities: [9, 22, 34, 44, 47, 55, 94],
                },
                streamPhase: 3,
            },
        },
        interactiveMessage,
    }, { userJid: sock.user?.id, quoted: META_AI_QUOTE });

    await sock.relayMessage(from, wrapped.message, {
        messageId: wrapped.key.id,
        additionalNodes: nativeFlowBizNode(),
    });
}

async function sendFallbackImages({ sock, msg, from, query, buffers, pinterestUrl }) {
    for (let i = 0; i < buffers.length; i++) {
        await sock.sendMessage(from, {
            image: buffers[i].buffer,
            caption: `📌 *${query}*\n${i + 1}/${buffers.length}${buffers[i].title ? `\n_${buffers[i].title.slice(0, 120)}_` : ''}\n\n🔗 ${pinterestUrl}`,
        }, i === 0 ? { quoted: META_AI_QUOTE } : undefined);
        if (i < buffers.length - 1) await sleep(400);
    }
}

module.exports = {
    name: 'pint',
    aliases: ['pinterest', 'pin', 'pins'],
    category: 'general',
    desc: 'Find six Pinterest-style images for a search prompt',
    usage: '.pint Elon Musk | .pint Billie Eilish | .pint BMW',

    async execute(sock, msg, args, ctx) {
        const from = ctx?.from || msg?.key?.remoteJid;
        const sender = ctx?.sender || msg?.key?.participant || from;
        const reply = ctx?.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(from, { text: t }, { quoted: META_AI_QUOTE });

        trimCooldowns();
        const query = String(Array.isArray(args) ? args.join(' ') : (args || '')).trim().replace(/\s+/g, ' ');
        if (!query) return reply('🖼️ Usage: *.pint Elon Musk*\nSend six image results for your prompt.');
        if (query.length > 120) return reply('❌ Keep the image search prompt under 120 characters.');

        const key = `${from || 'chat'}:${sender || 'user'}`;
        const expires = cooldowns.get(key) || 0;
        if (expires > Date.now()) {
            return reply(`⏳ Please wait *${Math.ceil((expires - Date.now()) / 1000)}s* before using .pint again.`);
        }
        cooldowns.set(key, Date.now() + COOLDOWN_MS);

        try {
            await reply(`🔎 Searching six images for *${query}*...`);
            const results = await findImages(query);
            if (!results.length) {
                cooldowns.delete(key);
                return reply(`❌ No safe image results found for *${query}*. Try a broader prompt.`);
            }

            const pinterestUrl = `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(query)}`;

            const fetched = [];
            for (const result of results) {
                try {
                    const buffer = await fetchImage(result.url);
                    fetched.push({ buffer, title: result.title });
                    if (fetched.length < results.length) await sleep(FETCH_DELAY_MS);
                } catch (error) {
                    console.error('[pint:fetch]', result.url, error?.message || error);
                }
            }

            if (!fetched.length) {
                cooldowns.delete(key);
                return reply('❌ The image source returned unusable results. Try again with another prompt.');
            }

            let cards;
            try {
                cards = await Promise.all(fetched.map((item, i) =>
                    buildCard({
                        sock,
                        buffer: item.buffer,
                        index: i + 1,
                        total: fetched.length,
                        query,
                        title: item.title,
                        pinterestUrl,
                    })
                ));
            } catch (error) {
                console.error('[pint:build-cards]', error);
                cooldowns.delete(key);
                return reply('❌ Could not prepare the images for the carousel. Try again shortly.');
            }

            try {
                await sendCarousel({ sock, msg, from, query, cards });
            } catch (error) {
                console.error('[pint:carousel]', error);
                await reply('⚠️ Carousel isn\'t supported by this Baileys build — sending the images individually instead.');
                await sendFallbackImages({ sock, msg, from, query, buffers: fetched, pinterestUrl });
            }

        } catch (error) {
            cooldowns.delete(key);
            console.error('[pint]', error);
            return reply('❌ Image search is temporarily unavailable. Please try again shortly.');
        }
    },

    _private: { findImages, fetchImage, cooldowns, ctaUrl, buildCard, sendCarousel, META_AI_QUOTE },
};