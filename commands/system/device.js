// language: JavaScript, file: commands/system/device.js
'use strict';

const deviceCache = new Map();

// Proper WA message ID prefix signatures
const ID_SIGNATURES = [
    { prefix: '3EB0', name: '💻 WhatsApp Web / Desktop' },
    { prefix: 'BAE5', name: '🤖 Android Phone' },
    { prefix: 'BAE6', name: '🤖 Android Phone' },
    { prefix: 'BAE9', name: '🍎 iPhone / iOS' },
    { prefix: '3A',   name: '🤖 Android Phone' },
    { prefix: '3F',   name: '🏢 Business API / Cloud API' },
    { prefix: '5E',   name: '📱 iPad / iOS Tablet' },
    { prefix: '1A',   name: '📞 KaiOS / Feature Phone' },
    { prefix: 'E3',   name: '🤖 Android Business' },
];

function getDeviceName(id) {
    if (!id) return null;
    const up = String(id).toUpperCase();
    for (const { prefix, name } of ID_SIGNATURES) {
        if (up.startsWith(prefix)) return name;
    }
    return null;
}

function getContextInfo(message) {
    const queue = [message?.message];
    const seen = new Set();
    while (queue.length) {
        const node = queue.shift();
        if (!node || typeof node !== 'object' || seen.has(node)) continue;
        seen.add(node);
        if (node.contextInfo) return node.contextInfo;
        for (const value of Object.values(node)) {
            if (value && typeof value === 'object') queue.push(value);
        }
    }
    return {};
}

function findDeviceListMetadata(msg) {
    const candidates = [
        msg?.message?.messageContextInfo?.deviceListMetadata,
        msg?.msg?.messageContextInfo?.deviceListMetadata,
        msg?.message?.deviceSentMessage?.message?.messageContextInfo?.deviceListMetadata,
    ].filter(Boolean);
    return candidates[0] || null;
}

function getPlatformFromMsg(msg) {
    try {
        return msg.message?.deviceSentMessage?.device
            || msg.message?.messageContextInfo?.device
            || msg.msg?.messageContextInfo?.device
            || msg.userAgent?.platform
            || null;
    } catch { return null; }
}

function cleanMessageId(value) {
    return String(value || '').replace(/\s+/g, '').trim();
}

function normalizeJid(jid) {
    if (!jid) return 'unknown';
    const raw = String(jid);
    const slot = raw.match(/:(\d+)@/)?.[1] || '0';
    const num = raw.split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
    return { num: num || 'unknown', slot };
}

module.exports = {
    name: 'device',
    aliases: ['deviceinfo', 'msgdevice', 'dv'],
    category: 'system',
    desc: 'Detect the likely WhatsApp device from a message',
    usage: '.device (or reply to a message)',
    waitReact: false,

    async execute(sock, msg, args, ctx) {
        const contextInfo = getContextInfo(msg);
        const quotedId = cleanMessageId(contextInfo.stanzaId);
        const suppliedId = cleanMessageId(args.join(''));
        const messageId = suppliedId || quotedId || cleanMessageId(msg.key?.id);

        const targetJid = contextInfo.participant
            || contextInfo.remoteJid
            || msg.key?.participant
            || msg.key?.remoteJid
            || ctx.sender;

        const { num: targetNumber, slot: deviceSlot } = normalizeJid(targetJid);
        const cacheKey = `${targetNumber}@s.whatsapp.net`;

        const dlmd = findDeviceListMetadata(msg);

        let device = '❓ Unknown Device';
        let source = 'fallback';

        // 1. Message ID signature (most reliable)
        if (messageId) {
            const hit = getDeviceName(messageId);
            if (hit) {
                device = hit;
                source = 'message ID signature';
            }
        }

        // 2. Message platform field
        if (device.includes('Unknown')) {
            const platform = getPlatformFromMsg(msg);
            if (platform) {
                const p = String(platform).toLowerCase();
                if (p.includes('android'))      { device = '🤖 Android Phone'; source = 'message platform'; }
                else if (p.includes('ios'))     { device = '🍎 iPhone / iOS'; source = 'message platform'; }
                else if (p.includes('web'))     { device = '💻 WhatsApp Web'; source = 'message platform'; }
                else if (p.includes('business')){ device = '🏢 Business API'; source = 'message platform'; }
            }
        }

        // 3. DeviceListMetadata account type
        if (device.includes('Unknown') && dlmd) {
            const st = dlmd.senderAccountType;
            const rt = dlmd.receiverAccountType;
            const typeStr = String(st ?? rt ?? '');
            if (typeStr.includes('E2EE') || typeStr.includes('1')) {
                device = '📱 E2EE Client';
                source = 'deviceListMetadata';
            }
        }

        // 4. Cache fallback
        if (device.includes('Unknown') && deviceCache.has(cacheKey)) {
            device = deviceCache.get(cacheKey);
            source = 'device cache';
        }

        // 5. Store cache
        if (!device.includes('Unknown') && cacheKey) {
            deviceCache.set(cacheKey, device);
        }

        const lines = [
            `${device} *WhatsApp Device Info*`,
            ``,
            `👤 *User:* ${targetNumber}`,
            `🆔 *Message ID:* ${messageId || 'Unavailable'}`,
            `🔎 *ID Signature:* ${messageId ? messageId.slice(0, 4).toUpperCase() : 'N/A'}`,
            `💻 *Device:* *${device}*`,
            `📟 *Slot:* ${deviceSlot}`,
            `📌 *Source:* ${source}`,
        ];

        if (dlmd) {
            lines.push(
                ``,
                `📡 *DeviceListMetadata*`,
                `├ senderKeyHash: ${dlmd.senderKeyHash ? 'present' : 'none'}`,
                `├ senderTimestamp: ${dlmd.senderTimestamp || '?'}`,
                `├ senderKeyIndexes: ${Array.isArray(dlmd.senderKeyIndexes) ? dlmd.senderKeyIndexes.length : 0}`,
                `├ senderAccountType: ${dlmd.senderAccountType ?? '?'}`,
                `└ receiverAccountType: ${dlmd.receiverAccountType ?? '?'}`
            );
        }

        lines.push(``, `_Detection based on WA 2026 ID signatures + context metadata_`);
        await ctx.reply(lines.join('\n') + ctx.FOOTER);
    },
};

module.exports.getDeviceName = getDeviceName;
module.exports.deviceCache = deviceCache;