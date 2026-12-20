// language: JavaScript, file: commands/system/device.js
'use strict';

let a2ui = null;
try { a2ui = require('../../lib/a2ui'); } catch (_) {}

function normalizeJid(jid) {
    if (!jid) return 'unknown';
    const raw = String(jid);
    return raw.split('@')[0].split(':')[0].replace(/[^0-9]/g, '') || 'unknown';
}

module.exports = {
    name: 'device',
    aliases: ['deviceinfo', 'msgdevice', 'dv'],
    category: 'system',
    desc: 'Device info card (A2UI v1)',
    usage: '.device (or reply to a message)',
    waitReact: false,

    async execute(sock, msg, args, ctx) {
        const from = ctx?.from || msg.key.remoteJid;
        const reply = ctx?.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });

        const msgContent = msg.message || {};
        const ctxInfo =
            msgContent.extendedTextMessage?.contextInfo ||
            msgContent.imageMessage?.contextInfo ||
            msgContent.videoMessage?.contextInfo ||
            Object.values(msgContent).find(v => v && typeof v === 'object' && v.contextInfo?.stanzaId)?.contextInfo;

        const quotedId = ctxInfo?.stanzaId || '';
        const targetJid = ctxInfo?.participant || ctxInfo?.remoteJid || msg.key?.participant || msg.key?.remoteJid || ctx?.sender;
        const num = normalizeJid(targetJid);
        const slot = String(targetJid || '').match(/:(\d+)@/)?.[1] || '0';
        const sig = quotedId ? quotedId.slice(0, 4).toUpperCase() : 'N/A';

        let device = 'Unknown';
        if (quotedId.startsWith('3EB0')) device = 'WhatsApp Web / Desktop';
        else if (quotedId.startsWith('BAE5') || quotedId.startsWith('BAE6')) device = 'Android';
        else if (quotedId.startsWith('BAE9')) device = 'iPhone / iOS';
        else if (quotedId.length > 21) device = 'Android';

        if (a2ui && typeof a2ui.buildSurface === 'function' && typeof a2ui.sendA2UI === 'function') {
            const sections = [
                a2ui.buildSurface({
                    name: 'Device Info',
                    catalog: 1,
                    content: [
                        { id: 'root', component: 'Card', child: 'main' },
                        {
                            id: 'main', component: 'Column',
                            children: ['title', 'div', 'r1', 'r2', 'r3', 'r4', 'r5', 'callout']
                        },
                        { id: 'title', component: 'Text', text: '📱 Device Info', variant: 'h2' },
                        { id: 'div', component: 'Divider', axis: 'horizontal' },

                        { id: 'r1', component: 'Row', justify: 'spaceBetween', children: ['k1', 'v1'] },
                        { id: 'k1', component: 'Text', text: 'User' },
                        { id: 'v1', component: 'Text', text: String(num) },

                        { id: 'r2', component: 'Row', justify: 'spaceBetween', children: ['k2', 'v2'] },
                        { id: 'k2', component: 'Text', text: 'Device' },
                        { id: 'v2', component: 'Text', text: String(device) },

                        { id: 'r3', component: 'Row', justify: 'spaceBetween', children: ['k3', 'v3'] },
                        { id: 'k3', component: 'Text', text: 'Slot' },
                        { id: 'v3', component: 'Text', text: String(slot) },

                        { id: 'r4', component: 'Row', justify: 'spaceBetween', children: ['k4', 'v4'] },
                        { id: 'k4', component: 'Text', text: 'ID Signature' },
                        { id: 'v4', component: 'Text', text: String(sig) },

                        { id: 'r5', component: 'Row', justify: 'spaceBetween', children: ['k5', 'v5'] },
                        { id: 'k5', component: 'Text', text: 'Message ID' },
                        { id: 'v5', component: 'Text', text: quotedId || '—' },

                        { id: 'callout', component: 'Callout', text: 'Detection based on WA message ID + context metadata', tone: 'neutral' }
                    ],
                    fallback: `Device: ${device}\nUser: ${num}\nID: ${quotedId || 'N/A'}`
                })
            ];

            try {
                const sent = await a2ui.sendA2UI(sock, from, sections, { quoted: msg });
                if (sent) return;
            } catch (e) {
                console.error('[device:a2ui]', e.message);
            }
        }

        await reply(`Device: ${device}\nUser: ${num}\nID: ${quotedId || 'N/A'}`);
    }
};