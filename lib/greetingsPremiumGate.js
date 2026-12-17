// ╔══════════════════════════════════════════════════════╗
// ║   MADARA X-MD — Welcome/Goodbye Premium Gate           ║
// ║   Master switch controlling whether .welcome/.goodbye  ║
// ║   on/off toggling requires Premium. Single source of   ║
// ║   truth, persisted to disk, shared by the WhatsApp      ║
// ║   commands (lib/madaraFeatures.js) and the Telegram     ║
// ║   admin panel (lib/telegram.js).                        ║
// ╚══════════════════════════════════════════════════════╝

'use strict';

const fs   = require('fs');
const path = require('path');

const DATA_DIR  = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'greetingsPremiumGate.json');

function load() {
    try {
        if (fs.existsSync(DATA_FILE)) {
            const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
            return { enabled: !!raw.enabled };
        }
    } catch (e) {
        console.error('[GreetingsPremiumGate] load error:', e.message);
    }
    return { enabled: false };
}

function persist() {
    try {
        if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
        fs.writeFileSync(DATA_FILE, JSON.stringify({
            enabled:   _state.enabled,
            updatedAt: Date.now(),
        }, null, 2));
    } catch (e) {
        console.error('[GreetingsPremiumGate] save error:', e.message);
    }
}

const _state = load();

module.exports = {
    /**
     * @returns {boolean} whether welcome/goodbye on/off toggling currently
     * requires Premium. When false, any group admin has full control.
     */
    isOn() { return _state.enabled; },

    enable() {
        _state.enabled = true;
        persist();
        return true;
    },

    disable() {
        _state.enabled = false;
        persist();
        return false;
    },

    toggle() {
        if (_state.enabled) return this.disable();
        return this.enable();
    },
};
