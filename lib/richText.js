'use strict';

const crypto = require('crypto');
const { generateWAMessageFromContent } = require('@itsliaaa/baileys');

const META_BOT_JID = '867051314767696@bot';

function rawSock(sock) {
    try { if (sock && sock._raw) return sock._raw; } catch {}
    return sock;
}

function b64(obj) {
    return Buffer.from(JSON.stringify(obj)).toString('base64');
}

function makePayload(sections, fallbackText, isThinking) {
    const data = {
        response_id: crypto.randomUUID(),
        sections: sections
    };
    return {
        messageContextInfo: {
            botMetadata: {
                botResponseID: crypto.randomUUID(),
                botInfrastructureDiagnostics: {
                    botBackend: 'CLIPPY',
                    ...(isThinking ? { isThinking: true } : {})
                }
            },
            accountEncryptionAttestation: { accountType: 'NON_E2EE' }
        },
        richResponseMessage: {
            messageType: 'AI_RICH_RESPONSE_TYPE_STANDARD',
            submessages: [
                { messageType: 'AI_RICH_RESPONSE_TEXT', messageText: String(fallbackText || '').slice(0, 4000) }
            ],
            unifiedResponse: { data: b64(data) }
        }
    };
}

function textSection(text) {
    return {
        view_model: {
            __typename: 'GenAISingleLayoutViewModel',
            primitive: {
                __typename: 'GenAIMarkdownTextUXPrimitive',
                text: String(text || '')
            }
        }
    };
}

function codeSection(code, language) {
    const clean = String(code || '').trim();
    return {
        view_model: {
            __typename: 'GenAISingleLayoutViewModel',
            primitive: {
                __typename: 'GenAICodeUXPrimitive',
                language: String(language || 'plaintext').toLowerCase(),
                code: clean,
                text: clean
            }
        }
    };
}

function parseToSections(text) {
    const src = String(text || '');
    const sections = [];
    const re = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
    let last = 0;
    let m;
    while ((m = re.exec(src)) !== null) {
        const before = src.slice(last, m.index).trim();
        if (before) sections.push(textSection(before));
        sections.push(codeSection(m[2], m[1] || 'plaintext'));
        last = m.index + m[0].length;
    }
    const tail = src.slice(last).trim();
    if (tail) sections.push(textSection(tail));
    if (!sections.length) sections.push(textSection(src.slice(0, 4000)));
    return sections;
}

function buildMarkdownResponse(text, opts = {}) {
    const clean = String(text || '').slice(0, 12000);
    const sections = parseToSections(clean);
    return makePayload(sections, clean, false);
}

function buildCodeBlockResponse(code, language = 'plaintext') {
    const clean = String(code || '');
    return makePayload([codeSection(clean, language)], '```' + language + '\n' + clean + '\n```', false);
}

function buildThinkingResponse(title = 'Thinking', subtitle = 'Preparing response') {
    const sections = [{
        view_model: {
            __typename: 'GenAISingleLayoutViewModel',
            primitive: {
                __typename: 'GenAIBotProgressStatusPrimitive',
                title: String(title || 'Thinking'),
                is_in_progress: true,
                icon: 'THINKING',
                target_secondary_screen_id: 'DETAILS',
                target_secondary_screen_tab_id: 'STEPS',
                thought_text: String(title || 'Thinking'),
                subtitle_detail: String(subtitle || 'Preparing response')
            }
        }
    }];
    return makePayload(sections, '__', true);
}

function validQuoted(quoted, jid) {
    if (!quoted || !quoted.key || !quoted.key.id) return undefined;
    if (quoted.key.remoteJid && quoted.key.remoteJid !== jid) return undefined;
    return quoted;
}

async function relayRich(sock, jid, payload, opts = {}) {
    const raw = rawSock(sock);
    if (!raw || typeof raw.relayMessage !== 'function') throw new Error('raw sock has no relayMessage');
    if (typeof generateWAMessageFromContent !== 'function') throw new Error('this baileys fork has no generateWAMessageFromContent');
    const quoted = validQuoted(opts.quoted, jid);
    let content = payload;
    if (opts.wrapped) {
        content = { botForwardedMessage: { message: payload } };
    }
    const wrapped = generateWAMessageFromContent(jid, content, {
        userJid: raw.user?.id,
        quoted: quoted || undefined
    });
    await raw.relayMessage(jid, wrapped.message, { messageId: wrapped.key.id });
    return wrapped;
}

async function sendRichText(sock, jid, text, opts = {}) {
    return relayRich(sock, jid, buildMarkdownResponse(text, opts), opts);
}

async function sendCodeBlock(sock, jid, code, language = 'plaintext', opts = {}) {
    if (typeof language === 'object') { opts = language; language = opts.language || 'plaintext'; }
    return relayRich(sock, jid, buildCodeBlockResponse(code, language), opts);
}

async function sendThinking(sock, jid, opts = {}) {
    return relayRich(sock, jid, buildThinkingResponse(opts.title, opts.subtitle), opts);
}

module.exports = {
    buildMarkdownResponse,
    buildThinkingResponse,
    buildCodeBlockResponse,
    sendRichText,
    sendThinking,
    sendCodeBlock,
    META_BOT_JID
};