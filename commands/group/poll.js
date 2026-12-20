// language: JavaScript, file: commands/utility/poll.js
'use strict';

let a2ui = null;
try { a2ui = require('../../lib/a2ui'); } catch (_) {}

module.exports = {
    name: 'poll',
    aliases: ['vote', 'choice'],
    category: 'utility',
    desc: 'A2UI poll / choice picker (v1)',
    usage: '.poll <question> | opt1 | opt2 | opt3',

    async execute(sock, msg, args, ctx) {
        const from = ctx?.from || msg.key.remoteJid;
        const reply = ctx?.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });

        const text = (args || []).join(' ').trim();
        if (!text) return reply('❌ Usage: .poll <question> | opt1 | opt2');

        const parts = text.split('|').map(s => s.trim()).filter(Boolean);
        const question = parts.shift() || 'Poll';
        const options = (parts.length ? parts : ['Yes', 'No']).map(o => ({
            label: o,
            value: o.toLowerCase().replace(/\s+/g, '-')
        }));

        if (a2ui && typeof a2ui.buildSurface === 'function' && typeof a2ui.sendA2UI === 'function') {
            const sections = [
                a2ui.buildSurface({
                    name: 'Poll',
                    catalog: 1,
                    model: { answer: options[0]?.value || '' },
                    content: [
                        { id: 'root', component: 'Card', child: 'main' },
                        { id: 'main', component: 'Column', children: ['title', 'div', 'question', 'picker', 'btn', 'callout'] },
                        { id: 'title', component: 'Text', text: '📊 Poll', variant: 'h2' },
                        { id: 'div', component: 'Divider', axis: 'horizontal' },
                        { id: 'question', component: 'Text', text: question },
                        {
                            id: 'picker',
                            component: 'ChoicePicker',
                            value: { '@path': '/answer' },
                            label: 'Choose an option',
                            variant: 'mutuallyExclusive',
                            displayStyle: 'chips',
                            options
                        },
                        {
                            id: 'btn',
                            component: 'Button',
                            variant: 'primary',
                            child: 'btn_label',
                            action: {
                                event: {
                                    name: 'sendPrompt',
                                    context: {
                                        prompt: {
                                            '@call': 'formatString',
                                            args: { value: `Poll vote: ${question} -> ${'/answer'}` }
                                        }
                                    }
                                }
                            }
                        },
                        { id: 'btn_label', component: 'Text', text: 'Submit' },
                        { id: 'callout', component: 'Callout', text: question, tone: 'neutral' }
                    ],
                    fallback:
`Poll: ${question}\n${options.map((o, i) => `${i + 1}. ${o.label}`).join('\n')}`
                })
            ];

            try {
                const sent = await a2ui.sendA2UI(sock, from, sections, { quoted: msg });
                if (sent) return;
            } catch (e) {
                console.error('[poll:a2ui]', e.message);
            }
        }

        await reply(
`Poll: ${question}\n${options.map((o, i) => `${i + 1}. ${o.label}`).join('\n')}`
        );
    }
};