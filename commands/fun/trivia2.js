// language: JavaScript, file: commands/fun/trivia2.js
'use strict';

const axios = require('axios');

let a2ui = null;
try { a2ui = require('../../lib/a2ui'); } catch (_) {}

function decode(s) {
    return String(s || '')
        .replace(/&quot;/g, '"')
        .replace(/&#039;/g, "'")
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>');
}

module.exports = {
    name: 'trivia2',
    aliases: ['trivia', 'quizme'],
    category: 'fun',
    desc: 'A2UI trivia question (v1 ChoicePicker)',
    usage: '.trivia2',

    async execute(sock, msg, args, ctx) {
        const from = ctx?.from || msg.key.remoteJid;
        const reply = ctx?.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });

        let q = {
            question: 'What is 2+2?',
            correct_answer: '4',
            incorrect_answers: ['3', '5', '6']
        };

        try {
            const { data } = await axios.get('https://opentdb.com/api.php?amount=1&type=multiple', { timeout: 10000 });
            if (data?.results?.[0]) q = data.results[0];
        } catch (e) {
            console.error('[trivia2:fetch]', e.message);
        }

        const question = decode(q.question);
        const answer = decode(q.correct_answer);
        const opts = [answer, ...(q.incorrect_answers || []).map(decode)]
            .filter(Boolean)
            .slice(0, 4);

        const options = opts.map(o => ({
            label: o,
            value: o.toLowerCase().replace(/\s+/g, '-')
        }));

        if (a2ui && typeof a2ui.buildSurface === 'function' && typeof a2ui.sendA2UI === 'function') {
            const sections = [
                a2ui.buildSurface({
                    name: 'Trivia',
                    catalog: 1,
                    model: { guess: options[0]?.value || '' },
                    content: [
                        { id: 'root', component: 'Card', child: 'main' },
                        { id: 'main', component: 'Column', children: ['title', 'div', 'question', 'picker', 'callout'] },
                        { id: 'title', component: 'Text', text: '🧠 Trivia', variant: 'h2' },
                        { id: 'div', component: 'Divider', axis: 'horizontal' },
                        { id: 'question', component: 'Text', text: question },
                        {
                            id: 'picker',
                            component: 'ChoicePicker',
                            value: { '@path': '/guess' },
                            label: 'Choose an answer',
                            variant: 'mutuallyExclusive',
                            displayStyle: 'chips',
                            options
                        },
                        { id: 'callout', component: 'Callout', text: `Answer: ${answer}`, tone: 'neutral' }
                    ],
                    fallback: `Trivia: ${question}\nAnswer: ${answer}`
                })
            ];

            try {
                const sent = await a2ui.sendA2UI(sock, from, sections, { quoted: msg });
                if (sent) return;
            } catch (e) {
                console.error('[trivia2:a2ui]', e.message);
            }
        }

        await reply(`Trivia: ${question}\nAnswer: ${answer}`);
    }
};