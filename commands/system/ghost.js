'use strict';
// commands/system/ghost.js — Silently reveal view-once → send to your own DM

const { downloadMediaMessage, downloadContentFromMessage } = require('@itsliaaa/baileys');
const pino = require('pino');

const silentLogger = pino({ level: 'silent' });

module.exports = {
    name    : 'ghost',
    aliases : ['vvdm', 'vvself', 'vvdm2', 'viewdm2', 'ghostvv'],
    category: 'system',
    desc    : 'Silently reveal a view-once media and send it to your own DM',
    usage   : '.ghost (reply to a view-once message)',
    ownerOnly: true,

    async execute(sock, msg, args, ctx) {
        const s = ctx.settings || {};
        const footer = s.FOOTER || '';

        // ── Self JID ──────────────────────────────────────────────────────────
        const rawId   = String(sock.user?.id || '').split(':')[0];
        const selfJid = rawId.includes('@') ? rawId : `${rawId}@s.whatsapp.net`;
        const dm = (content) => sock.sendMessage(
            selfJid,
            typeof content === 'string' ? { text: content } : content
        );

        // ── Extract contextInfo from any message type ─────────────────────────
        const msgContent = msg.message || {};
        const ctxInfo =
            msgContent.extendedTextMessage?.contextInfo ||
            msgContent.imageMessage?.contextInfo        ||
            msgContent.videoMessage?.contextInfo        ||
            msgContent.audioMessage?.contextInfo        ||
            msgContent.documentMessage?.contextInfo     ||
            msgContent.stickerMessage?.contextInfo      ||
            Object.values(msgContent).find(v => v && typeof v === 'object' && v.contextInfo?.quotedMessage)?.contextInfo;

        if (!ctxInfo?.quotedMessage) {
            return dm(`❌ Reply to a *view-once* message.${footer}`).catch(() => {});
        }

        // ── Unwrap view-once layers ───────────────────────────────────────────
        let tmsg = ctxInfo.quotedMessage;
        for (let i = 0; i < 6; i++) {
            const vo = tmsg.viewOnceMessageV2 || tmsg.viewOnceMessage || tmsg.viewOnceMessageV2Extension;
            if (vo?.message) { tmsg = vo.message; break; }
            const wrap = tmsg.ephemeralMessage || tmsg.documentWithCaptionMessage || tmsg.deviceSentMessage;
            if (wrap?.message) { tmsg = wrap.message; continue; }
            break;
        }

        const imgMsg = tmsg.imageMessage;
        const vidMsg = tmsg.videoMessage;
        const audMsg = tmsg.audioMessage;

        if (!imgMsg && !vidMsg && !audMsg) {
            return dm(`❌ No media found in the replied message.${footer}`).catch(() => {});
        }

        const mediaObj  = imgMsg || vidMsg || audMsg;
        const mediaType = imgMsg ? 'imageMessage' : vidMsg ? 'videoMessage' : 'audioMessage';

        if (!mediaObj?.mediaKey) {
            return dm(
                `❌ *Media key missing.*\n` +
                `_The bot must receive the view-once LIVE while running with Android browser identity.\n` +
                `Restart the bot (pairManager fix applied) then ask the sender to send again._${footer}`
            ).catch(() => {});
        }

        // ── Build download target ─────────────────────────────────────────────
        // remoteJid: use the chat the command was run in (most reliable for group/DM)
        // stanzaId: the original view-once message ID
        // participant: sender inside a group (required for group media reupload)
        const remoteJid = msg.key.remoteJid || ctx.from;
        const participant = ctxInfo.participant || ctxInfo.remoteJid?.includes('@s.whatsapp.net')
            ? (ctxInfo.participant || undefined)
            : undefined;

        const target = {
            key    : { remoteJid, id: ctxInfo.stanzaId, participant },
            message: { [mediaType]: mediaObj },
        };

        console.log('[Ghost] downloading', mediaType, '| remoteJid:', remoteJid, '| stanzaId:', ctxInfo.stanzaId);

        // ── Download — primary then stream fallback ───────────────────────────
        let buf;
        try {
            buf = await downloadMediaMessage(
                target, 'buffer', {},
                { logger: silentLogger, reuploadRequest: m => sock.updateMediaMessage(m) }
            );
        } catch (e1) {
            console.warn('[Ghost] downloadMediaMessage failed:', e1.message, '— trying stream');
            try {
                const stream = await downloadContentFromMessage(mediaObj, mediaType.replace('Message', ''));
                const chunks = [];
                for await (const chunk of stream) chunks.push(chunk);
                buf = Buffer.concat(chunks);
            } catch (e2) {
                console.error('[Ghost] stream fallback failed:', e2.message);
                await dm(`❌ *Ghost failed:* ${e2.message}${footer}`).catch(() => {});
                return;
            }
        }

        if (!Buffer.isBuffer(buf) || !buf.length) {
            await dm(`❌ *Ghost failed:* empty buffer.${footer}`).catch(() => {});
            return;
        }

        // ── Send to self DM ───────────────────────────────────────────────────
        try {
            if (imgMsg) {
                await dm({ image: buf, caption: `👻 *ɢʜᴏsᴛ — ᴠɪᴇᴡ-ᴏɴᴄᴇ ʀᴇᴠᴇᴀʟᴇᴅ*${footer}`, mimetype: mediaObj.mimetype || 'image/jpeg' });
            } else if (vidMsg) {
                await dm({ video: buf, caption: `👻 *ɢʜᴏsᴛ — ᴠɪᴇᴡ-ᴏɴᴄᴇ ᴠɪᴅᴇᴏ ʀᴇᴠᴇᴀʟᴇᴅ*${footer}`, mimetype: mediaObj.mimetype || 'video/mp4' });
            } else {
                await dm({ audio: buf, mimetype: mediaObj.mimetype || 'audio/ogg; codecs=opus', ptt: !!mediaObj.ptt });
            }
            console.log('[Ghost] ✅ sent to self DM | type:', mediaType.replace('Message', ''), '| bytes:', buf.length);
        } catch (e) {
            console.error('[Ghost] send error:', e.message);
            await dm(`❌ *Ghost send failed:* ${e.message}${footer}`).catch(() => {});
        }
    },
};
