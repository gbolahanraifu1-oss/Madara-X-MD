'use strict';
const path = require('path');
const fs = require('fs');
const { menuBox } = require('../../lib/menuBox');
const sessionTheme = require('../../lib/sessionTheme');
const { generateWAMessageFromContent, proto } = require('@itsliaaa/baileys');

const _pending = new Map();

// ── Theme picker, shown before a code is generated ──────────────────────
// Reuses the same preselection mechanism as the web/Telegram pairing flows
// (lib/sessionTheme.setPreselected) so pairManager.js's connect-time logic
// applies it silently and sends the confirmation DM exactly the same way,
// whichever surface the preselection came from.
const THEME_LABELS = {
    madara: '🔴 Madara',
    naruto: '🟠 Naruto',
    akatsuki: '☁️ Akatsuki',
    sharingan: '👁️ Sharingan',
    itachi: '⚫ Itachi',
};

async function sendThemePicker(sock, msg, ctx, phone) {
    const s = ctx.settings;
    const buttons = sessionTheme.list().map(name => ({
        name: 'quick_reply',
        buttonParamsJson: JSON.stringify({
            display_text: THEME_LABELS[name] || name,
            id: `madara_pairtheme_${phone}_${name}`,
        }),
    }));
    buttons.push({
        name: 'quick_reply',
        buttonParamsJson: JSON.stringify({
            display_text: '⏭️ Skip — decide later',
            id: `madara_pairtheme_${phone}_skip`,
        }),
    });

    const pickMsg = generateWAMessageFromContent(ctx.from, {
        viewOnceMessage: {
            message: {
                interactiveMessage: proto.Message.InteractiveMessage.create({
                    body: proto.Message.InteractiveMessage.Body.create({
                        text: `🎨 *ᴘɪᴄᴋ ᴀ ᴛʜᴇᴍᴇ ғᴏʀ +${phone}*\n\nIt activates automatically once pairing succeeds — no extra setup. You can always switch later with \`${s.prefix}theme\`.`,
                    }),
                    footer: proto.Message.InteractiveMessage.Footer.create({ text: `© Powered by ${s.botName}` }),
                    header: proto.Message.InteractiveMessage.Header.create({
                        title: `🎨 ʙᴏᴛ ᴛʜᴇᴍᴇ`,
                        subtitle: `MADARA X-MD`,
                        hasMediaAttachment: false,
                    }),
                    nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({ buttons }),
                }),
            },
        },
    }, { quoted: msg });

    await sock.relayMessage(ctx.from, pickMsg.message, { messageId: pickMsg.key.id });
}

// ── Actual pairing — shared by the direct command path (theme skipped /
// no theme flow needed) and the button-click path (theme already chosen
// and preselected by handleThemePairButton below). ─────────────────────
async function runPairing(sock, msg, ctx, raw) {
        const { startSession, getPairingCode, activeSessions, SESSIONS_ROOT, hasRegisteredCredentials } = require('../../lib/pairManager');
        const s = ctx.settings;

        if (_pending.has(raw)) {
            return ctx.reply(`⏳ Already generating code for *+${raw}*...` + s.FOOTER);
        }

        const hadSession = Boolean(
            activeSessions.get(raw)?.sock ||
            (typeof hasRegisteredCredentials === 'function' && hasRegisteredCredentials(raw)) ||
            fs.existsSync(path.join(SESSIONS_ROOT, raw))
        );

        _pending.set(raw, true);
        await ctx.react('⏳');

        let timeoutHandle;
        try {
            const newSock = await startSession(raw, null, true);
            if (!newSock) throw new Error('Could not start session');

            const code = await Promise.race([
                getPairingCode(newSock, raw, 'custom'),
                new Promise((_, rej) => {
                    timeoutHandle = setTimeout(() => rej(new Error('Timeout 70s')), 70_000);
                }),
            ]);

            clearTimeout(timeoutHandle);
            _pending.delete(raw);
            await ctx.react('✅');

            const cleanCode = String(code).replace(/[^a-z0-9]/gi, '').toUpperCase();
            const codeOnlyMsg = cleanCode.match(/.{1,4}/g)?.join('-') || cleanCode;

            const clearedNote = hadSession
                ? `\n♻️ _Previous session for +${raw} was cleared — new code below._\n`
                : '';

            const pairText = `❤️ *_ᴘᴀɪʀɪɴɢ ᴄᴏᴅᴇ ғᴏʀ @${ctx.sender.split('@')[0]}_* ❤️
╭═══〘 𝑴𝑨𝑫𝑨𝑹𝑨 𝑿-𝑴𝑫 〙═⊷❍
┃✰│CODE: *${codeOnlyMsg}*
┃✰│EXPIRES: 60s
╰──────────────────
${clearedNote}
1. Open WhatsApp > Settings > Linked Devices
2. Tap "Link a Device"
3. Tap "Link with phone number"
4. Paste the code above

_Tap button below to copy instantly_`;

            const pairMsg = generateWAMessageFromContent(ctx.from, {
                viewOnceMessage: {
                    message: {
                        interactiveMessage: proto.Message.InteractiveMessage.create({
                            body: proto.Message.InteractiveMessage.Body.create({ text: pairText }),
                            footer: proto.Message.InteractiveMessage.Footer.create({ text: `© Powered by ${s.botName}` }),
                            header: proto.Message.InteractiveMessage.Header.create({
                                title: `🔑 ᴘᴀɪʀɪɴɢ ᴄᴏᴅᴇ`,
                                subtitle: `MADARA X-MD`,
                                hasMediaAttachment: false,
                            }),
                            nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
                                buttons: [
                                    {
                                        name: 'cta_copy',
                                        buttonParamsJson: JSON.stringify({
                                            display_text: '📋 Copy Code',
                                            id: 'copy_pair',
                                            copy_code: cleanCode,
                                        }),
                                    },
                                    {
                                        name: 'quick_reply',
                                        buttonParamsJson: JSON.stringify({
                                            display_text: '⚡ Bot Uptime',
                                            id: 'madara_ping',
                                        }),
                                    },
                                ],
                            }),
                        }),
                    },
                },
            }, { quoted: msg });

            await sock.relayMessage(ctx.from, pairMsg.message, { messageId: pairMsg.key.id });
        } catch (err) {
            clearTimeout(timeoutHandle);
            _pending.delete(raw);
            await ctx.react('❌');
            return ctx.reply(`❌ *Pairing failed for +${raw}*\n📋 ${err.message}` + s.FOOTER);
        }
}

