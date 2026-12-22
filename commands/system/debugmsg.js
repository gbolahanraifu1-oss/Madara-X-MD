// language: JavaScript, file: commands/system/debugmsg.js
'use strict';

const fs   = require('fs');
const path = require('path');
const {
    generateWAMessageFromContent,
    proto
} = require('@itsliaaa/baileys');

const D = path.resolve('./cache/debug_msg');
const META_DIR = path.resolve('./cache/metaai');
const M = 125;
const META_MAX = 500;
const attachedSocks = new WeakSet();

// ── Dedupe ──
const savedIds = new Set();
const savedMetaIds = new Set();
const MAX_SAVED_IDS = 2000;

// ── Meta AI identifiers ──
const META_JIDS = new Set([
    '867051314767696@bot',
    '867051314767696@s.whatsapp.net',
    '13135550002@s.whatsapp.net',
    '0@s.whatsapp.net',
    '0@bot',
]);

const META_PATTERNS = [
    /forwardedAiBotMessageInfo/i,
    /"forwardOrigin"\s*:\s*"META_AI"/i,
    /"botResponseID"\s*:/i,
    /"botInfrastructureDiagnostics"/i,
    /"accountType"\s*:\s*"NON_E2EE"/i,
    /"botMetadata"\s*:\s*\{/i,
    /"botJid"\s*:\s*"867051314767696/i,
    /"botJid"\s*:\s*"13135550002/i,
    /@bot$/i,
];

function ensureDir(dir = D) { fs.mkdirSync(dir, { recursive: true }); }

function cleanupDir(dir, max) {
    ensureDir(dir);
    const files = fs.readdirSync(dir).filter(x => x.endsWith('.json')).sort();
    while (files.length > max) {
        try { fs.unlinkSync(path.join(dir, files.shift())); } catch {}
    }
}

function cleanup() { cleanupDir(D, M); }
function cleanupMeta() { cleanupDir(META_DIR, META_MAX); }

function extractBiz(obj) {
    const out = [];
    const walk = (v, p = '') => {
        if (!v || typeof v !== 'object') return;
        for (const [k, x] of Object.entries(v)) {
            const q = p ? `${p}.${k}` : k;
            if (/biz|business|native.?flow|bot|interactive|call|stub|protocol|provenance|attestation/i.test(k)) {
                out.push({ path: q, key: k, value: x });
            }
            if (x && typeof x === 'object') walk(x, q);
        }
    };
    walk(obj);
    return out;
}

function isMetaAI(msg) {
    try {
        const remote = String(msg?.key?.remoteJid || '');
        const participant = String(msg?.key?.participant || '');
        if (META_JIDS.has(remote) || META_JIDS.has(participant)) return true;
        if (/@bot$/i.test(remote) || /@bot$/i.test(participant)) return true;

        const raw = JSON.stringify(msg || {});
        if (META_PATTERNS.some(re => re.test(raw))) return true;
    } catch {}
    return false;
}

function writeRecord(dir, id, data, max) {
    ensureDir(dir);
    const t = Date.now();
    const safeId = String(id || 'unknown').replace(/[^\w.-]/g, '_');
    fs.writeFileSync(path.join(dir, `${t}_${safeId}.json`), JSON.stringify(data, null, 2));
    cleanupDir(dir, max);
}

function saveMetaAI(msg) {
    if (!msg) return;
    try {
        const id = msg.key?.id || msg.messageId || 'unknown';
        if (id !== 'unknown') {
            if (savedMetaIds.has(id)) return;
            savedMetaIds.add(id);
            if (savedMetaIds.size > MAX_SAVED_IDS) {
                savedMetaIds.delete(savedMetaIds.values().next().value);
            }
        }
        const t = Date.now();
        const data = {
            capturedAt: new Date(t).toISOString(),
            messageId: id,
            key: msg.key || null,
            message: msg.message || null,
            pushName: msg.pushName || null,
            messageTimestamp: msg.messageTimestamp || null,
            messageStubType: msg.messageStubType ?? null,
            messageStubParameters: msg.messageStubParameters || null,
            raw: msg,
        };
        writeRecord(META_DIR, id, data, META_MAX);
    } catch (e) {
        console.error('[debugmsg:metaai]', e.message);
    }
}

function save(msg) {
    if (!msg) return;
    try {
        // ── Always mirror Meta AI frames into cache/metaai ──
        if (isMetaAI(msg)) saveMetaAI(msg);

        const id = msg.key?.id || 'unknown';

        // ── Dedupe normal debug_msg ──
        if (id !== 'unknown') {
            if (savedIds.has(id)) return;
            savedIds.add(id);
            if (savedIds.size > MAX_SAVED_IDS) {
                savedIds.delete(savedIds.values().next().value);
            }
        }

        // ── Skip protocolMessage-only echo frames ──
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
        writeRecord(D, id, data, M);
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
        writeRecord(D, id, data, M);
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

function findInDir(dir, key) {
    if (!key) return null;
    const rawId = typeof key === 'string' ? key : (key.id || key.stanzaId);
    if (!rawId) return null;
    const id = normalizeId(rawId);
    try {
        ensureDir(dir);
        const files = fs.readdirSync(dir).filter(x => x.endsWith('.json')).sort().reverse();
        for (const file of files) {
            try {
                const data = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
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

function find(key) { return findInDir(D, key); }
function findMeta(key) { return findInDir(META_DIR, key); }

function attach(sock) {
    if (!sock || !sock.ev) return;
    if (attachedSocks.has(sock)) return;
    attachedSocks.add(sock);

    sock.ev.on('call', (calls) => {
        try {
            const arr = Array.isArray(calls) ? calls : [calls];
            for (const c of arr) saveCall(c);
        } catch (e) {
            console.error('[debugmsg:call]', e.message);
        }
    });

    // Mirror Meta AI upserts even if handler later drops them
    sock.ev.on('messages.upsert', (upsert) => {
        try {
            if (!upsert || !Array.isArray(upsert.messages)) return;
            for (const m of upsert.messages) {
                if (isMetaAI(m)) saveMetaAI(m);
            }
        } catch (e) {
            console.error('[debugmsg:upsert]', e.message);
        }
    });
}

function buildCodeBlockInteractive(title, codeText) {
    return proto.Message.InteractiveMessage.fromObject({
        header: proto.Message.InteractiveMessage.Header.fromObject({
            title: String(title || '卍 Madara Debug').slice(0, 80),
            hasMediaAttachment: false,
        }),
        body: proto.Message.InteractiveMessage.Body.fromObject({ text: ' ' }),
        nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.fromObject({
            buttons: [{
                name: 'code_block',
                buttonParamsJson: JSON.stringify({
                    display_text: 'View code',
                    code: String(codeText || ''),
                }),
            }],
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
    saveMetaAI,
    find,
    findMeta,
    attach,

    async execute(sock, msg, args, ctx) {
        const s = ctx.settings || {};
        const footer = s.FOOTER || '';
        const reply = ctx.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(ctx.from || msg.key.remoteJid, { text: t }, { quoted: msg });

        const chat = ctx.from || msg.key.remoteJid;
        const wantMeta = String(args?.[0] || '').toLowerCase() === 'meta';
        let targetId = wantMeta ? (args?.[1] || null) : (args?.[0] || null);

        const msgContent = msg.message || {};
        const ctxInfo =
            msgContent.extendedTextMessage?.contextInfo ||
            msgContent.imageMessage?.contextInfo ||
            msgContent.videoMessage?.contextInfo ||
            msgContent.documentMessage?.contextInfo ||
            Object.values(msgContent).find(v => v && typeof v === 'object' && v.contextInfo?.stanzaId)?.contextInfo;

        if (!targetId && ctxInfo?.stanzaId) targetId = ctxInfo.stanzaId;

        if (!targetId) {
            return reply(`❌ ᴜsᴀɢᴇ: reply to a message or provide a message ID.${footer}`);
        }

        const data = wantMeta ? findMeta(targetId) : find(targetId);
        if (!data) {
            return reply(`❌ ɴᴏ ᴄᴀᴘᴛᴜʀᴇᴅ ᴅᴀᴛᴀ ғᴏʀ ɪᴅ: ${targetId}${footer}`);
        }

        const summary = {
            messageId: data.messageId,
            type: data.type || 'message',
            fromMe: data.fromMe,
            remoteJid: data.remoteJid || data.key?.remoteJid,
            participant: data.participant || data.key?.participant,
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
            message: data.message || null,
            raw: data.raw || undefined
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