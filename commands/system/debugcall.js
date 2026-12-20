// language: JavaScript, file: commands/system/debugcall.js
'use strict';

const fs = require('fs');
const path = require('path');

const D = path.resolve('./cache/debug_msg');

module.exports = {
    name: 'debugcall',
    aliases: ['callbug', 'debugcalls', 'findcall'],
    category: 'system',
    desc: '🔍 List and dump captured call-bug / call-stub messages',
    usage: '.debugcall [limit]',
    ownerOnly: true,

    async execute(sock, msg, args, ctx) {
        const chat = ctx.from || msg.key.remoteJid;
        const footer = ctx.settings?.FOOTER || '';
        const reply = ctx.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(chat, { text: t }, { quoted: msg });

        const limit = Math.max(1, Math.min(20, parseInt(args?.[0], 10) || 5));

        if (!fs.existsSync(D)) {
            return reply(`❌ Cache folder not found: ${D}${footer}`);
        }

        const files = fs.readdirSync(D).filter(f => f.endsWith('.json')).sort().reverse();
        const matches = [];

        for (const f of files) {
            try {
                const raw = fs.readFileSync(path.join(D, f), 'utf8');
                const data = JSON.parse(raw);

                const isCall =
                    data.type === 'call_event' ||
                    data.call ||
                    data.message?.call ||
                    data.message?.callLogMesssage ||
                    data.message?.bcallMessage ||
                    (data.messageStubType !== null && data.messageStubType !== undefined) ||
                    /callKey|callLogMesssage|bcallMessage|CALL_OFFER|CALL_REQUEST|call_request/i.test(raw);

                if (isCall) {
                    matches.push({ file: f, data, raw });
                }
            } catch {}
        }

        if (!matches.length) {
            return reply(`📭 No call-bug/call-stub payloads found in cache (${files.length} files scanned).${footer}`);
        }

        const lines = [
            `📞 *CALL-BUG MATCHES* — ${matches.length} found`,
            `_(showing latest ${Math.min(limit, matches.length)})_`,
            ``
        ];

        matches.slice(0, limit).forEach((m, i) => {
            const d = m.data;
            const keys = Object.keys(d.message || {}).join(', ') || 'none';
            lines.push(`${i + 1}. \`${d.messageId || m.file}\``);
            lines.push(`   type: ${d.type || 'message'} | fromMe: ${d.fromMe} | stub: ${d.messageStubType ?? 'none'}`);
            lines.push(`   msg keys: ${keys}`);
        });

        await reply(lines.join('\n') + footer);

        for (const m of matches.slice(0, limit)) {
            try {
                const safe = String(m.data.messageId || m.file).replace(/[^\w.-]/g, '_');
                const tmp = path.join(D, `call_${safe}.json`);
                fs.writeFileSync(tmp, m.raw);
                await sock.sendMessage(chat, {
                    document: fs.readFileSync(tmp),
                    mimetype: 'application/json',
                    fileName: `call_${safe}.json`,
                    caption: `📞 ${m.data.type || 'call'} · ${m.data.messageId || m.file}${footer}`
                }, { quoted: msg });
                try { fs.unlinkSync(tmp); } catch {}
            } catch (e) {
                console.error('[debugcall:send]', e.message);
            }
        }
    }
};