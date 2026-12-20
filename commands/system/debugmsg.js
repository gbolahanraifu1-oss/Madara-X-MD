// language: JavaScript, file: commands/system/debugmsg.js
'use strict';

const fs   = require('fs');
const path = require('path');
const {
    generateWAMessageFromContent,
    proto
} = require('@itsliaaa/baileys');

const D = path.resolve('./cache/debug_msg');
const M = 125;
const attachedSocks = new WeakSet();

// ── Dedupe memory so double-saves don't flood the 125-slot cache ──
const savedIds = new Set();
const MAX_SAVED_IDS = 2000;

function ensureDir() { fs.mkdirSync(D, { recursive: true }); }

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
            if (/biz|business|native.?flow|bot|interactive|call|stub|protocol/i.test(k)) {
                out.push({ path: q, key: k, value: x });
            }
            if (x && typeof x === 'object') walk(x, q);
        }
    };
    walk(obj);
    return out;
}

function writeRecord(id, data) {
    ensureDir();
    const t = Date.now();
    const safeId = String(id || 'unknown').replace(/[^\w.-]/g, '_');
    fs.writeFileSync(path.join(D, `${t}_${safeId}.json`), JSON.stringify(data, null, 2));
    cleanup();
}

function save(msg) {
    if (!msg) return;
    try {
        const id = msg.key?.id || 'unknown';

        // ── Dedupe: same message ID saved once only ──
        if (id !== 'unknown') {
            if (savedIds.has(id)) return;
            savedIds.add(id);
            if (savedIds.size > MAX_SAVED_IDS) {
                savedIds.delete(savedIds.values().next().value);
            }
        }

        // ── Skip protocolMessage-only echo frames so they don't eat the cache ──
        const keys = Object.keys(msg.message || {});
        if (keys.length === 1 && keys[0] === 'protocolMessage') return;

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
        writeRecord(id, data);
    } catch {}
}

function saveCall(call) {
    if (!call) return;
    try {
        const id = call.id || `call_${Date.now()}`;
        if (savedIds.has(id)) return;
        savedIds.add(id);
        if (savedIds.size > MAX_SAVED_IDS) {
            savedIds.delete(savedIds.values().next().value);
        }

        const data = {
            capturedAt: new Date().toISOString(),
            messageId: id,
            type: 'call_event',
            key: call.from ? { remoteJid: call.from, id } : null,
            message: { call },
            call,
            bizNodes: extractBiz({ call })
        };
        writeRecord(id, data);
    } catch {}
}

function normalizeId(input) {
    if (!input) return '';
    const s = String(input);
    const extras = {
        '⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9',
        'ᴬ':'A','ᴮ':'B','ᴰ':'D','ᴱ':'E','ᴳ':'G','ᴴ':'H','ᴵ':'I','ᴶ':'J','ᴷ':'K','ᴸ':'L','ᴹ':'M','ᴺ':'N','ᴼ':'O','ᴾ':'P','ᴿ':'R','ᵀ':'T','ᵁ':'U','ᵛ':'V','ᵂ':'W','ᵡ':'X','ᵞ':'Y','ᶻ':'Z',
        'ᵃ':'a','ᵇ':'b','ᶜ':'c','ᵈ':'d','ᵉ':'e','ᶠ':'f','ᵍ':'g','ʰ':'h','ⁱ':'i','ʲ':'j','ᵏ':'k','ˡ':'l','ᵐ':'m','ⁿ':'n','ᵒ':'o','ᵖ':'p','ʳ':'r','ˢ':'s','ᵗ':'t','ᵘ':'u','ᵛ':'v','ʷ':'w','ˣ':'x','ʸ':'y','ᶻ':'z',
    };
    return s.split('').map(ch => extras[ch] || ch).join('').replace(/[^A-Za-z0-9_\-]/g, '').toUpperCase();
}

