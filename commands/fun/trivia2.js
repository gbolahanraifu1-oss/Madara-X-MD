'use strict';
const axios = require('axios');
const { buildSurface, sendA2UI } = require('../../lib/a2ui');

function decode(s) {
  return String(s || '').replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

module.exports = {
  name: 'trivia2', aliases: ['trivia', 'quizme'], category: 'fun',
  desc: 'Trivia card', usage: '.trivia2',
  async execute(sock, msg, args, ctx) {
    const from = ctx?.from || msg.key.remoteJid;
    const reply = ctx?.reply ? (t) => ctx.reply(t) : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });
    let q = { question: 'What is 2+2?', correct_answer: '4', incorrect_answers: ['3', '5', '6'] };
    try {
      const { data } = await axios.get('https://opentdb.com/api.php?amount=1&type=multiple', { timeout: 10000 });
      if (data?.results?.[0]) q = data.results[0];
    } catch (e) { console.error('[trivia2]', e.message); }
    const question = decode(q.question), answer = decode(q.correct_answer);
    const opts = [answer, ...(q.incorrect_answers || []).map(decode)].filter(Boolean).slice(0, 4);
    const options = opts.map(o => ({ label: o, value: o.toLowerCase().replace(/\s+/g, '-') }));
    const sections = [buildSurface({
      name: 'Trivia', catalog: 4, model: { guess: [] },
      content: [
        { id: 'root', component: 'Column', children: ['question'] },
        {
          id: 'question', component: 'QuizQuestion',
          value: { '@path': '/guess' }, question,
          options, answer: answer.toLowerCase(), explanation: `Correct answer: ${answer}`
        }
      ],
      fallback: `Trivia: ${question}\nAnswer: ${answer}`
    })];
    try {
      const sent = await sendA2UI(sock, from, sections, { quoted: msg });
      if (!sent) await reply(`Trivia: ${question}\nAnswer: ${answer}`);
    } catch (e) {
      console.error('[trivia2]', e.message);
      await reply(`Trivia: ${question}\nAnswer: ${answer}`);
    }
  }
};