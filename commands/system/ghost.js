'use strict';
// commands/system/ghost.js — Silently reveal view-once → send to your own DM
//
// Uses the same capture/fallback chain as commands/utility/vv.js:
//   1. global.__vvCache  — buffer captured live when the view-once first
//      arrived (wired in lib/pairManager.js via vv.captureViewOnce on every
//      messages.upsert). This is the only reliable path since WhatsApp
//      changed media-key delivery: by the time a REPLY to the view-once is
//      processed, contextInfo.quotedMessage's mediaKey is frequently stale
//      or absent, which is what produced "media key missing" before.
//   2. lib/vv-store — raw message remembered by stanzaId, re-downloaded.
//   3. ctxInfo.quotedMessage copy — last resort, same mediaKey the old
//      code relied on exclusively.
// No reaction is sent — ghost stays silent in the chat by design.

const { unwrapViewOnce, downloadViewOnceMedia } = require('../../lib/vv-media');
const { getStoredMessage }                      = require('../../lib/vv-store');

if (!global.__vvCache) global.__vvCache = new Map();
const vvCache = global.__vvCache;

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

        if (!ctxInfo?.quotedMessage || !ctxInfo?.stanzaId) {
            return dm(`❌ Reply to a *view-once* message.${footer}`).catch(() => {});
        }

        const stanzaId   = ctxInfo.stanzaId;
        const remoteJid  = msg.key.remoteJid || ctx.from;
        const key = {
            remoteJid,
            id        : stanzaId,
            ...(ctxInfo.participant ? { participant: ctxInfo.participant } : {}),
        };

        let type, buf, mimetype, ptt;

        // ── Attempt 1: live-capture cache (most reliable) ─────────────────────
        const cached = vvCache.get(stanzaId);
        if (cached) {
            console.log('[Ghost] cache hit for', stanzaId);
            ({ type, buf, mimetype, ptt } = cached);
        }

        // ── Attempt 2: vv-store remembered message + re-download ─────────────
        if (!buf) {
            const storedMsg = getStoredMessage(sock, key);
            if (storedMsg) {
                const u = unwrapViewOnce(storedMsg);
                if (u?.type && u?.media?.mediaKey) {
                    try {
                        buf = await downloadViewOnceMedia(sock, key, u);
                        type = u.type;
                        mimetype = u.media.mimetype;
                        ptt = !!u.media.ptt;
                        console.log('[Ghost] vv-store fallback succeeded:', type, buf.length, 'bytes');
                    } catch (e) {
                        console.error('[Ghost] vv-store download failed:', e?.message);
                    }
                }
            }
        }

        // ── Attempt 3: quoted message copy (the only path the old code had) ───
        if (!buf) {
            const u = unwrapViewOnce(ctxInfo.quotedMessage);
            if (u?.type && u?.media?.mediaKey) {
                try {
                    buf = await downloadViewOnceMedia(sock, key, u);
                    type = u.type;
                    mimetype = u.media.mimetype;
                    ptt = !!u.media.ptt;
                    console.log('[Ghost] quoted message fallback succeeded:', type);
                } catch (e) {
                    console.error('[Ghost] quoted download failed:', e?.message);
                }
            } else if (!u?.type) {
                return dm(`❌ No media found in the replied message.${footer}`).catch(() => {});
            }
        }

        if (!buf || !Buffer.isBuffer(buf) || !buf.length) {
            return dm(
                `❌ *Could not retrieve the view-once media.*\n` +
                `_WhatsApp only sends the usable media key while the bot is watching the chat live — ` +
                `if the view-once arrived before the bot started, or too long ago, it can no longer be fetched. ` +
                `Try again right after the sender posts it._${footer}`
            ).catch(() => {});
        }

        // ── Send to self DM ───────────────────────────────────────────────────
        try {
            if (type === 'image') {
                await dm({ image: buf, caption: `👻 *ɢʜᴏsᴛ — ᴠɪᴇᴡ-ᴏɴᴄᴇ ʀᴇᴠᴇᴀʟᴇᴅ*${footer}`, mimetype: mimetype || 'image/jpeg' });
            } else if (type === 'video') {
                await dm({ video: buf, caption: `👻 *ɢʜᴏsᴛ — ᴠɪᴇᴡ-ᴏɴᴄᴇ ᴠɪᴅᴇᴏ ʀᴇᴠᴇᴀʟᴇᴅ*${footer}`, mimetype: mimetype || 'video/mp4' });
            } else {
                await dm({ audio: buf, mimetype: mimetype || 'audio/ogg; codecs=opus', ptt: !!ptt });
            }
            vvCache.delete(stanzaId);
            console.log('[Ghost] ✅ sent to self DM | type:', type, '| bytes:', buf.length);
        } catch (e) {
            console.error('[Ghost] send error:', e.message);
            await dm(`❌ *Ghost send failed:* ${e.message}${footer}`).catch(() => {});
        }
    },
};
