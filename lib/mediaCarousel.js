// language: JavaScript, file: lib/carouselSend.js
'use strict';

const {
    generateWAMessageFromContent,
    generateWAMessageContent,
    proto
} = require('@itsliaaa/baileys');

let META_AI_QUOTE;
try { META_AI_QUOTE = require('./outgoingStyle').META_AI_QUOTE; } catch (_) {
    META_AI_QUOTE = {
        key: { participant: '13135550002@s.whatsapp.net', remoteJid: 'status@broadcast', fromMe: false },
        message: { conversation: '卍 𝙈𝙖𝙙𝙖𝙧𝙖' }
    };
}

function rawSock(sock) {
    try {
        if (sock && sock._raw) return sock._raw;
    } catch {}
    return sock;
}

function ctaUrl(text, url) {
    return {
        name: 'cta_url',
        buttonParamsJson: JSON.stringify({
            display_text: text,
            url,
            merchant_url: url
        })
    };
}

function nativeFlowBizNode(name = 'carousel_card_metadata') {
    return [{
        tag: 'biz',
        attrs: {},
        content: [{
            tag: 'interactive',
            attrs: { type: 'native_flow', v: '1' },
            content: [{
                tag: 'native_flow',
                attrs: { v: '9', name }
            }]
        }]
    }];
}

async function uploadImage(raw, buffer) {
    const content = await generateWAMessageContent(
        { image: buffer },
        { upload: raw.waUploadToServer }
    );
    if (!content?.imageMessage) throw new Error('upload returned no imageMessage');
    return content.imageMessage;
}

function buildCard({ imageMessage, title, body, footer, buttons }) {
    return proto.Message.InteractiveMessage.fromObject({
        header: proto.Message.InteractiveMessage.Header.fromObject({
            title: String(title || '').slice(0, 80),
            hasMediaAttachment: true,
            imageMessage
        }),
        body: proto.Message.InteractiveMessage.Body.fromObject({
            text: String(body || '').slice(0, 300)
        }),
        footer: proto.Message.InteractiveMessage.Footer.fromObject({
            text: String(footer || 'MADARA X-MD').slice(0, 60)
        }),
        nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.fromObject({
            buttons: buttons || [],
            messageVersion: 1
        })
    });
}

async function sendImageCarousel(sock, jid, items, opts = {}) {
    const raw = rawSock(sock);
    const quoted = opts.quoted || META_AI_QUOTE;

    if (!Array.isArray(items) || !items.length) throw new Error('no items');

    const cards = [];
    for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (!it?.buffer?.length) continue;
        const imageMessage = await uploadImage(raw, it.buffer);
        cards.push(buildCard({
            imageMessage,
            title: it.title || `${i + 1}/${items.length}`,
            body: it.caption || it.title || '',
            footer: it.footer || opts.footer || 'MADARA X-MD',
            buttons: it.url ? [ctaUrl(it.buttonText || 'Open', it.url)] : []
        }));
    }

    if (!cards.length) throw new Error('no valid cards uploaded');

    const interactiveMessage = proto.Message.InteractiveMessage.fromObject({
        body: { text: opts.title || 'MADARA X-MD' },
        footer: { text: opts.footer || 'MADARA X-MD' },
        header: {
            title: String(opts.headerTitle || '✦ CAROUSEL ✦').slice(0, 80),
            hasMediaAttachment: false
        },
        carouselMessage: proto.Message.InteractiveMessage.CarouselMessage.fromObject({
            cards,
            messageVersion: 1,
            carouselCardType: 1 // HSCROLL_CARDS
        })
    });

    const wrapped = generateWAMessageFromContent(jid, {
        viewOnceMessage: {
            message: {
                messageContextInfo: {
                    deviceListMetadataVersion: 2,
                    deviceListMetadata: {
                        senderKeyHash: Buffer.alloc(32, 1),
                        senderTimestamp: Date.now(),
                        senderKeyIndexes: [0],
                        senderAccountType: 0,
                        receiverAccountType: 0
                    }
                },
                interactiveMessage
            }
        }
    }, {
        userJid: raw.user?.id,
        quoted: quoted?.key ? quoted : undefined
    });

    await raw.relayMessage(jid, wrapped.message, {
        messageId: wrapped.key.id,
        additionalNodes: nativeFlowBizNode()
    });

    return wrapped;
}

async function sendFallbackImages(sock, jid, items, opts = {}) {
    const raw = rawSock(sock);
    const quoted = opts.quoted || META_AI_QUOTE;
    for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (!it?.buffer?.length) continue;
        await raw.sendMessage(jid, {
            image: it.buffer,
            caption: it.caption || it.title || ''
        }, i === 0 ? { quoted } : undefined);
    }
}

module.exports = {
    sendImageCarousel,
    sendFallbackImages,
    rawSock,
    META_AI_QUOTE
};