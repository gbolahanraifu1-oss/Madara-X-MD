// language: JavaScript, file: commands/fun/quiz2.js
'use strict';
const { buildSurface, sendA2UI } = require('../../lib/a2ui');

const QUIZ = [
  { q: 'What is 2 + 2?', opts: ['Three', 'Four', 'Five'], answer: 'four', exp: 'Two pairs make four.' },
  { q: 'Capital of France?', opts: ['Berlin', 'Madrid', 'Paris'], answer: 'paris', exp: 'Paris is the capital.' },
  { q: 'How many days in a week?', opts: ['5', '7', '9'], answer: '7', exp: 'Seven days.' }
];

module.exports = {
  name: 'quiz2',
  aliases: ['quiz', 'testme'],
  category: 'fun',
  desc: 'A2UI quiz question',
  usage: '.quiz2',

  async execute(sock, msg, args, ctx) {
    const from = ctx.from || msg.key.remoteJid;
    const item = QUIZ[Math.floor(Math.random() * QUIZ.length)];
    const optionValues = item.opts.map(o => o.toLowerCase());

    const sections = [
      buildSurface({
        name: 'Quiz',
        catalog: 4,
        model: { guess: [] },
        content: [
          { id: 'root', component: 'Column', children: ['head', 'question'] },
          { id: 'head', component: 'Header', title: 'Quiz', subtitle: '' },
          {
            id: 'question',
            component: 'QuizQuestion',
            value: { '@path': '/guess' },
            question: item.q,
            options: item.opts.map(o => ({ label: o, value: o.toLowerCase() })),
            answer: item.answer,
            explanation: item.exp
          }
        ],
        fallback: `Quiz: ${item.q}\nOptions: ${item.opts.join(', ')}\nAnswer: ${item.answer}`
      })
    ];

    await sendA2UI(sock, from, sections, { quoted: msg });
  }
};