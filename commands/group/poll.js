// language: JavaScript, file: commands/utility/poll.js
'use strict';

let a2ui = null;
try { a2ui = require('../../lib/a2ui'); } catch (_) {}

function toVal(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, '-').replace(/[^\w-]/g, '') || 'opt';
}

module.exports = {
    name: 'poll',
    aliases: ['vote', 'choice'],
    category: 'utility',
    desc: 'A2UI poll with ChoicePicker + Button',
    usage: '.poll <question> | opt1 | opt2 | ...',

    async execute(sock, msg, args, ctx) {
        const from = ctx?.from || msg.key.remoteJid;
        const reply = ctx?.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });

        const text = (args || []).join(' ').trim();
        if (!text) return reply('❌ Usage: .poll <question> | opt1 | opt2');

        const parts = text.split('|').map(s => s.trim()).filter(Boolean);
        const question = parts.shift() || 'Poll';
        const optionsRaw = parts.length >= 2 ? parts : ['Yes', 'No'];
        const options = optionsRaw.map(o => ({ label: o, value: toVal(o) }));

        if (a2ui?.buildSurface && a2ui?.sendA2UI) {
            const sections = [
                a2ui.buildSurface({
                    name: 'Poll',
                    catalog: 1,
                    model: {
                        status: 'Poll active',
                        question,
                        mode: [options[0].value]
                    },
                    content: [
                        { id: 'root', component: 'Card', child: 'content' },
                        {
                            id: 'content', component: 'Column',
                            children: ['title', 'div', 'status', 'question', 'picker', 'button', 'callout']
                        },
                        { id: 'title', component: 'Text', text: '📊 Poll', variant: 'h2' },
                        { id: 'div', component: 'Divider', axis: 'horizontal' },
                        { id: 'status', component: 'Text', text: { '@path': '/status' } },
                        { id: 'question', component: 'Text', text: { '@path': '/question' } },
                        {
                            id: 'picker',
                            component: 'ChoicePicker',
                            value: { '@path': '/mode' },
                            label: 'Choose an option',
                            variant: 'mutuallyExclusive',
                            displayStyle: 'chips',
                            options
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
                                            args: { value: 'Poll vote: ${/question} -> ${/mode}' }
                                        }
                                    }
                                }
                            }
                        },
                        { id: 'button_label', component: 'Text', text: 'Submit' },
                        { id: 'callout', component: 'Callout', text: 'Poll active', tone: 'positive' }
                    ],
                    fallback: `📊 Poll: ${question}\n${options.map((o, i) => `${i + 1}. ${o.label}`).join('\n')}`
                })
            ];

            try {
                const sent = await a2ui.sendA2UI(sock, from, sections, { quoted: msg });
                if (sent) return;
            } catch (e) {
                console.error('[poll:a2ui]', e.message);
            }
        }

        await reply(`📊 Poll: ${question}\n${options.map((o, i) => `${i + 1}. ${o.label}`).join('\n')}`);
    }
};