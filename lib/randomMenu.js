// language: JavaScript, file: lib/randomMenu.js
'use strict';

/**
 * renderRandomMenu — picks a random skin from the pool, renders it, sends audio.
 *
 * Pool excludes: pain, abyss, default, madara-menu-pack.
 * If pool is EMPTY → renders pain directly (avoids circular loop with sendStock).
 * If pain also fails → throws (caller handles it).
 *
 * Audio is sent ONLY here. Never call maybeSendMenuAudio from outside after this.
 *
 * Used by:
 *   - handler.js  → madara_menu_random button
 *   - menu.js     → NOT called here anymore; menu.js uses design engine directly
 */

const fs   = require('fs');
const path = require('path');

const MENU_AUDIO = path.join(process.cwd(), 'assets', 'menu_audio.mp3');

async function maybeSendMenuAudio(sock, from) {
    if (!fs.existsSync(MENU_AUDIO)) return;
    try {
        await sock.sendMessage(from, {
            audio   : fs.readFileSync(MENU_AUDIO),
            mimetype: 'audio/mpeg',
            ptt     : false,
        });
    } catch (e) {
        console.log('[randomMenu] audio send failed:', e.message);
    }
}

function isPickable(id) {
    const n = String(id || '').toLowerCase();
    return Boolean(n)
        && n !== 'abyss'
        && n !== 'pain'
        && n !== 'default'
        && n !== 'madara-menu-pack';
}

function buildPool() {
    const menuEngine = require('./menuEngine');
    let pool = [];
    try { pool = (menuEngine.listDesigns() || []).filter(isPickable); } catch (_) {}

    if (!pool.length) {
        try {
            const pack = require('../assets/designs/madara-menu-pack.js');
            if (Array.isArray(pack.DESIGNS)) pool = pack.DESIGNS.filter(isPickable);
        } catch (_) {}
    }
    return pool;
}

async function renderRandomMenu(sock, msg, ctx) {
    const menuEngine = require('./menuEngine');
    const pool = buildPool();
    const shuffled = [...new Set(pool)].sort(() => Math.random() - 0.5);

    // Try up to 3 random skins from the pool
    for (const pick of shuffled.slice(0, 3)) {
        try {
            await menuEngine.render(sock, msg, [], pick, ctx);
            // No audio after random skin — random skins may have image+text+buttons combo
            // that WA drops silently when audio is added in the same burst.
            return;
        } catch (e) {
            console.error('[randomMenu] skin failed:', pick, e.message);
        }
    }

    // Pool empty OR all random skins failed → render pain directly.
    // Pain is a location card with embedded image — WA handles audio separately fine.
    // DO NOT call sendStock() — that creates a circular loop.
    console.log('[randomMenu] pool empty or all failed → pain fallback');
    await menuEngine.render(sock, msg, [], 'pain', ctx);
    await maybeSendMenuAudio(sock, ctx.from);
}

module.exports = { renderRandomMenu };

