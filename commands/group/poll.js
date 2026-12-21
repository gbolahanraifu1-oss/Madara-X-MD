// language: JavaScript, file: commands/utility/poll.js
'use strict';
const { buildSurface, sendA2UI } = require('../../lib/a2ui');

module.exports = {
  name: 'poll', aliases: ['vote', 'choice'], category: 'utility',
  desc: 'Poll card', usage: '.poll <question> | opt1 | opt2',

  async execute(sock, msg, args, ctx) {
    const from = ctx?.from || msg.key.remoteJid;
    const reply = ctx?.reply ? (t) => ctx.reply(t) : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });

    const text = (args || []).join(' ').trim();
    if (!text) return reply('❌ Usage: .poll <question> | opt1 | opt2');

    const parts = text.split('|').map(s => s.trim()).filter(Boolean);
    const question = parts.shift() || 'Poll';
    const options = parts.length ? parts : ['Yes', 'No'];

    const children = ['title', 'div', 'q'];
    const comps = [
      { id: 'root', component: 'Card', child: 'main' },
      { id: 'main', component: 'Column', children },
      { id: 'title', component: 'Text', text: '📊 Poll', variant: 'h2' },
      { id: 'div', component: 'Divider', axis: 'horizontal' },
      { id: 'q', component: 'Text', text: question }
    ];

    options.forEach((o, i) => {
      children.push(`o${i}`);
      comps.push({ id: `o${i}`, component: 'Text', text: `${i + 1}. ${o}` });
    });

    children.push('callout');
    comps.push({ id: 'callout', component: 'Callout', text: 'Reply with your choice', tone: 'positive' });

    const sections = [buildSurface({
      name: 'Poll', catalog: 1, content: comps,
      fallback: `Poll: ${question}\n${options.map((o, i) => `${i + 1}. ${o}`).join('\n')}`
    })];

    await sendA2UI(sock, from, sections, { quoted: msg });
  }
};