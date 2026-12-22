// language: JavaScript, file: commands/group/addmetaai.js
'use strict';

const META_AI_BOT_JID = '867051314767696@bot';
const META_AI_BOT_PN  = '867051314767696@s.whatsapp.net';

function getRawSock(sock) {
    try { if (sock && sock._raw) return sock._raw; } catch {}
    return sock;
}

async function addMetaAI(sock, groupJid) {
    const raw = getRawSock(sock);

    // 1. Fork's dedicated AI-group helper if available
    if (typeof raw.aiGroupAddBot === 'function') {
        try {
            return await raw.aiGroupAddBot(groupJid, META_AI_BOT_JID.replace('@bot', ''));
        } catch (e) {
            console.warn('[addmetaai] aiGroupAddBot failed:', e.message);
        }
    }

    // 2. Raw w:g2 IQ query with @bot JID (then PN fallback)
    if (typeof raw.query === 'function') {
        for (const botJid of [META_AI_BOT_JID, META_AI_BOT_PN]) {
            try {
                const response = await raw.query({
                    tag: 'iq',
                    attrs: {
                        type: 'set',
                        xmlns: 'w:g2',
                        to: groupJid,
                    },
                    content: [{
                        tag: 'add',
                        attrs: {},
                        content: [{
                            tag: 'participant',
                            attrs: { jid: botJid },
                        }],
                    }],
                });

                const addNode = Array.isArray(response?.content)
                    ? response.content.find(node => node?.tag === 'add')
                    : null;
                const participant = Array.isArray(addNode?.content)
                    ? addNode.content.find(node => node?.tag === 'participant')
                    : null;
                const error = participant?.attrs?.error;

                if (!error || String(error) === '200') {
                    return [{ status: String(error || '200'), jid: botJid }];
                }
                console.warn(`[addmetaai] ${botJid} rejected with code ${error}`);
            } catch (e) {
                console.warn(`[addmetaai] query ${botJid} failed:`, e.message);
            }
        }
    }

    // 3. Fallback to groupParticipantsUpdate
    if (typeof raw.groupParticipantsUpdate === 'function') {
        try {
            const res = await raw.groupParticipantsUpdate(groupJid, [META_AI_BOT_JID], 'add');
            return [{ status: '200', jid: META_AI_BOT_JID, raw: res }];
        } catch (e) {
            console.warn('[addmetaai] groupParticipantsUpdate failed:', e.message);
        }
    }

    throw new Error('This socket does not support Meta AI group operations.');
}

module.exports = {
    name: 'addmetaai',
    aliases: ['metaai', 'addai', 'inviteai'],
    description: 'Add Meta AI to the current WhatsApp group',
    category: 'group',
    groupOnly: true,
    adminOnly: true,
    usage: '.addmetaai',

    async execute(sockOrBag, msgArg, argsArg, ctxArg) {
        let sock = sockOrBag, msg = msgArg, args = argsArg || [], ctx = ctxArg;

        if (sockOrBag && sockOrBag.sock && !msgArg) {
            const bag = sockOrBag;
            sock = bag.sock;
            msg = bag.msg;
            args = bag.args || [];
            ctx = bag;
        }

        const from = ctx?.from || ctx?.chat || msg?.key?.remoteJid;
        const isGroup = ctx?.isGroup != null ? ctx.isGroup : String(from || '').endsWith('@g.us');
        const isAdmin = ctx?.isAdmin === true || ctx?.isSenderAdmin === true;

        const reply = ctx?.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });

        if (!isGroup) return reply('👥 This command can only be used inside a group.');
        if (!isAdmin) return reply('🛡️ Only group admins can add Meta AI.');

        await reply('⏳ Adding Meta AI to this group…');
        try {
            const result = await addMetaAI(sock, from);
            const failed = Array.isArray(result) && result.find(item => String(item?.status) !== '200');
            if (failed) {
                return reply(
                    `❌ WhatsApp rejected the request (code ${failed.status}). ` +
                    `Meta AI may not be available for this account or region.`
                );
            }
            return reply(
                '✅ *Meta AI add request sent.*\n\n' +
                'If WhatsApp supports Meta AI groups on this account, it should now appear in the participant list.\n' +
                'You can then mention Meta AI in the group to use it.'
            );
        } catch (error) {
            console.error('[addmetaai]', error);
            return reply(
                '❌ *Could not add Meta AI.*\n\n' +
                `${error.message}\n\n` +
                'The feature depends on WhatsApp account/region availability and the installed Baileys fork.'
            );
        }
    },

    addMetaAI,
    META_AI_BOT_JID,
};