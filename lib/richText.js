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

function aiContextInfo() {
    return {
        forwardingScore: 1,
        isForwarded: true,
        forwardOrigin: 'META_AI',
        forwardedAiBotMessageInfo: {
            botName: 'Meta AI',
            botJid: '13135550002@s.whatsapp.net',
            creatorName: ''
        },
        pairedMediaType: 'NOT_PAIRED_MEDIA',
        botMessageSharingInfo: {
            botEntryPointOrigin: 'CHATLIST',
            forwardScore: 1
        }
    };
}

function buildCapabilities() {
    return {
        capabilities: [
            2,  // RICH_RESPONSE_HEADING
            7,  // RICH_RESPONSE_CODE
            8,  // RICH_RESPONSE_STRUCTURED_RESPONSE
            9,  // RICH_RESPONSE_INLINE_IMAGE
            21, // RICH_RESPONSE_SUB_HEADING
            22, // RICH_RESPONSE_GRID_IMAGE
            24, // RICH_RESPONSE_LATEX
            34, // RICH_RESPONSE_UNIFIED_RESPONSE
            44, // RICH_RESPONSE_UR_MEDIA_GRID_ENABLED
            47, // AI_RESPONSE_MODEL_BRANDING
            55, // RICH_RESPONSE_UR_BLOKS_ENABLED
            67, // AI_RICH_RESPONSE_ARTIFACTS_ENABLED
            94  // AI_RICH_RESPONSE_A2UI_CARDS_ENABLED
        ]
    };
}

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

    const inner = {
        messageContextInfo: {
            botMetadata: {
                personaId: 'madara-x-md',
                botResponseID: crypto.randomUUID(),
                botInfrastructureDiagnostics: {
                    botBackend: 'CLIPPY'
                },
                messageDisclaimerText: 'AI-generated response. Verify important info.',
                capabilityMetadata: buildCapabilities(),
                botMessageOriginMetadata: { botMessageOrigin: 1 },
                streamPhase: 3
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
            }
        }
    };

    return {
        botForwardedMessage: {
            message: inner
        },
        contextInfo: aiContextInfo()
    };
}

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

    const inner = {
        messageContextInfo: {
            botMetadata: {
                personaId: 'madara-x-md',
                botResponseID: crypto.randomUUID(),
                botInfrastructureDiagnostics: {
                    botBackend: 'CLIPPY',
                    isThinking: true
                },
                capabilityMetadata: buildCapabilities(),
                botMessageOriginMetadata: { botMessageOrigin: 1 },
                streamPhase: 1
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

    return {
        botForwardedMessage: {
            message: inner
        },
        contextInfo: aiContextInfo()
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