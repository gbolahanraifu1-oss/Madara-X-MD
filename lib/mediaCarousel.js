// language: JavaScript, file: lib/carousel.js
'use strict';

/**
 * MADARA image carousel
 * Prefer @itsliaaa/baileys high-level `cards` payload.
 * Falls back to interactiveMessage.carouselMessage + biz native_flow nodes.
 * Stamped with AI/Meta provenance + BotCapabilityMetadata flags.
 */

function resolveBaileys(sock) {
    return sock?._baileys || require('@itsliaaa/baileys');
}

function resolvePrefix(sock, msg) {
    return msg?.prefix || sock?.prefix || global?.prefix || '.';
}

/** Normalize one image input → Buffer | { url } usable by baileys */
function normalizeImage(img) {
    if (!img) return null;
    if (Buffer.isBuffer(img)) return img;
    if (typeof img === 'string') {
        if (/^https?:\/\//i.test(img)) return { url: img };
        return img;
    }
    if (typeof img === 'object') {
        if (Buffer.isBuffer(img.data)) return img.data;
        if (Buffer.isBuffer(img.buffer)) return img.buffer;
        if (img.url) return { url: String(img.url) };
        if (img.path) return String(img.path);
    }
    return null;
}

async function buildImageMessage(baileys, sock, image) {
    const media = normalizeImage(image);
    if (!media) throw new Error('Invalid image input');

    const content = await baileys.generateWAMessageContent(
        { image: media },
        { upload: sock.waUploadToServer }
    );
    if (content?.imageMessage) {
        content.imageMessage.imageSourceType = content.imageMessage.imageSourceType || 2; // AI_MODIFIED
    }
    return content.imageMessage;
}

/** AI/Meta contextInfo stamp */
function buildAiContextInfo(targetJid) {
    return {
        forwardingScore: 1,
        isForwarded: true,
        forwardOrigin: 4, // META_AI
        forwardedAiBotMessageInfo: { botJid: '0@bot' },
        aiProvenance: {
            c2PaMetadata: { createdWithGenAi: true, editedWithGenAi: true },
            iptcMetadata: { createdWithGenAi: true, editedWithGenAi: true },
        },
        mentionedJid: targetJid ? [targetJid] : [],
        quotedType: 0, // EXPLICIT
    };
}

/** BotCapabilityMetadata for rich image carousel / grid */
function buildBotCapabilityMetadata() {
    return {
        capabilities: [
            2,  // RICH_RESPONSE_HEADING
            7,  // RICH_RESPONSE_CODE
            8,  // RICH_RESPONSE_STRUCTURED_RESPONSE
            9,  // RICH_RESPONSE_INLINE_IMAGE
            21, // RICH_RESPONSE_SUB_HEADING
            22, // RICH_RESPONSE_GRID_IMAGE
            34, // RICH_RESPONSE_UNIFIED_RESPONSE
            44, // RICH_RESPONSE_UR_MEDIA_GRID_ENABLED
            47, // AI_RESPONSE_MODEL_BRANDING
            55, // RICH_RESPONSE_UR_BLOKS_ENABLED
            67, // AI_RICH_RESPONSE_ARTIFACTS_ENABLED
            94, // AI_RICH_RESPONSE_A2UI_CARDS_ENABLED
        ],
    };
}

/** BotMetadata block */
function buildBotMetadata() {
    return {
        personaId: 'madara-x-md',
        botResponseId: `resp_${Date.now()}`,
        capabilityMetadata: buildBotCapabilityMetadata(),
        renderingMetadata: {
            renderingConfigMetadata: {
                bloksVersioningId: '61a29b5e5d9db6cf2c3a5a24c3bfd8340bc098fb8972d56842ab28336b9d9171',
                pixelDensity: 67,
            },
        },
        streamPhase: 3, // LAST
    };
}

/** AIRichResponseContentItemsMetadata carousel metadata (optional wrapper) */
function buildRichCarouselMetadata(items) {
    return {
        contentType: 1, // CAROUSEL
        itemsMetadata: items.map((it) => ({
            reelItem: {
                title: String(it.title || '').slice(0, 80),
                profileIconUrl: it.profileIconUrl || '',
                thumbnailUrl: it.thumbnailUrl || '',
                videoUrl: it.videoUrl || '',
            },
        })),
    };
}

function cardButtons({ againCmd, viewCmd, index, total }) {
    const buttons = [
        {
            name: 'quick_reply',
            buttonParamsJson: JSON.stringify({
                display_text: '🔄 Generate again',
                id: againCmd,
            }),
        },
    ];
    if (viewCmd) {
        buttons.push({
            name: 'quick_reply',
            buttonParamsJson: JSON.stringify({
                display_text: '✨ Variation',
                id: viewCmd,
            }),
        });
    }
    if (total > 1) {
        buttons.push({
            name: 'quick_reply',
            buttonParamsJson: JSON.stringify({
                display_text: `📷 ${index + 1}/${total}`,
                id: `${againCmd} #${index + 1}`,
            }),
        });
    }
    return buttons.slice(0, 3);
}

/**
 * High-level path (itsliaaa/baileys cards API)
 */
async function sendViaCardsApi({ sock, from, buffers, title, caption, footer, againCmd, quoted, botMeta }) {
    const cards = buffers.map((img, i) => ({
        image: normalizeImage(img),
        title: `${title} · ${i + 1}/${buffers.length}`.slice(0, 60),
        caption: (caption || '').slice(0, 300) || undefined,
        footer: footer || 'MADARA X-MD',
        nativeFlow: [
            { text: '🔄 Again', id: againCmd },
            ...(caption ? [{ text: '✨ Variation', id: `${againCmd} variation` }] : []),
        ],
    }));

    const payload = {
        text: title,
        footer: footer || 'MADARA X-MD · swipe for more',
        cards,
        contextInfo: buildAiContextInfo(from),
        ...(botMeta ? { messageContextInfo: { botMetadata: botMeta } } : {}),
    };

    const opts = {};
    if (quoted?.key) opts.quoted = quoted;

    return sock.sendMessage(from, payload, opts);
}

/**
 * Low-level path (interactiveMessage + carouselMessage)
 */
async function sendViaInteractive({
    sock, msg, from, buffers, title, caption, footer, againCmd, baileys,
}) {
    const aiCtx = buildAiContextInfo(from);
    const botMeta = buildBotMetadata();

    const cards = [];
    for (let i = 0; i < buffers.length; i++) {
        const imageMessage = await buildImageMessage(baileys, sock, buffers[i]);
        cards.push({
            header: {
                title: `${title} · ${i + 1}/${buffers.length}`.slice(0, 60),
                hasMediaAttachment: true,
                imageMessage,
            },
            body: {
                text: (caption || `Image ${i + 1} of ${buffers.length}`).slice(0, 300),
            },
            footer: {
                text: (footer || 'MADARA X-MD').slice(0, 60),
            },
            nativeFlowMessage: {
                buttons: cardButtons({
                    againCmd,
                    viewCmd: caption ? `${againCmd} variation` : null,
                    index: i,
                    total: buffers.length,
                }),
                messageParamsJson: JSON.stringify({
                    from: 'madara-carousel',
                    index: i,
                    total: buffers.length,
                }),
                messageVersion: 1,
            },
        });
    }

    const interactiveMessage = {
        body: { text: title },
        footer: { text: footer || 'MADARA X-MD · swipe →' },
        contextInfo: aiCtx,
        carouselMessage: {
            cards,
            messageVersion: 1,
            carouselCardType: 1, // HSCROLL_CARDS (use 2 for ALBUM_IMAGE)
        },
    };

    const msgContent = baileys.generateWAMessageFromContent(
        from,
        {
            interactiveMessage,
            messageContextInfo: {
                botMetadata: botMeta,
                botMessageSecret: Buffer.from('madara_ai_carousel_secret'),
                deviceListMetadataVersion: 2,
                deviceListMetadata: {
                    senderKeyHash: Buffer.alloc(32, 1),
                    senderTimestamp: Date.now(),
                    senderKeyIndexes: [0],
                    senderAccountType: 0,
                    receiverAccountType: 0,
                },
            },
        },
        {
            userJid: sock.user?.id,
            quoted: msg?.message ? msg : undefined,
        }
    );

    // Also stamp context on the root message if present
    if (msgContent?.message?.interactiveMessage) {
        msgContent.message.interactiveMessage.contextInfo = aiCtx;
    }

    const additionalNodes = [{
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

    await sock.relayMessage(from, msgContent.message, {
        messageId: msgContent.key.id,
        additionalNodes,
    });
    return msgContent;
}

async function sendImageCarousel({
    sock,
    msg,
    from,
    images,
    title = 'MADARA IMAGE STUDIO',
    caption = '',
    footer = 'MADARA X-MD',
    forceLowLevel = false,
    carouselType = 1,
}) {
    const jid = from || msg?.key?.remoteJid;
    if (!sock || !jid) throw new Error('sendImageCarousel: sock and from required');

    const buffers = (Array.isArray(images) ? images : [images])
        .map(normalizeImage)
        .filter(Boolean);

    if (!buffers.length) throw new Error('No image was generated.');

    const baileys = resolveBaileys(sock);
    const prefix = resolvePrefix(sock, msg);
    const prompt = String(caption || '').trim().slice(0, 80);
    const againCmd = prompt ? `${prefix}img ${prompt}` : `${prefix}img`;

    if (buffers.length === 1 && !forceLowLevel) {
        return sock.sendMessage(jid, {
            image: buffers[0],
            caption: [
                `*${title}*`,
                caption ? `\n${caption}` : '',
                `\n_${footer}_`,
            ].filter(Boolean).join(''),
            contextInfo: buildAiContextInfo(jid),
            buttons: [
                { text: '🔄 Generate again', id: againCmd },
            ].filter(Boolean),
        }, { quoted: msg });
    }

    if (!forceLowLevel) {
        try {
            return await sendViaCardsApi({
                sock,
                from: jid,
                buffers,
                title,
                caption,
                footer,
                againCmd,
                quoted: msg,
                botMeta: buildBotMetadata(),
            });
        } catch (err) {
            console.warn('[carousel] cards API failed, falling back:', err.message);
        }
    }

    return sendViaInteractive({
        sock,
        msg,
        from: jid,
        buffers,
        title,
        caption,
        footer,
        againCmd,
        baileys,
    });
}

module.exports = {
    sendImageCarousel,
    normalizeImage,
    buildAiContextInfo,
    buildBotMetadata,
    buildBotCapabilityMetadata,
    buildRichCarouselMetadata,
};