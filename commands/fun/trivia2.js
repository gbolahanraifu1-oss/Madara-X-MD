// language: JavaScript, file: commands/fun/trivia2.js
'use strict';
const axios = require('axios');
const { buildSurface, sendA2UI } = require('../../lib/a2ui');

module.exports = {
  name: 'trivia2',
  aliases: ['trivia', 'quizme'],
  category: 'fun',
  desc: 'A2UI trivia question',
  usage: '.trivia2',

  async execute(sock, msg, args, ctx) {
    const from = ctx.from || msg.key.remoteJid;
    let q = { question: 'What is 2+2?', correct_answer: '4', incorrect_answers: ['3', '5', '6'] };
    try {
      const { data } = await axios.get('https://opentdb.com/api.php?amount=1&type=multiple', { timeout: 10000 });
      if (data?.results?.[0]) q = data.results[0];
    } catch {}

    const decode = s => String(s || '').replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, '&');
    const options = [q.correct_answer, ...(q.incorrect_answers || [])].map(decode);
    const answer = decode(q.correct_answer);

    const sections = [
      buildSurface({
        name: 'Trivia',
        catalog: 4,
        model: { guess: [] },
        content: [
          { id: 'root', component: 'Column', children: ['head', 'q'] },
          { id: 'head', component: 'Header', title: 'Trivia', subtitle: decode(q.category || '') },
          {
            id: 'q',
            component: 'QuizQuestion',
            value: { '@path': '/guess' },
            question: decode(q.question),
            options: options.map(o => ({ label: o, value: o.toLowerCase() })),
            answer: answer.toLowerCase(),
            explanation: `Correct answer: ${answer}`
          }
        ],
        fallback: `Trivia: ${decode(q.question)}\nAnswer: ${answer}`
      })
    ];

    await sendA2UI(sock, from, sections, { quoted: msg });
  }
};