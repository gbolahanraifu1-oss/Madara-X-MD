'use strict';
/*
 * commands/utility/vv.js — View-once reveal | MADARA X-MD
 *
 * HOW IT WORKS (two-part system):
 *
 *   PART 1 — Auto-capture (captureViewOnce, called from pairManager messages.upsert):
 *     Downloads the buffer immediately while media keys are still valid.
 *     Stored in global.__vvCache keyed by message ID.
 *     REQUIRES the socket to be using an ANDROID browser identity, not macOS/Chrome/Ubuntu.
 *     WA sends view-once stubs to web clients — nothing to download if browser is wrong.
 *
 *   PART 2 — Command (.vv / .viewonce / .vo / .rvo):
 *     Looks up stanzaId in __vvCache first.
 *     Falls back to vv-store message object + re-download.
 *     Falls back to phone resend (25s wait).
 *
 * Place at: commands/utility/vv.js
 */

const { downloadViewOnceMedia, unwrapViewOnce } = require('../../lib/vv-media');
const { getStoredMessage }                       = require('../../lib/vv-store');
const { downloadContentFromMessage, downloadMediaMessage } = require('@itsliaaa/baileys');
const pino = require('pino');

const silentLogger = pino({ level: 'silent' });

// ── Global buffer cache ───────────────────────────────────────────────────────
// Keyed by message ID → { type, buf, mimetype, ptt, sender }
if (!global.__vvCache) global.__vvCache = new Map();
const vvCache = global.__vvCache;
const VV_CACHE_LIMIT = 200;

// ── Unwrap view-once layers to find the media ─────────────────────────────────
function extractViewOnce(message) {
    if (!message) return null;
    let cur = message;
    for (let i = 0; i < 8 && cur; i++) {
        const vo = cur.viewOnceMessageV2 || cur.viewOnceMessage || cur.viewOnceMessageV2Extension;
        if (vo?.message) { cur = vo.message; break; }
        const wrap = cur.ephemeralMessage || cur.documentWithCaptionMessage || cur.editedMessage || cur.deviceSentMessage;
        if (wrap?.message) { cur = wrap.message; continue; }
        break;
    }
    // Check all three types
    for (const type of ['image', 'video', 'audio']) {
        const media = cur?.[`${type}Message`];
        if (media?.mediaKey) return { type, media, cur };
    }
    // Also check inside viewOnceMessageV2 directly
    const voMsg = message.viewOnceMessageV2?.message || message.viewOnceMessage?.message || message.viewOnceMessageV2Extension?.message;
    if (voMsg) {
        for (const type of ['image', 'video', 'audio']) {
            const media = voMsg[`${type}Message`];
            if (media?.mediaKey) return { type, media, cur: voMsg };
        }
    }
    return null;
}

// ── Auto-capture: call from pairManager BEFORE handleMessage ──────────────────
async function captureViewOnce(sock, rawMsg) {
    try {
        const id = rawMsg?.key?.id;
        if (!id || rawMsg.key.fromMe) return;
        if (vvCache.has(id)) return;

        const vo = extractViewOnce(rawMsg.message);
        if (!vo) return;
        // No mediaKey = stub (web client browser) = nothing to download
        if (!vo.media?.mediaKey) {
            console.warn(`[VV-CACHE] stub received for ${id} — bot may be using wrong browser identity (need Android)`);
            return;
        }

        let buf;
        try {
            buf = await downloadMediaMessage(
                { key: rawMsg.key, message: { [`${vo.type}Message`]: vo.media } },
                'buffer', {},
                { logger: silentLogger, reuploadRequest: m => sock.updateMediaMessage(m) }
            );
        } catch (_) {
            try {
                const stream = await downloadContentFromMessage(vo.media, vo.type);
                const chunks = [];
                for await (const chunk of stream) chunks.push(chunk);
                buf = Buffer.concat(chunks);
            } catch (e2) {
                console.error('[VV-CACHE] download failed:', e2?.message);
                return;
            }
        }

        if (!Buffer.isBuffer(buf) || !buf.length) return;

        if (vvCache.size >= VV_CACHE_LIMIT) vvCache.delete(vvCache.keys().next().value);
        vvCache.set(id, {
            type    : vo.type,
            buf,
            mimetype: vo.media.mimetype || (vo.type === 'image' ? 'image/jpeg' : vo.type === 'video' ? 'video/mp4' : 'audio/ogg; codecs=opus'),
            ptt     : !!vo.media.ptt,
            sender  : rawMsg.key.participant || rawMsg.key.remoteJid,
        });
        console.log(`[VV-CACHE] stored ${vo.type} | id=${id} | size=${buf.length}`);
    } catch (e) {
        console.error('[VV-CACHE] capture error:', e?.message);
    }
}

// ── Phone resend fallback ─────────────────────────────────────────────────────
function askPhone(sock, key) {
    return new Promise((resolve) => {
        if (typeof sock.requestPlaceholderResend !== 'function') return resolve(null);
        let timer;
        const done = (v) => { clearTimeout(timer); sock.ev.off('messages.upsert', on); resolve(v); };
        const on = ({ messages }) => {
            for (const m of messages || []) {
                if (m.key?.id !== key.id) continue;
                const vo = extractViewOnce(m.message);
                if (vo?.media?.mediaKey) return done({ vo, msg: m });
            }
        };
        timer = setTimeout(() => done(null), 25000);
        sock.ev.on('messages.upsert', on);
        Promise.resolve(
            sock.requestPlaceholderResend({
                remoteJid : key.remoteJid,
                id        : key.id,
                fromMe    : false,
                ...(key.participant ? { participant: key.participant } : {}),
            })
        ).catch(() => done(null));
    });
}