function find(key) {
    if (!key) return null;
    const rawId = typeof key === 'string' ? key : (key.id || key.stanzaId);
    if (!rawId) return null;
    const id = normalizeId(rawId);
    try {
        ensureDir();
        const files = fs.readdirSync(D).filter(x => x.endsWith('.json')).sort().reverse();
        for (const file of files) {
            try {
                const data = JSON.parse(fs.readFileSync(path.join(D, file), 'utf8'));
                const k = data.key || {};
                const candidates = [data.messageId, k.id, k.stanzaId].filter(Boolean);
                if (candidates.some(c => normalizeId(c) === id || normalizeId(c).includes(id) || id.includes(normalizeId(c)))) {
                    return data;
                }
            } catch {}
        }
    } catch {}
    return null;
}

function attach(sock) {
    if (!sock || !sock.ev) return;
    if (attachedSocks.has(sock)) return;
    attachedSocks.add(sock);

    // Capture ONLY Baileys call events (call offers / call-logs / bcall / malformed call stanzas)
    // Upsert capture is handled by handler.js debugMsgSave(msg)
    sock.ev.on('call', (calls) => {
        try {
            const arr = Array.isArray(calls) ? calls : [calls];
            for (const c of arr) saveCall(c);
        } catch (e) {
            console.error('[debugmsg:call]', e.message);
        }
    });
}

function buildCodeBlockInteractive(title, codeText) {
    return proto.Message.InteractiveMessage.fromObject({
        header: proto.Message.InteractiveMessage.Header.fromObject({
            title: String(title || "卍 Madara Debug").slice(0, 80),
            hasMediaAttachment: false,
        }),
        body: proto.Message.InteractiveMessage.Body.fromObject({
            text: ' ',
        }),
        nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.fromObject({
            buttons: [
                {
                    name: 'code_block',
                    buttonParamsJson: JSON.stringify({
                        display_text: 'View code',
                        code: String(codeText || ''),
                    }),
                },
            ],
            messageVersion: 3,
        }),
    });
}

function codeBlockNodes() {
    return [{
        tag: 'biz',
        attrs: {},
        content: [{
            tag: 'interactive',
            attrs: { type: 'native_flow', v: '1' },
            content: [{
                tag: 'native_flow',
                attrs: { v: '9', name: 'mixed' },
            }],
        }],
    }];
}

module.exports = {
    name     : 'debugmsg',
    aliases  : ['debugm', 'dumpmsg', 'msgjson', 'findmsg'],
    category : 'system',
    desc     : '🔍 Dump or inspect captured message JSON + biz/bot/call nodes',
    usage    : '.debugmsg (reply to message or pass message ID)',
    ownerOnly: true,

    save,
    saveCall,
    find,
    attach,

    async execute(sock, msg, args, ctx) {
        const s = ctx.settings || {};
        const footer = s.FOOTER || '';
        const reply = ctx.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(ctx.from || msg.key.remoteJid, { text: t }, { quoted: msg });

        const chat = ctx.from || msg.key.remoteJid;
        let targetId = args?.[0] || null;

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
            type: data.type || 'message',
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

        const codeText = JSON.stringify({
            ...summary,
            bizNodes: data.bizNodes || [],
            message: data.message || null
        }, null, 2);

        try {
            const interactiveMessage = buildCodeBlockInteractive(
                `Debug · ${String(summary.messageId).slice(0, 24)}`,
                codeText
            );

            const wrapped = generateWAMessageFromContent(
                chat,
                { interactiveMessage },
                { userJid: sock.user?.id, quoted: msg }
            );

            await sock.relayMessage(chat, wrapped.message, {
                messageId: wrapped.key.id,
                additionalNodes: codeBlockNodes(),
            });
        } catch (e) {
            console.error('[debugmsg:codeblock]', e.message);
            await reply(`❌ Could not render code block: ${e.message}${footer}`);
        }

        try {
            const tmp = path.join(D, `dump_${String(summary.messageId).replace(/[^\w.-]/g, '_')}.json`);
            fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
            await sock.sendMessage(chat, {
                document: fs.readFileSync(tmp),
                mimetype: 'application/json',
                fileName: `debug_${summary.messageId}.json`,
                caption: `📄 Full captured message JSON${footer}`
            }, { quoted: msg });
            try { fs.unlinkSync(tmp); } catch {}
        } catch (e) {
            console.error('[debugmsg:file]', e.message);
            await reply(`❌ Could not send JSON file: ${e.message}${footer}`);
        }
    }
};