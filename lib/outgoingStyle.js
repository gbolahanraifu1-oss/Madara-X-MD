'use strict';

const database = require('../utils/database');
const fontSystem = require('../utils/fontSystem');
const { boxify } = require('../utils/styleBox');
const { menuBox } = require('./menuBox');
const requestContext = require('./requestContext');

let _richText = null;
function getRichText() {
    if (_richText) return _richText;
    try { _richText = require('./richText'); } catch (_) { _richText = null; }
    return _richText;
}

const META_AI_QUOTE = {
    key: {
        id: 'MADARAQUOTE1',
        participant: '13135550002@s.whatsapp.net',
        remoteJid: 'status@broadcast',
        fromMe: false
    },
    message: { conversation: '卍 𝙈𝙖𝙙𝙖𝙧𝙖' }
};

function preservedRegex() {
    return /(\x60{3}[\s\S]*?\x60{3}|\x60[^\x60\n]*?\x60|https?:\/\/\S+|www\.\S+|\S+@\S+\.\S+|\b(?:3EB0|BAE5|BAE6|BAE9|3A|A5F|A57|A7B|E3B)[A-Z0-9]{8,}\b)/gi;
}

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
    return text.split(preservedRegex()).map((part, index) =>
        index % 2 === 1 ? part : fontSystem.convert(part, selected)
    ).join('');
}

function applyBoxStyle(text, boxStyle, autoFrame) {
    const raw = String(text == null ? '' : text);
    const trimmed = raw.trim();
    if (!trimmed) return raw;
    if (trimmed.startsWith('╭') || trimmed.startsWith('╔') || trimmed.startsWith('┌')) return raw;
    if (!autoFrame) return raw;
    if (raw.includes('```')) return raw;
    if (boxStyle === 'styleBox') {
        try { return boxify(raw); }
        catch (e) { console.error('[outgoingStyle] boxify failed:', e.message); return raw; }
    }
    try { return menuBox('💬', 'MADARA X-MD', raw.split(/\r?\n/)); }
    catch (e) { console.error('[outgoingStyle] menuBox failed:', e.message); return raw; }
}

function formatText(phone, text) {
    if (typeof text !== 'string' || !text.trim()) return text;
    if (phone) { try { requestContext.setPhone(phone); } catch (_) {} }
    const fontNumber = safeGetFont(phone);
    const boxStyle = safeGetBoxStyle(phone);
    const autoFrame = safeGetAutoFrame(phone);
    return applyBoxStyle(formatTextForFont(text, fontNumber), boxStyle, autoFrame);
}

function formatOutgoingContent(phone, content) {
    if (phone) { try { requestContext.setPhone(phone); } catch (_) {} }
    if (typeof content === 'string') return { text: formatText(phone, content) };
    if (!content || typeof content !== 'object') return content;
    let formatted = content;
    for (const field of ['text', 'caption']) {
        if (typeof content[field] !== 'string') continue;
        if (formatted === content) formatted = { ...content };
        formatted[field] = formatText(phone, content[field]);
    }
    return formatted;
}

function validQuoted(quoted, jid) {
    if (!quoted || !quoted.key || !quoted.key.id) return undefined;
    if (quoted.key.remoteJid && quoted.key.remoteJid !== jid) return undefined;
    if (quoted === META_AI_QUOTE) return undefined;
    return quoted;
}

function wrapOutgoingSocket(sock, phone) {
    return new Proxy(sock, {
        get(target, property, receiver) {
            if (property === 'sendMessage') {
                return async (jid, content, options = {}) => {
                    const formatted = formatOutgoingContent(phone, content);
                    const opts = { ...options };
                    const wantRich = opts.rich === true || opts.richText === true || (formatted && formatted.rich === true);
                    if (formatted && typeof formatted === 'object') {
                        delete formatted.rich;
                        delete formatted.richText;
                    }
                    delete opts.rich;
                    delete opts.richText;
                    const quoted = validQuoted(opts.quoted, jid);
                    if (quoted) opts.quoted = quoted; else delete opts.quoted;
                    if (!opts.quoted && opts.useMetaQuote === true) opts.quoted = META_AI_QUOTE;
                    const isPlainText = formatted && typeof formatted === 'object'
                        && typeof formatted.text === 'string'
                        && !formatted.image && !formatted.video && !formatted.audio
                        && !formatted.document && !formatted.sticker && !formatted.poll
                        && !formatted.interactiveMessage && !formatted.richResponseMessage;
                    if (wantRich && isPlainText) {
                        const richText = getRichText();
                        if (richText && typeof richText.sendRichText === 'function') {
                            try {
                                const raw = target._raw || target;
                                const wrapped = await richText.sendRichText(raw, jid, formatted.text, { quoted: opts.quoted, wrapped: opts.wrapped });
                                if (wrapped) return wrapped;
                            } catch (e) {
                                console.error('[outgoingStyle:rich]', e.message);
                            }
                        }
                    }
                    return target.sendMessage(jid, formatted, opts);
                };
            }
            const val = Reflect.get(target, property, receiver);
            return typeof val === 'function' ? val.bind(target) : val;
        }
    });
}

module.exports = {
    formatTextForFont,
    applyBoxStyle,
    formatText,
    formatOutgoingContent,
    wrapOutgoingSocket,
    META_AI_QUOTE,
};