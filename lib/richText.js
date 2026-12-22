// language: JavaScript, file: lib/richText.js
'use strict';

const crypto = require('crypto');
const { generateWAMessageFromContent } = require('@itsliaaa/baileys');

const META_BOT_JID = '867051314767696@bot';

let META_AI_QUOTE;
try { META_AI_QUOTE = require('./outgoingStyle').META_AI_QUOTE; } catch (_) {
    META_AI_QUOTE = {
        key: { participant: '13135550002@s.whatsapp.net', remoteJid: 'status@broadcast', fromMe: false },
        message: { conversation: '卍 𝙈𝙖𝙙𝙖𝙧𝙖' }
    };
}

function rawSock(sock) {
    try { if (sock && sock._raw) return sock._raw; } catch {}
    return sock;
}

// ── Normal rich markdown text primitive ──
function buildMarkdownResponse(text, opts = {}) {
    const responseId = `${crypto.randomUUID()}_0`;
    const clean = String(text || '').slice(0, 4000);

    const data = {
        response_id: responseId,
        sections: [
            {
                view_model: {
                    __typename: 'GenAISingleLayoutViewModel',
                    primitive: {
                        __typename: 'GenAIMarkdownTextUXPrimitive',
                        text: clean
                    }
                }
            }
        ]
    };

    const payload = {
        messageContextInfo: {
            botMetadata: {
                botResponseID: crypto.randomUUID(),
                botInfrastructureDiagnostics: {
                    botBackend: 'CLIPPY'
                }
            },
            accountEncryptionAttestation: {
                accountType: 'NON_E2EE'
            }
        },
        richResponseMessage: {
            messageType: 'AI_RICH_RESPONSE_TYPE_STANDARD',
            submessages: [
                {
                    messageType: 'AI_RICH_RESPONSE_TEXT',
                    messageText: clean
                }
            ],
            unifiedResponse: {
                data: Buffer.from(JSON.stringify(data)).toString('base64')
            },
            ...(opts.expiration ? {
                contextInfo: {
                    expiration: opts.expiration,
                    disappearingMode: { trigger: 'CHAT_SETTING' }
                }
            } : {})
        }
    };

    return payload;
}

// ── CLIPPY thinking / progress primitive ──
function buildThinkingResponse(title = 'Thinking', subtitle = 'Preparing response') {
    const responseId = crypto.randomUUID();
    const data = {
        response_id: responseId,
        sections: [
            {
                view_model: {
                    __typename: 'GenAISingleLayoutViewModel',
                    primitive: {
                        __typename: 'GenAIBotProgressStatusPrimitive',
                        title,
                        is_in_progress: true,
                        icon: 'THINKING',
                        target_secondary_screen_id: 'DETAILS',
                        target_secondary_screen_tab_id: 'STEPS',
                        thought_text: title,
                        subtitle_detail: subtitle
                    }
                }
            }
        ]
    };

    return {
        messageContextInfo: {
            botMetadata: {
                botResponseID: crypto.randomUUID(),
                botInfrastructureDiagnostics: {
                    botBackend: 'CLIPPY',
                    isThinking: true
                }
            },
            accountEncryptionAttestation: {
                accountType: 'NON_E2EE'
            }
        },
        richResponseMessage: {
            messageType: 'AI_RICH_RESPONSE_TYPE_STANDARD',
            submessages: [
                { messageType: 'AI_RICH_RESPONSE_TEXT', messageText: '__' }
            ],
            unifiedResponse: {
                data: Buffer.from(JSON.stringify(data)).toString('base64')
            }
        }
    };
}

async function sendRichText(sock, jid, text, opts = {}) {
    const raw = rawSock(sock);
    const quoted = opts.quoted || META_AI_QUOTE;
    const payload = buildMarkdownResponse(text, opts);

    const wrapped = generateWAMessageFromContent(jid, payload, {
        userJid: raw.user?.id,
        quoted: quoted?.key ? quoted : undefined
    });

    await raw.relayMessage(jid, wrapped.message, { messageId: wrapped.key.id });
    return wrapped;
}

async function sendThinking(sock, jid, opts = {}) {
    const raw = rawSock(sock);
    const quoted = opts.quoted || META_AI_QUOTE;
    const payload = buildThinkingResponse(opts.title, opts.subtitle);

    const wrapped = generateWAMessageFromContent(jid, payload, {
        userJid: raw.user?.id,
        quoted: quoted?.key ? quoted : undefined
    });

    await raw.relayMessage(jid, wrapped.message, { messageId: wrapped.key.id });
    return wrapped;
}

module.exports = {
    buildMarkdownResponse,
    buildThinkingResponse,
    sendRichText,
    sendThinking,
    META_BOT_JID
};