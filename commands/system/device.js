// language: JavaScript, file: commands/system/device.js
'use strict';
const os = require('os');
const { buildSurface, sendA2UI } = require('../../lib/a2ui');

function normalizeJid(jid) {
  if (!jid) return 'unknown';
  const raw = String(jid);
  const num = raw.split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
  return num || 'unknown';
}

module.exports = {
  name: 'device',
  aliases: ['deviceinfo', 'msgdevice', 'dv'],
  category: 'system',
  desc: 'Device info card',
  usage: '.device (or reply to a message)',
  waitReact: false,

  async execute(sock, msg, args, ctx) {
    const from = ctx.from || msg.key.remoteJid;
    const msgContent = msg.message || {};
    const ctxInfo =
      msgContent.extendedTextMessage?.contextInfo ||
      msgContent.imageMessage?.contextInfo ||
      msgContent.videoMessage?.contextInfo ||
      Object.values(msgContent).find(v => v && typeof v === 'object' && v.contextInfo?.stanzaId)?.contextInfo;

    const quotedId = ctxInfo?.stanzaId || '';
    const targetJid = ctxInfo?.participant || ctxInfo?.remoteJid || msg.key?.participant || msg.key?.remoteJid || ctx.sender;
    const num = normalizeJid(targetJid);
    const slot = String(targetJid).match(/:(\d+)@/)?.[1] || '0';
    const sig = quotedId ? quotedId.slice(0, 4).toUpperCase() : 'N/A';

    let device = 'Unknown';
    if (quotedId.startsWith('3EB0')) device = 'WhatsApp Web / Desktop';
    else if (quotedId.startsWith('BAE5') || quotedId.startsWith('BAE6')) device = 'Android';
    else if (quotedId.startsWith('BAE9')) device = 'iPhone / iOS';
    else if (quotedId.length > 21) device = 'Android';

    const sections = [
      buildSurface({
        name: 'Device Info',
        content: [
          { id: 'root', component: 'Column', children: ['head', 'table', 'stats', 'callout'] },
          { id: 'head', component: 'Header', title: 'Device Info', subtitle: `@${num}` },
          {
            id: 'table',
            component: 'Table',
            columns: ['Field', 'Value'],
            rows: [
              { cells: ['User', num] },
              { cells: ['Message ID', quotedId || '—'] },
              { cells: ['ID Signature', sig] },
              { cells: ['Device', device] },
              { cells: ['Slot', slot] }
            ],
            layout: 'even'
          },
          {
            id: 'stats',
            component: 'Stats',
            layout: 'grid',
            items: [
              { label: 'Host', value: os.hostname() },
              { label: 'Platform', value: `${os.platform()} ${os.arch()}` }
            ]
          },
          { id: 'callout', component: 'Callout', text: 'Detection based on WA message ID + context metadata', tone: 'neutral' }
        ],
        fallback: `Device: ${device}\nUser: ${num}\nID: ${quotedId || 'N/A'}`
      })
    ];

    await sendA2UI(sock, from, sections, { quoted: msg });
  }
};