// language: JavaScript, file: commands/system/buttontest.js
'use strict';

let a2ui = null;
try { a2ui = require('../../lib/a2ui'); } catch (_) {}

module.exports = {
    name: 'buttontest',
    aliases: ['btntest', 'testbutton', 'a2uibtn'],
    category: 'system',
    desc: 'Test A2UI Button + ChoicePicker with bound model',
    usage: '.buttontest',
    ownerOnly: true,

    async execute(sock, msg, args, ctx) {
        const from = ctx?.from || msg.key.remoteJid;
        const reply = ctx?.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });

        if (!a2ui?.buildSurface || !a2ui?.sendA2UI) {
            return reply('❌ lib/a2ui.js not loaded.');
        }

        const sections = [
            a2ui.buildSurface({
                name: 'Button + ChoicePicker',
                catalog: 1,
                model: {
                    status: 'All systems online',
                    mode: ['test']
                },
                content: [
                    { id: 'root', component: 'Card', child: 'content' },
                    {
                        id: 'content', component: 'Column',
                        children: ['title', 'div', 'status', 'picker', 'button', 'callout']
                    },
                    { id: 'title', component: 'Text', text: '卍 MADARA X-MD', variant: 'h2' },
                    { id: 'div', component: 'Divider', axis: 'horizontal' },
                    { id: 'status', component: 'Text', text: { '@path': '/status' } },
                    {
                        id: 'picker',
                        component: 'ChoicePicker',
                        value: { '@path': '/mode' },
                        label: 'Mode',
                        variant: 'mutuallyExclusive',
                        displayStyle: 'chips',
                        options: [
                            { label: 'Test', value: 'test' },
                            { label: 'Status', value: 'status' }
                        ]
                    },
                    {
                        id: 'button',
                        component: 'Button',
                        variant: 'primary',
                        child: 'button_label',
                        action: {
                            event: {
                                name: 'sendPrompt',
                                context: {
                                    prompt: {
                                        '@call': 'formatString',
                                        args: { value: '卍 Madara -> ${/mode}' }
                                    }
                                }
                            }
                        }
                    },
                    { id: 'button_label', component: 'Text', text: 'Test' },
                    { id: 'callout', component: 'Callout', text: 'All systems online', tone: 'positive' }
                ],
                fallback: 'Button test fallback · pick mode and press Test'
            })
        ];

        try {
            const sent = await a2ui.sendA2UI(sock, from, sections, { quoted: msg });
            if (!sent) {
                await reply('⚠️ A2UI fell back to text — Button/ChoicePicker rejected on this client.');
            }
        } catch (e) {
            console.error('[buttontest]', e.message);
            await reply(`❌ A2UI send failed: ${e.message}`);
        }
    }
};