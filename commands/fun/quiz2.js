// language: JavaScript, file: commands/fun/quiz2.js
'use strict';

let a2ui = null;
try { a2ui = require('../../lib/a2ui'); } catch (_) {}

const QUIZ = [
    { q: 'What is 2 + 2?', opts: ['Three', 'Four', 'Five'], answer: 'four', exp: 'Two pairs make four.' },
    { q: 'Capital of France?', opts: ['Berlin', 'Madrid', 'Paris'], answer: 'paris', exp: 'Paris is the capital.' },
    { q: 'How many days in a week?', opts: ['5', '7', '9'], answer: '7', exp: 'Seven days.' }
];

module.exports = {
    name: 'quiz2',
    aliases: ['quiz', 'testme'],
    category: 'fun',
    desc: 'A2UI quiz question (v1 ChoicePicker + Button)',
    usage: '.quiz2',

    async execute(sock, msg, args, ctx) {
        const from = ctx?.from || msg.key.remoteJid;
        const reply = ctx?.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });

        const item = QUIZ[Math.floor(Math.random() * QUIZ.length)];
        const options = item.opts.map(o => ({
            label: o,
            value: o.toLowerCase().replace(/\s+/g, '-')
        }));

        if (a2ui && typeof a2ui.buildSurface === 'function' && typeof a2ui.sendA2UI === 'function') {
            const sections = [
                a2ui.buildSurface({
                    name: 'Quiz',
                    catalog: 1,
                    model: { guess: options[0].value },
                    content: [
                        { id: 'root', component: 'Card', child: 'main' },
                        { id: 'main', component: 'Column', children: ['title', 'div', 'question', 'picker', 'btn'] },
                        { id: 'title', component: 'Text', text: '🧠 Quiz', variant: 'h2' },
                        { id: 'div', component: 'Divider', axis: 'horizontal' },
                        { id: 'question', component: 'Text', text: item.q },
                        {
                            id: 'picker',
                            component: 'ChoicePicker',
                            value: { '@path': '/guess' },
                            label: 'Pick your answer',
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
                                            args: { value: `Quiz answer: ${item.q} -> ${'/guess'}` }
                                        }
                                    }
                                }
                            }
                        },
                        { id: 'btn_label', component: 'Text', text: 'Submit' }
                    ],
                    fallback:
`Quiz: ${item.q}\nOptions: ${item.opts.join(', ')}\nAnswer: ${item.answer}`
                })
            ];

            try {
                const sent = await a2ui.sendA2UI(sock, from, sections, { quoted: msg });
                if (sent) return;
            } catch (e) {
                console.error('[quiz2:a2ui]', e.message);
            }
        }

        await reply(
`Quiz: ${item.q}\nOptions: ${item.opts.join(', ')}\nAnswer: ${item.answer}`
        );
    }
};