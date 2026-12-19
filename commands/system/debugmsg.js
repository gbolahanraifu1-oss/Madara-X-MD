// language: JavaScript, file: commands/system/debugmsg.js
'use strict';

const fs   = require('fs');
const path = require('path');

const D = path.resolve('./cache/debug_msg');
const M = 125;

function ensureDir() {
    fs.mkdirSync(D, { recursive: true });
}

function cleanup() {
    ensureDir();
    const files = fs.readdirSync(D).filter(x => x.endsWith('.json')).sort();
    while (files.length > M) {
        try { fs.unlinkSync(path.join(D, files.shift())); } catch {}
    }
}

function extractBiz(obj) {
    const out = [];
    const walk = (v, p = '') => {
        if (!v || typeof v !== 'object') return;
        for (const [k, x] of Object.entries(v)) {
            const q = p ? `${p}.${k}` : k;
            if (/biz|business|native.?flow|bot|interactive/i.test(k)) {
                out.push({ path: q, key: k, value: x });
            }
            if (x && typeof x === 'object') walk(x, q);
        }
    };
    walk(obj);
    return out;
}

function save(msg) {
    if (!msg) return;
    try {
        ensureDir();
        const id = msg.key?.id || 'unknown';
        const t  = Date.now();
        const data = {
            ...msg,
            capturedAt: new Date(t).toISOString(),
            messageId: id,
            fromMe: !!msg.key?.fromMe,
            key: msg.key || null,
            message: msg.message || null,
            messageStubType: msg.messageStubType ?? null,
            messageStubParameters: msg.messageStubParameters || null,
            pushName: msg.pushName || null,
            participant: msg.key?.participant || null,
            remoteJid: msg.key?.remoteJid || null,
            remoteJidAlt: msg.key?.remoteJidAlt || null,
            participantAlt: msg.key?.participantAlt || null,
            bizNodes: extractBiz(msg)
        };
        const safeId = id.replace(/[^\w.-]/g, '_');
        fs.writeFileSync(path.join(D, `${t}_${safeId}.json`), JSON.stringify(data, null, 2));
        cleanup();
    } catch {}
}

function find(key) {
    if (!key) return null;
    const id = typeof key === 'string' ? key : (key.id || key.stanzaId);
    if (!id) return null;
    try {
        ensureDir();
        const files = fs.readdirSync(D).filter(x => x.endsWith('.json')).sort().reverse();
        for (const file of files) {
            try {
                const data = JSON.parse(fs.readFileSync(path.join(D, file), 'utf8'));
                const k = data.key || {};
                if (data.messageId === id || k.id === id || k.stanzaId === id) return data;
            } catch {}
        }
    } catch {}
    return null;
}

module.exports = {
    name     : 'debugmsg',
    aliases  : ['debugm', 'dumpmsg', 'msgjson', 'findmsg'],
    category : 'system',
    desc     : '🔍 Dump or inspect captured message JSON + biz/bot nodes',
    usage    : '.debugmsg (reply to message or pass message ID)',
    ownerOnly: false,

    save,
    find,

    async execute(sock, msg, args, ctx) {
        const s = ctx.settings || {};
        const footer = s.FOOTER || '';
        const reply = ctx.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(ctx.from || msg.key.remoteJid, { text: t }, { quoted: msg });

        const chat = ctx.from || msg.key.remoteJid;
        let targetId = args?.[0] || null;

        // If replying to a message, grab its stanzaId
        const msgContent = msg.message || {};
        const ctxInfo =
            msgContent.extendedTextMessage?.contextInfo ||
            msgContent.imageMessage?.contextInfo ||
            msgContent.videoMessage?.contextInfo ||
            msgContent.documentMessage?.contextInfo ||
            Object.values(msgContent).find(v => v && typeof v === 'object' && v.contextInfo?.stanzaId)?.contextInfo;

        if (!targetId && ctxInfo?.stanzaId) {
            targetId = ctxInfo.stanzaId;
        }

        if (!targetId) {
            return reply(`❌ ᴜsᴀɢᴇ: reply to a message or provide a message ID.${footer}`);
        }

        const data = find(targetId);
        if (!data) {
            return reply(`❌ ɴᴏ ᴄᴀᴘᴛᴜʀᴇᴅ ᴅᴀᴛᴀ ғᴏʀ ɪᴅ: ${targetId}${footer}`);
        }

        const summary = {
            messageId: data.messageId,
            fromMe: data.fromMe,
            remoteJid: data.remoteJid,
            participant: data.participant,
            pushName: data.pushName,
            stubType: data.messageStubType,
            stubParams: data.messageStubParameters,
            capturedAt: data.capturedAt,
            messageKeys: Object.keys(data.message || {}),
            bizNodesCount: (data.bizNodes || []).length
        };

        const text =
            `🔍 *DEBUG MESSAGE*\n` +
            `├ ɪᴅ: ${summary.messageId}\n` +
            `├ ʀᴇᴍᴏᴛᴇ: ${summary.remoteJid}\n` +
            `├ ᴘᴀʀᴛɪᴄɪᴘᴀɴᴛ: ${summary.participant || 'none'}\n` +
            `├ ғʀᴏᴍᴍᴇ: ${summary.fromMe}\n` +
            `├ sᴛᴜʙ: ${summary.stubType ?? 'none'}\n` +
            `├ ᴍsɢ ᴋᴇʏs: ${summary.messageKeys.join(', ') || 'none'}\n` +
            `└ ʙɪᴢ/ʙᴏᴛ ɴᴏᴅᴇs: ${summary.bizNodesCount}${footer}`;

        await reply(text);

        // If user passed "full" or biz nodes exist, send the JSON file
        if (args?.[1] === 'full' || summary.bizNodesCount > 0) {
            try {
                const tmp = path.join(D, `dump_${summary.messageId.replace(/[^\w.-]/g, '_')}.json`);
                fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
                await sock.sendMessage(chat, {
                    document: fs.readFileSync(tmp),
                    mimetype: 'application/json',
                    fileName: `debug_${summary.messageId}.json`,
                    caption: `📄 Full captured message JSON${footer}`
                }, { quoted: msg });
                try { fs.unlinkSync(tmp); } catch {}
            } catch (e) {
                reply(`❌ Could not send JSON file: ${e.message}${footer}`);
            }
        }
    }
};