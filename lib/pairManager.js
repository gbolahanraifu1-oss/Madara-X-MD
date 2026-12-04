// ╔══════════════════════════════════════════════════════╗
// ║   MADARA X-MD — Pair Manager (STABLE + RE-PAIR)    ║
// ╚══════════════════════════════════════════════════════╝

'use strict';

const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    fetchLatestBaileysVersion,
    makeCacheableSignalKeyStore,
    Browsers,
    isJidBroadcast,
} = require('@itsliaaa/baileys');

const pino = require('pino');
const fs = require('fs');
const path = require('path');
const settings = require('../settings');
const sessionTheme = require('./sessionTheme');

const DEBUG_PAIRING = true;
function debugPairing(phone, ...args) {
    if (DEBUG_PAIRING) console.log(`[pairing:${phone}]`, ...args);
}

const _NOISE = ['Decrypted message with closed session', 'recv window', 'noise', 'setting recv window'];
const _cLog = console.log; const _cWarn = console.warn;
console.log = (...a) => { const s = a.join(' '); if (_NOISE.some(p => s.includes(p))) return; _cLog(...a); };
console.warn = (...a) => { const s = a.join(' '); if (_NOISE.some(p => s.includes(p))) return; _cWarn(...a); };

const activeSessions = new Map();
const _sessionStarts = new Map();

const SESSIONS_ROOT = path.join(process.cwd(), 'sessions');
if (!fs.existsSync(SESSIONS_ROOT)) fs.mkdirSync(SESSIONS_ROOT, { recursive: true });

function hasRegisteredCredentials(phone) {
    try {
        const file = path.join(SESSIONS_ROOT, String(phone || ''), 'creds.json');
        return JSON.parse(fs.readFileSync(file, 'utf8')).registered === true;
    } catch {
        return false;
    }
}

let _baileysVersion = null;
async function getBaileysVersion() {
    if (_baileysVersion) return _baileysVersion;
    try {
        const { version } = await fetchLatestBaileysVersion();
        _baileysVersion = version;
        return version;
    } catch {
        _baileysVersion = [2, 3000, 1023223821];
        return _baileysVersion;
    }
}

function formatPairingCode(code) {
    const clean = String(code || '').replace(/[^a-z0-9]/gi, '').toUpperCase();
    return clean.match(/.{1,4}/g)?.join('-') || clean;
}

