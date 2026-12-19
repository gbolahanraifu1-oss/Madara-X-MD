// language: JavaScript, file: lib/outgoingStyle.js
'use strict';

const database = require('../utils/database');
const fontSystem = require('../utils/fontSystem');
const { boxify } = require('../utils/styleBox');
const { menuBox } = require('./menuBox');
const requestContext = require('./requestContext');

const PRESERVED = /(\x60{3}[\s\S]*?\x60{3}|\x60[^\x60\n]*?\x60|https?:\/\/\S+|www\.\S+|\S+@\S+\.\S+)/g;

function phoneKey(phone) {
    if (phone == null || phone === '') return '';
    return String(phone).replace(/[^0-9]/g, '') || String(phone).trim();
}

function safeGetFont(phone) {
    try {
        if (phone && typeof database.getFont === 'function') {
            const n = Number(database.getFont(phone));
            return Number.isFinite(n) ? n : 15;
        }
    } catch (_) {}
    return 15;
}

function safeGetBoxStyle(phone) {
    try {
        if (phone && typeof database.getBoxStyle === 'function') {
            const s = database.getBoxStyle(phone);
            if (s === 'styleBox' || s === 'menuBox') return s;
        }
    } catch (_) {}
    return 'menuBox';
}

function safeGetAutoFrame(phone) {
    try {
        if (!phone) return false;
        if (typeof database.getAutoFrame === 'function') {
            return database.getAutoFrame(phone) === true;
        }
        const users = database.data && database.data.users;
        if (!users) return false;
        const key = phoneKey(phone);
        if (key && users[key]?.autoFrame === true) return true;
        const legacy = String(phone).trim();
        if (legacy && users[legacy]?.autoFrame === true) return true;
    } catch (_) {}
    return false;
}

function formatTextForFont(text, fontNumber = 15) {
    if (typeof text !== 'string' || !text) return text;
    const selected = fontSystem.isValidFont(Number(fontNumber)) ? Number(fontNumber) : 15;
    return text.split(PRESERVED).map((part, index) =>
        index % 2 === 1 ? part : fontSystem.convert(part, selected)
    ).join('');
}

function applyBoxStyle(text, boxStyle, autoFrame) {
    const raw = String(text == null ? '' : text);
    const trimmed = raw.trim();
    if (!trimmed) return raw;
    if (trimmed.startsWith('╭') || trimmed.startsWith('╔') || trimmed.startsWith('┌')) return raw;
    if (!autoFrame) return raw;

    if (boxStyle === 'styleBox') {
        try { return boxify(raw); }
        catch (e) { console.error('[outgoingStyle] boxify failed:', e.message); return raw; }
    }

    try { return menuBox('💬', 'MADARA X-MD', raw.split(/\r?\n/)); }
    catch (e) { console.error('[outgoingStyle] menuBox failed:', e.message); return raw; }
}

function formatText(phone, text) {
    if (typeof text !== 'string' || !text.trim()) return text;
    if (phone) {
        try { requestContext.setPhone(phone); } catch (_) {}
    }
    const fontNumber = safeGetFont(phone);
    const boxStyle = safeGetBoxStyle(phone);
    const autoFrame = safeGetAutoFrame(phone);
    return applyBoxStyle(formatTextForFont(text, fontNumber), boxStyle, autoFrame);
}

// ── AI Meta + provenance stamp (for media/interactive payloads) ──
function stampAiMeta(content) {
    if (!content || typeof content !== 'object') return content;

    const formatted = { ...content };
    const ctx = { ...(formatted.contextInfo || {}) };

    ctx.forwardingScore = ctx.forwardingScore || 1;
    ctx.isForwarded = ctx.isForwarded ?? true;
    ctx.forwardOrigin = 4; // META_AI
    ctx.forwardedAiBotMessageInfo = ctx.forwardedAiBotMessageInfo || { botJid: '0@bot' };

    ctx.aiProvenance = {
        c2PaMetadata: { createdWithGenAi: true, editedWithGenAi: true },
        iptcMetadata: { createdWithGenAi: true, editedWithGenAi: true },
        ...(ctx.aiProvenance || {})
    };

    formatted.contextInfo = ctx;

    if (formatted.imageMessage && typeof formatted.imageMessage === 'object') {
        formatted.imageMessage = {
            ...formatted.imageMessage,
            imageSourceType: formatted.imageMessage.imageSourceType || 2 // AI_MODIFIED
        };
    }

    return formatted;
}

// ── Wrap plain text into botForwardedMessage + richResponseMessage ──
function buildAiTextPayload(text) {
    return {
        botForwardedMessage: {
            message: {
                richResponseMessage: {
                    messageType: 1, // STANDARD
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
                },
                messageContextInfo: {
                    botMetadata: {
                        personaId: 'madara-x-md',
                        botResponseId: `resp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
                        messageDisclaimerText: 'AI-generated response. Verify important info.',
                        botMessageOriginMetadata: { botMessageOrigin: 1 },
                        capabilityMetadata: {
                            capabilities: [7, 34, 47] // CODE, UNIFIED_RESPONSE, AI_RESPONSE_MODEL_BRANDING
                        }
                    }
                }
            }
        }
    };
}

function formatOutgoingContent(phone, content) {
    if (phone) {
        try { requestContext.setPhone(phone); } catch (_) {}
    }

    if (typeof content === 'string') {
        return stampAiMeta({ text: formatText(phone, content) });
    }
    if (!content || typeof content !== 'object') return content;

    let formatted = content;
    for (const field of ['text', 'caption']) {
        if (typeof content[field] !== 'string') continue;
        if (formatted === content) formatted = { ...content };
        formatted[field] = formatText(phone, content[field]);
    }

    // Mark that this payload should be wrapped as AI text when sent via wrapper
    if (typeof formatted.text === 'string' && !formatted.image && !formatted.audio && !formatted.document && !formatted.video) {
        formatted._aiTextWrap = true;
    }

    formatted = stampAiMeta(formatted);
    return formatted;
}

function wrapOutgoingSocket(sock, phone) {
    return new Proxy(sock, {
        get(target, property, receiver) {
            if (property === 'sendMessage') {
                return async (jid, content, ...rest) => {
                    const formatted = formatOutgoingContent(phone, content);
                    if (formatted && formatted._aiTextWrap) {
                        delete formatted._aiTextWrap;
                        // Try rich bot wrapper first; fallback to normal send
                        try {
                            const baileys = target._baileys || require('@itsliaaa/baileys');
                            const wrap = buildAiTextPayload(formatted.text);
                            const msgContent = baileys.generateWAMessageFromContent(
                                jid,
                                wrap,
                                { userJid: target.user?.id }
                            );
                            await target.relayMessage(jid, msgContent.message, {
                                messageId: msgContent.key.id
                            });
                            return msgContent;
                        } catch (e) {
                            console.warn('[outgoingStyle] AI text wrap failed, fallback:', e.message);
                        }
                    }
                    return target.sendMessage(jid, formatted, ...rest);
                };
            }
            return Reflect.get(target, property, receiver);
        },
    });
}

module.exports = {
    formatTextForFont,
    applyBoxStyle,
    formatText,
    formatOutgoingContent,
    wrapOutgoingSocket,
    stampAiMeta,
    buildAiTextPayload,
};