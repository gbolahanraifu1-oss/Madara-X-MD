// language: JavaScript, file: commands/system/allmenu.js
'use strict';

let tokenizeCode;
try { ({ tokenizeCode } = require('@itsliaaa/baileys')); } catch (_) { tokenizeCode = null; }

const utils = require('../../lib/utils');
const quotedContext = utils.quotedContext || {
    forwardingScore: 1,
    isForwarded: true,
    forwardOrigin: 'META_AI',
    forwardedAiBotMessageInfo: {
        botName: 'Meta AI',
        botJid: '13135550002@s.whatsapp.net',
        creatorName: ''
    }
};

function buildAllMenuText() {
    const loader = require('../../lib/loader');
    const categories = loader.getCategories ? loader.getCategories() : new Map();
    const allCmds = loader.getAllCommands ? loader.getAllCommands() : null;

    let body = 'AI (3)\n• ai\n• aianalyze\n• aiart';
    let total = 0;

    if (categories && categories.size) {
        const blocks = [];
        for (const cat of [...categories.keys()].sort((a, b) => a.localeCompare(b))) {
            const plugins = (categories.get(cat) || [])
                .filter((p, i, arr) => arr.findIndex(x => x.name === p.name) === i)
                .sort((a, b) => a.name.localeCompare(b.name));
            if (!plugins.length) continue;
            total += plugins.length;
            blocks.push(`${cat.toUpperCase()} (${plugins.length})\n${plugins.map(p => `• ${p.name}`).join('\n')}`);
        }
        if (blocks.length) body = blocks.join('\n\n');
    }

    const catCount = categories && categories.size ? categories.size : 0;
    const totalCount = total || (allCmds && allCmds.size) || 0;
    const header = `MADARA X-MD ALL COMMANDS\n${totalCount} commands - ${catCount} categories`;

    return { header, body, totalCount, catCount };
}

async function runAllmenu(sock, from, msg, quotedOverride) {
    const chat = from || msg?.key?.remoteJid;
    const quoted = quotedOverride || msg;

    try {
        const { header, body } = buildAllMenuText();

        // Chunk if huge so WhatsApp never drops the payload
        const CHUNK = 45000;
        const chunks = [];
        for (let i = 0; i < body.length; i += CHUNK) {
            chunks.push(body.slice(i, i + CHUNK));
        }

        let sentAny = false;
        for (const chunk of chunks) {
            const richPayload = {
                disclaimerText: 'MADARA X-MD',
                richResponse: [
                    { text: header },
                    {
                        language: 'javascript',
                        code: tokenizeCode ? tokenizeCode(chunk, 'javascript') : chunk
                    }
                ],
                contextInfo: quotedContext
            };

            try {
                const res = await sock.sendMessage(chat, richPayload, { quoted });
                if (res) sentAny = true;
                continue;
            } catch (richErr) {
                console.error('[allmenu:rich]', richErr.message);
            }

            // Fallback: native code_block interactiveMessage
            try {
                const payload = {
                    interactiveMessage: {
                        header: { title: '卍 MADARA X-MD', hasMediaAttachment: false },
                        body: { text: header },
                        nativeFlowMessage: {
                            buttons: [{
                                name: 'code_block',
                                buttonParamsJson: JSON.stringify({
                                    display_text: 'View code',
                                    code: chunk
                                })
                            }],
                            messageVersion: 3
                        },
                        contextInfo: quotedContext
                    }
                };
                await sock.sendMessage(chat, payload, { quoted });
                sentAny = true;
                continue;
            } catch (cbErr) {
                console.error('[allmenu:codeblock]', cbErr.message);
            }

            // Final fallback: plain text
            try {
                await sock.sendMessage(chat, {
                    text: `${header}\n\n${chunk}`
                }, { quoted });
                sentAny = true;
            } catch (txtErr) {
                console.error('[allmenu:text]', txtErr.message);
            }
        }

        return sentAny;
    } catch (e) {
        console.error('[allmenu]', e);
        await sock.sendMessage(chat, {
            text: `ALLMENU ERROR:\n${e?.stack || e?.message || e}`
        }, { quoted });
        return false;
    }
}

module.exports = {
    name: 'allmenu',
    aliases: ['allcmds', 'allcommands', 'cmdlist'],
    category: 'system',
    desc: 'List every command',
    usage: '.allmenu',

    run: async ({ sock, from, msg, ctx }) =>
        runAllmenu(sock, from, msg, ctx?.quotedContext),

    execute: async (sock, msg, args, ctx) =>
        runAllmenu(sock, ctx?.from || msg.key.remoteJid, msg, ctx?.quotedContext),
};