function getPairingCode(sock, phone, mode = 'normal') {
    return new Promise((resolve, reject) => {
        const TIMEOUT_MS = 65_000;
        let settled = false;
        const pairingMode = String(mode || 'normal').toLowerCase();
        const customCode = String(settings.pairingCode || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();

        if (!['normal', 'custom'].includes(pairingMode)) {
            reject(new Error('Pairing mode must be normal or custom.'));
            return;
        }
        if (pairingMode === 'custom' && !/^[A-Z0-9]{8}$/.test(customCode)) {
            reject(new Error('PAIRING_CODE must be exactly 8 letters or numbers.'));
            return;
        }

        sock._pairingInProgress = true;

        const settle = (err, code) => {
            if (settled) return;
            settled = true;
            if (err) sock._pairingInProgress = false;
            clearTimeout(timer);
            if (err) reject(err);
            else resolve(code);
        };

        const timer = setTimeout(() => {
            settle(new Error('Timed out — WhatsApp did not send a code in 65s.'));
        }, TIMEOUT_MS);

        setTimeout(() => {
            const pairingRequest = pairingMode === 'custom'
                ? sock.requestPairingCode(phone, customCode)
                : sock.requestPairingCode(phone);

            pairingRequest
                .then(c => {
                    if (!c) return settle(new Error('WhatsApp returned an empty code.'));
                    settle(null, formatPairingCode(c));
                })
                .catch(e => settle(e));
        }, 1500);
    });
}

async function clearSession(phone) {
    const session = activeSessions.get(phone);
    if (session) {
        if (session.reconnectTimer) clearTimeout(session.reconnectTimer);
        if (session.sock?._presenceInterval) clearInterval(session.sock._presenceInterval);
        try { session.sock?.end?.(); } catch {}
    }
    activeSessions.delete(phone);
    _sessionStarts.delete(phone);
    const sessionDir = path.join(SESSIONS_ROOT, phone);
    try { fs.rmSync(sessionDir, { recursive: true, force: true }); } catch {}
    return true;
}

async function startSession(phone, tgChatId = null, forceNew = false) {
    const existing = activeSessions.get(phone);
    const alreadyRegistered = hasRegisteredCredentials(phone) || existing?.registered === true;

    // 1. Fully registered session → just reuse (unless forceNew)
    if (!forceNew && existing?.sock && alreadyRegistered && !existing.sock._pairingInProgress) {
        return existing.sock;
    }

    // 2. Incomplete / abandoned pairing → clear so user can request a fresh code
    if (!forceNew && existing && (!alreadyRegistered || existing.sock?._pairingInProgress)) {
        console.log(`[${phone}] Incomplete or abandoned pairing — clearing for fresh code`);
        await clearSession(phone);
        await new Promise(r => setTimeout(r, 600));
    }

    // 3. Explicit force new
    if (forceNew) {
        console.log(`[${phone}] Force new requested — clearing old session`);
        await clearSession(phone);
        await new Promise(r => setTimeout(r, 800));
    }

    // Prevent double start
    const inFlight = _sessionStarts.get(phone);
    if (inFlight && !forceNew) return inFlight;

    const promise = _createSession(phone, tgChatId);
    _sessionStarts.set(phone, promise);
    try {
        return await promise;
    } finally {
        if (_sessionStarts.get(phone) === promise) _sessionStarts.delete(phone);
    }
}

function unwrapMessage(msg) {
    if (!msg || !msg.message) return msg;
    let m = msg.message;
    let depth = 0;
    while (depth < 6) {
        if (m.deviceSentMessage?.message) { m = m.deviceSentMessage.message; depth++; continue; }
        if (m.ephemeralMessage?.message) { m = m.ephemeralMessage.message; depth++; continue; }
        if (m.viewOnceMessage?.message) { m = m.viewOnceMessage.message; depth++; continue; }
        if (m.viewOnceMessageV2?.message) { m = m.viewOnceMessageV2.message; depth++; continue; }
        if (m.documentWithCaptionMessage?.message) { m = m.documentWithCaptionMessage.message; depth++; continue; }
        break;
    }
    msg.message = m;
    return msg;
}

async function _createSession(phone, tgChatId = null) {
    const sessionDir = path.join(SESSIONS_ROOT, phone);
    fs.mkdirSync(sessionDir, { recursive: true });

    let { state, saveCreds } = await useMultiFileAuthState(sessionDir);
    const version = await getBaileysVersion();

    // ── Browser identity ────────────────────────────────────────────────────────
    // IMPORTANT: WA sends view-once STUBS (empty shells with no mediaKey) to any
    // client it identifies as a web/desktop browser (macOS Safari, Chrome, Ubuntu).
    // Once the session is registered (creds.registered === true) we must present
    // as Android so WA delivers full media content, including view-once messages.
    //
    // During the initial pairing flow (not yet registered) we keep a neutral
    // fingerprint — Android works for pairing too, but keeping it consistent with
    // prior behavior avoids any risk of WA rejecting the pairing handshake.
    // ────────────────────────────────────────────────────────────────────────────
    const isRegistered = Boolean(state.creds?.registered);
    const browserFingerprint = isRegistered
        ? Browsers.android('Chrome')     // ← full media delivery (view-once works)
        : Browsers.macOS('Safari');      // ← during pairing only (safe handshake)

    console.log(`[${phone}] Browser: ${isRegistered ? 'Android/Chrome (registered)' : 'macOS/Safari (pairing)'}`);

    const sock = makeWASocket({
        version,
        logger: pino({ level: 'silent' }),
        browser: browserFingerprint,
        auth: {
            creds: state.creds,
            keys: makeCacheableSignalKeyStore(state.keys, pino({ level: 'silent' })),
        },
        syncFullHistory: false,
        markOnlineOnConnect: false,
        connectTimeoutMs: 60000,
        defaultQueryTimeoutMs: 0,
        keepAliveIntervalMs: 15000,
        getMessage: async () => ({ conversation: ' ' }),
    });

    sock._sessionPhone = phone;
    activeSessions.set(phone, {
        sock,
        tgChatId,
        retries: 0,
        connected: false,
        registered: isRegistered
    });

    // VV-STORE: hook message storage so view-once media can be recovered later
    try { require('./vv-store').attachVvStore(sock); } catch (e) { console.error('[vv-store] attach failed:', e.message); }

    const { trackSent } = require('./sentTracker');
    const _origSendMessage = sock.sendMessage.bind(sock);
    sock._sendRawMessage = _origSendMessage;
    sock.sendMessage = async (...args) => {
        if (args[1] && typeof args[1] === 'object') {
            if (typeof args[1].text === 'string') args[1] = { ...args[1], text: sessionTheme.format(phone, args[1].text) };
            if (typeof args[1].caption === 'string') args[1] = { ...args[1], caption: sessionTheme.format(phone, args[1].caption) };
        }
        const result = await _origSendMessage(...args);
        if (result?.key?.id) trackSent(result.key.id);
        return result;
    };

    sock.ev.on('creds.update', saveCreds);

    try {
        const { startMadaraFeatures } = require('./madaraFeatures');
        startMadaraFeatures(sock, settings);
    } catch (e) {
        console.error('[MadaraFeatures] load error:', e.message);
    }

    const contactsFile = path.join(sessionDir, 'contacts.json');
    function saveContacts(list) {
        if (!list?.length) return;
        let existing = {};
        try {
            if (fs.existsSync(contactsFile)) existing = JSON.parse(fs.readFileSync(contactsFile, 'utf8'));
        } catch {}
        const before = Object.keys(existing).length;
        list.forEach(c => {
            if (c?.id && (c.id.endsWith('@s.whatsapp.net') || c.id.endsWith('@lid'))) {
                existing[c.id] = { id: c.id, name: c.notify || c.name || '' };
            }
        });
        if (Object.keys(existing).length > before) {
            fs.writeFileSync(contactsFile, JSON.stringify(existing));
        }
    }

    sock.ev.on('messaging-history.set', ({ contacts, chats }) => {
        if (contacts?.length) saveContacts(contacts);
        if (chats?.length) saveContacts(chats.map(c => ({ id: c.id, name: c.name || '' })));
    });
    sock.ev.on('contacts.set', d => saveContacts(Array.isArray(d) ? d : (d?.contacts || [])));
    sock.ev.on('contacts.upsert', d => saveContacts(Array.isArray(d) ? d : []));
    sock.ev.on('contacts.update', d => saveContacts(Array.isArray(d) ? d : []));

    let { pairingBridge } = (() => {
        try { return require('./telegram'); } catch { return {}; }
    })();

    sock.ev.on('connection.update', async ({ connection, lastDisconnect }) => {
        if (connection === 'open') {
            const current = activeSessions.get(phone);
            if (!current || current.sock !== sock) return;

            const session = current;
            sock._pairingInProgress = false;
            if (session.reconnectTimer) clearTimeout(session.reconnectTimer);
            session.reconnectTimer = null;
            session.retries = 0;
            session.disconnectedSince = null;
            sock._connectedAt = Math.floor(Date.now() / 1000);

            activeSessions.set(phone, {
                ...session,
                sock,
                tgChatId,
                connected: true,
                registered: true
            });

            // Presence keepalive every 3.5 minutes
            if (sock._presenceInterval) clearInterval(sock._presenceInterval);
            sock._presenceInterval = setInterval(() => {
                if (activeSessions.get(phone)?.sock !== sock) {
                    clearInterval(sock._presenceInterval);
                    return;
                }
                sock.sendPresenceUpdate('available').catch(() => {});
            }, 3.5 * 60 * 1000);

            // Immediate presence on connect
            sock.sendPresenceUpdate('available').catch(() => {});

            const num = String(phone).replace(/[^0-9]/g, '') || sock.user?.id?.split(':')[0]?.split('@')[0] || '';
            const themeJid = `${num}@s.whatsapp.net`;

            if (!sessionTheme.get(phone)) {
                const sendThemePrompt = (attempt = 1) => {
                    if (activeSessions.get(phone)?.sock !== sock || !sock.user) return;
                    sessionTheme.themePrompt({
                        sock,
                        sessionPhone: phone,
                        reply: text => sock.sendMessage(themeJid, { text }),
                    }, { force: attempt > 1 })
                    .then(sent => {
                        if (sent) {
                            console.log(`[${phone}] Theme prompt sent`);
                            return;
                        }
                        if (attempt < 3) {
                            setTimeout(() => sendThemePrompt(attempt + 1), 2500 * attempt);
                        } else {
                            console.error(`[${phone}] Theme prompt failed after ${attempt} attempts`);
                        }
                    })
                    .catch(e => {
                        console.error(`[${phone}] Theme prompt failed:`, e.message);
                        if (attempt < 3) {
                            setTimeout(() => sendThemePrompt(attempt + 1), 2500 * attempt);
                        }
                    });
                };
                setTimeout(() => sendThemePrompt(1), 1200);
            }

            const flagFile = path.join(sessionDir, '.connected');
            if (!fs.existsSync(flagFile)) {
                try { fs.writeFileSync(flagFile, Date.now().toString()); } catch {}
                try {
                    const _jid = themeJid;
                    const _channelCtx = settings.newsletterJid
                        ? {
                            isForwarded: true,
                            forwardingScore: 1,
                            forwardedNewsletterMessageInfo: {
                                newsletterJid: settings.newsletterJid,
                                newsletterName: settings.channelName || settings.botName,
                                serverMessageId: -1
                            }
                        }
                        : {};

                    await sock.sendMessage(_jid, {
                        audio: { url: 'https://files.catbox.moe/t2v01y.mp3' },
                        mimetype: 'audio/mpeg',
                        ptt: true,
                        waveform: [100, 80, 60, 100, 40, 90, 70, 100, 50, 80, 100, 60, 90, 40, 100],
                        fileName: 'wake_up_to_reality',
                        contextInfo: {
                            mentionedJid: [_jid],
                            externalAdReply: {
                                title: '🔴 MADARA UCHIHA SPEAKS...',
                                body: '"Wake up to reality..."',
                                thumbnailUrl: 'https://files.catbox.moe/8324jm.jpg'
                            }
                        }
                    });

                    const _caption = `\`『 💣 \( {settings.botName} 』\`\n*╭───────────────────⊷*\n*┋ ⬡* ✅ Successfully *Paired!*\n*┋ ⬡* 📱 Number: *+ \){num}*\n*┋ ⬡* 🏷️ Version: *v\( {settings.version}*\n*┋ ⬡* ⚡ Prefix: * \){settings.prefix}*\n*┋ ⬡* 👁️ Mode: *\( {settings.publicMode ? 'Public' : 'Private'}*\n*╰───────────────────⊷*\n\n_"Those who cannot acknowledge themselves will eventually fail."_\n— *Madara Uchiha* 🔴\n\nType * \){settings.prefix}menu* to see all commands 🚀\n\n${settings.footer}`;
                    const _imgPath = settings.botImagePath;
                    if (fs.existsSync(_imgPath)) {
                        await sock.sendMessage(_jid, { image: fs.readFileSync(_imgPath), caption: _caption, contextInfo: _channelCtx });
                    } else {
                        await sock.sendMessage(_jid, { image: { url: 'https://files.catbox.moe/8324jm.jpg' }, caption: _caption, contextInfo: _channelCtx });
                    }
                } catch {}
            }

            if (tgChatId) pairingBridge?.markConnected?.(tgChatId, num);
            if (settings.newsletterJid) {
                try {
                    await sock.newsletterFollow(settings.newsletterJid);
                } catch (e) {
                    if (!e.message?.includes('already') && !e.message?.includes('not-found') && !e.message?.includes('400')) {
                        console.log(`[${phone}] Newsletter follow skipped: ${e.message}`);
                    }
                }
            }

        } else if (connection === 'close') {
            // Always clean presence interval
            if (sock._presenceInterval) {
                clearInterval(sock._presenceInterval);
                sock._presenceInterval = null;
            }

            const current = activeSessions.get(phone);
            if (!current || current.sock !== sock) return;
            const session = current;
            const code = lastDisconnect?.error?.output?.statusCode;
            debugPairing(phone, 'close event', { code, message: lastDisconnect?.error?.message });

            // 515 = restart required after pairing — keep creds and reconnect
            if (code === 515) {
                console.log(`[${phone}] 515 restart required — keeping creds, reconnecting`);
                const reconnectTimer = setTimeout(() => {
                    if (!activeSessions.has(phone)) return;
                    startSession(phone, tgChatId).catch(() => {});
                }, 7000);
                session.reconnectTimer = reconnectTimer;
                activeSessions.set(phone, { ...session, sock: null, connected: false });
                return;
            }

            // ONLY real logout deletes the session
            const isRealLogout = code === DisconnectReason.loggedOut || code === 401;

            if (isRealLogout) {
                if (sock._pairingInProgress) {
                    activeSessions.set(phone, { ...session, sock: null, connected: false });
                    if (tgChatId) pairingBridge?.markDisconnected?.(tgChatId, 'Pairing interrupted; session kept');
                    return;
                }
                console.log(`[${phone}] Logged out — cleaning session`);
                activeSessions.delete(phone);
                try { fs.rmSync(sessionDir, { recursive: true, force: true }); } catch {}
                if (tgChatId) pairingBridge?.markLoggedOut?.(tgChatId);
                return;
            }

            // Everything else → reconnect (do NOT delete credentials)
            session.retries = (session.retries || 0) + 1;
            if (!session.disconnectedSince) session.disconnectedSince = Date.now();
            activeSessions.set(phone, { ...session, sock: null, connected: false });

            if (session.retries > 20) {
                session.retries = 0;
                const reconnectTimer = setTimeout(() => {
                    if (!activeSessions.has(phone)) return;
                    const current = activeSessions.get(phone);
                    if (current?.reconnectTimer !== reconnectTimer) return;
                    current.reconnectTimer = null;
                    activeSessions.set(phone, current);
                    startSession(phone, tgChatId).catch(() => {});
                }, 8 * 60 * 1000);
                session.reconnectTimer = reconnectTimer;
                activeSessions.set(phone, { ...session, sock: null, connected: false });
                if (tgChatId) pairingBridge?.markDisconnected?.(tgChatId, 'Max rapid retries — slowing down');
                return;
            }

            const errMsg = lastDisconnect?.error?.message || '';
            const isNetErr = ['ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'ENOTFOUND', 'EFATAL'].some(c => errMsg.includes(c));
            const jitter = Math.random() * 2500;
            const delay = isNetErr
                ? 4000 + jitter
                : Math.floor(Math.min(5000 * Math.pow(1.55, session.retries - 1), 75_000) + jitter);

            console.log(`[${phone}] Reconnecting in ${Math.round(delay / 1000)}s (retries: ${session.retries})`);

            if (session.reconnectTimer) clearTimeout(session.reconnectTimer);
            const reconnectTimer = setTimeout(() => {
                if (!activeSessions.has(phone)) return;
                const current = activeSessions.get(phone);
                if (current?.reconnectTimer !== reconnectTimer) return;
                current.reconnectTimer = null;
                activeSessions.set(phone, current);
                startSession(phone, tgChatId).catch(() => {});
            }, delay);

            session.reconnectTimer = reconnectTimer;
            activeSessions.set(phone, { ...session, sock: null, connected: false });
        }
    });


    sock.ev.on('group.join-request', async (update) => {
        try {
            const { handleJoinRequest } = require('./joinRequests');
            await handleJoinRequest(sock, update);
        } catch {}
    });

    const processed = new Set();
    setInterval(() => {
        if (processed.size > 500) processed.clear();
    }, 3 * 60 * 1000);

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        try {
            for (const rawMsg of messages) {
                try {
                    if (!rawMsg.message || !rawMsg.key?.id) continue;
                    const msg = unwrapMessage(rawMsg);
                    const from = msg.key.remoteJid;

                    if (from === 'status@broadcast') {
                        if (sock._connectedAt && msg.messageTimestamp && msg.messageTimestamp < sock._connectedAt - 10) continue;
                        try {
                            require('./statusManager').handleStatusUpdate(sock, msg, phone);
                        } catch (e) {
                            console.error(`[${phone}] Status handler error:`, e.message);
                        }
                        continue;
                    }

                    const ownNumbers = new Set(
                        [phone, sock.user?.id?.split(':')[0]?.split('@')[0], sock.user?.lid?.split(':')[0]?.split('@')[0]]
                            .filter(Boolean)
                            .map(v => String(v).replace(/[^0-9]/g, ''))
                    );
                    const fromNumber = String(from || '').split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
                    const isSelfChat = ownNumbers.has(fromNumber);

                    if (type !== 'notify' && !(type === 'append' && (msg.key.fromMe || isSelfChat))) continue;
                    if (!from || isJidBroadcast(from)) continue;
                    if (msg.key.id.startsWith('BAE5') && msg.key.id.length === 16) continue;
                    if (processed.has(msg.key.id)) continue;
                    if (sock._connectedAt && msg.messageTimestamp && msg.messageTimestamp < sock._connectedAt - 10) continue;

                    processed.add(msg.key.id);
                    if (processed.size > 1000) {
                        const first = processed.values().next().value;
                        processed.delete(first);
                    }

                    // VV auto-capture: download view-once immediately on arrival
                    // NOTE: works correctly only when browser is Android (registered sessions)
                    try { require('../commands/utility/vv').captureViewOnce(sock, rawMsg); } catch {}

                    const { handleMessage } = require('./handler');
                    handleMessage(sock, msg).catch(e => {
                        if (!e.message?.includes('rate-overlimit') &&
                            !e.message?.includes('not-authorized') &&
                            !e.message?.includes('Connection Closed')) {
                            console.error(`[${phone}] Message error:`, e.message);
                        }
                    });
                } catch (innerErr) {
                    console.error(`[${phone}] Message loop error:`, innerErr.message);
                }
            }
        } catch (outerErr) {
            console.error(`[${phone}] upsert handler error:`, outerErr.message);
        }
    });

    return sock;
}

async function resumeSessions() {
    if (!fs.existsSync(SESSIONS_ROOT)) return;
    const phones = fs.readdirSync(SESSIONS_ROOT)
        .filter(d => fs.existsSync(path.join(SESSIONS_ROOT, d, 'creds.json')));
    if (!phones.length) return;

    console.log(`\n📂 Resuming ${phones.length} session(s): ${phones.join(', ')}\n`);
    for (const phone of phones) {
        try {
            await startSession(phone, null);
        } catch (e) {
            console.error(`[${phone}] Resume error:`, e.message);
        }
        await new Promise(r => setTimeout(r, 2000 + Math.random() * 2000));
    }
}

module.exports = {
    activeSessions,
    startSession,
    clearSession,
    getPairingCode,
    resumeSessions,
    hasRegisteredCredentials,
    SESSIONS_ROOT
};
