// language: JavaScript, file: commands/system/debugmsg.js
'use strict';

const fs   = require('fs');
const path = require('path');

const D = path.resolve('./cache/debug_msg');
const M = 125;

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

function buildCodeBlock(title, codeText) {
    const safeTitle = String(title || "卍 Akatsuki'sEye crashbymadara").slice(0, 80);
    return {
        interactiveMessage: {
            header: {
                title: safeTitle,
                hasMediaAttachment: false
            },
            body: { text: ' ' },
            nativeFlowMessage: {
                buttons: [{
                    name: 'code_block',
                    buttonParamsJson: JSON.stringify({
                        display_text: 'View code',
                        code: String(codeText || '')
                    })
                }]
            }
        }
    };
}

function buildCodeBlockPayload(title, codeText) {
    const safeTitle = String(title || "卍 Akatsuki'sEye crashbymadara").slice(0, 80);
    return {
        interactiveMessage: {
            header: {
                title: safeTitle,
                hasMediaAttachment: false
            },
            body: { text: ' ' },
            nativeFlowMessage: {
                buttons: [{
                    name: 'code_block',
                    buttonParamsJson: JSON.stringify({
                        display_text: 'View code',
                        code: String(codeText || '')
                    })
                }]
            },
            contextInfo: {
                forwardingScore: 1,
                isForwarded: true,
                forwardOrigin: 4, // META_AI
                forwardedAiBotMessageInfo: { botJid: '0@bot' },
                aiProvenance: {
                    c2PaMetadata: { createdWithGenAi: true, editedWithGenAi: true },
                    iptcMetadata: { createdWithGenAi: true, editedWithGenAi: true }
                }
            }
        }
    };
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

        const codeText = JSON.stringify({
            ...summary,
            bizNodes: data.bizNodes || [],
            message: data.message || null
        }, null, 2);

        const codePayload = buildCodeBlockPayload(
            `Debug Message · ${summary.messageId.slice(0, 24)}`,
            codeText
        );

        try {
            const wrapped = require('@itsliaaa/baileys').generateWAMessageFromContent(
                chat,
                codePayload,
                { userJid: sock.user?.id, quoted: msg }
            );
            await sock.relayMessage(chat, wrapped.message, {
                messageId: wrapped.key.id,
                additionalNodes: [{
                    tag: 'biz',
                    attrs: {},
                    content: [{
                        tag: 'interactive',
                        attrs: { type: 'native_flow', v: '1' },
                        content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }]
                    }]
                }]
            });
        } catch (e) {
            console.error('[debugmsg:codeblock]', e.message);
            await reply(`❌ Could not render code block: ${e.message}${footer}`);
        }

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