// ── Button-click entry point, called from lib/handler.js when a
// madara_pairtheme_<phone>_<name|skip> button is pressed. Stores the
// preselection (unless skipped) then runs the same pairing logic.
async function handleThemePairButton(sock, msg, ctx, selectedId) {
    const rest = selectedId.slice('madara_pairtheme_'.length);
    const lastUnderscore = rest.lastIndexOf('_');
    if (lastUnderscore < 0) return false;

    const phone  = rest.slice(0, lastUnderscore);
    const choice = rest.slice(lastUnderscore + 1);
    if (!phone) return false;

    if (choice !== 'skip') {
        if (!sessionTheme.list().includes(choice)) return false;
        sessionTheme.setPreselected(phone, choice);
        await ctx.reply(`✅ Theme set to *${THEME_LABELS[choice] || choice}* for *+${phone}*.` + (ctx.settings?.FOOTER || ''));
    }

    await runPairing(sock, msg, ctx, phone);
    return true;
}

module.exports = {
    name: 'pair',
    aliases: ['addbot', 'linkbot', 'pairbot', 'paircmd'],
    category: 'system',
    desc: 'Pair your WhatsApp number to MADARA X-MD',
    usage: '.pair <phone>',
    waitReact: false,
    handleThemePairButton,

    async execute(sock, msg, args, ctx) {
        const s = ctx.settings;

        const allowedGroup = (s.pairGroupJid || '').trim();
        if (allowedGroup && (!ctx.isGroup || ctx.from !== allowedGroup)) {
            return ctx.reply(menuBox('💣', s.botName, [`❌ Use this inside the *official group*.`, ``, `📌 ${s.channelLink || ''}`, ``, `Then: \`${s.prefix}pair <your number>\``]) + s.FOOTER);
        }

        const maintenance = require('../../lib/maintenance');
        if (maintenance.isOn() && !ctx.isOwner) {
            return ctx.reply(menuBox('🚧', s.botName, [`Pairing disabled for maintenance.`, ...(maintenance.reason()? [`*Reason:* ${maintenance.reason()}`] : [])]) + s.FOOTER);
        }

        const { resolveLid } = require('../../lib/context');
        const rawSenderNum = ctx.sender ? ctx.sender.split('@')[0].replace(/[^0-9]/g, '') : '';
        const senderNumber = resolveLid(rawSenderNum);
        const raw = (args[0] || '').replace(/[^0-9]/g, '') || senderNumber;

        if (!raw || raw.length < 7) {
            return ctx.reply(`❌ Invalid number. Use: \`${s.prefix}pair 2348012345678\`` + s.FOOTER);
        }
        if (_pending.has(raw)) {
            return ctx.reply(`⏳ Already generating code for *+${raw}*...` + s.FOOTER);
        }

        return sendThemePicker(sock, msg, ctx, raw);
    },
};