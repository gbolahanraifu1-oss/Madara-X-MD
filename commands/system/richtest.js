// language: JavaScript, file: commands/system/richtest.js
'use strict';

const { sendThinking, sendRichText } = require('../../lib/richText');

module.exports = {
    name: 'richtest',
    aliases: ['clippy', 'rich'],
    category: 'system',
    desc: 'Test Meta rich markdown + CLIPPY thinking',
    usage: '.richtest <text>',
    ownerOnly: true,
    waitReact: false, // prevent ⏳/✅ reaction from masking rich response test

    async execute(sock, msg, args, ctx) {
        const from = ctx?.from || msg.key.remoteJid;
        const text = (args || []).join(' ') || 'Hello from **MADARA X-MD** rich text.\n\n- Item 1\n- Item 2';

        try {
            await sendThinking(sock, from, {
                title: 'Formatting code block response',
                subtitle: "I'm preparing the",
                quoted: msg
            });
        } catch (e) {
            console.error('[richtest:thinking]', e.message);
        }

        await new Promise(r => setTimeout(r, 700));

        try {
            await sendRichText(sock, from, text, { quoted: msg });
        } catch (e) {
            console.error('[richtest:rich]', e.message);
            if (ctx?.reply) await ctx.reply(text);
        }
    }
};