// ── Command ───────────────────────────────────────────────────────────────────
module.exports = {
    name     : 'vv',
    aliases  : ['viewonce', 'vo', 'rvo'],
    category : 'utility',
    desc     : 'Reveal a view-once photo, video or voice note',
    usage    : '.vv (reply to a view-once message)',
    ownerOnly: true,

    captureViewOnce, // exported so pairManager can import and call it

    async execute(sock, msg, args, ctx) {
        const s   = ctx.settings || {};
        const footer = s.FOOTER || '';

        const ctxInfo = Object.values(msg.message || {})
            .find(v => v && typeof v === 'object' && v.contextInfo?.stanzaId)?.contextInfo;

        if (!ctxInfo?.stanzaId) {
            return ctx.reply(`❌ Reply to a *view-once* photo, video or voice note to reveal it.${footer}`);
        }

        await ctx.react('👁️');

        const stanzaId = ctxInfo.stanzaId;
        const key = {
            remoteJid : msg.key.remoteJid || ctx.from,
            id        : stanzaId,
            ...(ctxInfo.participant ? { participant: ctxInfo.participant } : {}),
        };

        // ── Attempt 1: buffer cache ──────────────────────────────────────────
        let cached = vvCache.get(stanzaId);
        if (cached) {
            console.log('[VV] cache hit for', stanzaId);
        }

        // ── Attempt 2: vv-store message object + re-download ─────────────────
        if (!cached) {
            const storedMsg = getStoredMessage(sock, key);
            if (storedMsg) {
                const u = unwrapViewOnce(storedMsg);
                if (u?.type && u?.media?.mediaKey) {
                    try {
                        const buf = await downloadViewOnceMedia(sock, key, u);
                        if (Buffer.isBuffer(buf) && buf.length) {
                            cached = {
                                type    : u.type,
                                buf,
                                mimetype: u.media.mimetype,
                                ptt     : !!u.media.ptt,
                                sender  : key.participant || key.remoteJid,
                            };
                            console.log('[VV] vv-store fallback succeeded:', u.type, buf.length, 'bytes');
                        }
                    } catch (e) {
                        console.error('[VV] vv-store download failed:', e?.message);
                    }
                }
            }
        }

        // ── Attempt 3: quoted message copy ───────────────────────────────────
        if (!cached && ctxInfo.quotedMessage) {
            const u = unwrapViewOnce(ctxInfo.quotedMessage);
            if (u?.type && u?.media?.mediaKey) {
                try {
                    const buf = await downloadViewOnceMedia(sock, key, u);
                    if (Buffer.isBuffer(buf) && buf.length) {
                        cached = {
                            type    : u.type,
                            buf,
                            mimetype: u.media.mimetype,
                            ptt     : !!u.media.ptt,
                            sender  : key.participant || key.remoteJid,
                        };
                        console.log('[VV] quoted message fallback succeeded:', u.type);
                    }
                } catch (e) {
                    console.error('[VV] quoted download failed:', e?.message);
                }
            }
        }

        // ── Attempt 4: phone resend ──────────────────────────────────────────
        if (!cached) {
            await ctx.reply(`⏳ Not in cache — requesting from sender's phone, please wait…${footer}`);
            const back = await askPhone(sock, key);
            if (back) {
                try {
                    const { vo, msg: resentMsg } = back;
                    const buf = await downloadViewOnceMedia(sock, resentMsg.key, vo);
                    if (Buffer.isBuffer(buf) && buf.length) {
                        cached = {
                            type    : vo.type,
                            buf,
                            mimetype: vo.media.mimetype,
                            ptt     : !!vo.media.ptt,
                            sender  : key.participant || key.remoteJid,
                        };
                        console.log('[VV] phone resend succeeded:', vo.type, buf.length, 'bytes');
                    }
                } catch (e) {
                    console.error('[VV] resend download failed:', e?.message);
                }
            }
        }

        // ── All attempts failed ───────────────────────────────────────────────
        if (!cached) {
            await ctx.react('❌');
            return ctx.reply(
                `⊘ *Could not retrieve the view-once media.*\n\n` +
                `_The bot must see the view-once arrive live to capture it. ` +
                `Also make sure the bot is running with Android browser identity — ` +
                `macOS/Chrome/Ubuntu clients receive stubs with no media data._${footer}`
            );
        }

        // ── Send ──────────────────────────────────────────────────────────────
        try {
            const senderNum = String(cached.sender || ctxInfo.participant || '').split('@')[0].split(':')[0];
            const caption   = `👁️ *View-Once Unveiled*\n*From:* @${senderNum}${footer}`;

            if (cached.type === 'image') {
                await sock.sendMessage(ctx.from, { image: cached.buf, caption, mimetype: cached.mimetype || 'image/jpeg' }, { quoted: msg });
            } else if (cached.type === 'video') {
                await sock.sendMessage(ctx.from, { video: cached.buf, caption, mimetype: cached.mimetype || 'video/mp4' }, { quoted: msg });
            } else {
                await sock.sendMessage(ctx.from, { audio: cached.buf, mimetype: cached.mimetype || 'audio/ogg; codecs=opus', ptt: !!cached.ptt }, { quoted: msg });
            }

            vvCache.delete(stanzaId);
            await ctx.react('✅');
            console.log('[VV] revealed to', ctx.from, '| type:', cached.type);
        } catch (err) {
            await ctx.react('❌');
            ctx.reply(`❌ Failed to forward view-once: ${err?.message || err}${footer}`);
        }
    },
};
