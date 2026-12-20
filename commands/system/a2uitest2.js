// language: JavaScript, file: commands/system/a2uitest.js
'use strict';

let a2ui = null;
try { a2ui = require('../../lib/a2ui'); } catch (_) {}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// Use root Column directly for components that Card rejects.
// Tones limited to positive / neutral.
// Keep required properties from the reference payload.
function buildTests() {
    const t = [];

    // ── v1 fixes ──
    t.push({
        name: 'Callout (v1)', catalog: 1,
        content: [
            { id: 'root', component: 'Column', children: ['c1', 'c2'] },
            { id: 'c1', component: 'Callout', text: 'Positive callout', tone: 'positive' },
            { id: 'c2', component: 'Callout', text: 'Neutral callout', tone: 'neutral' }
        ],
        fallback: 'Callout FAILED'
    });

    t.push({
        name: 'ProgressBar (v1)', catalog: 1,
        content: [
            { id: 'root', component: 'Column', children: ['p1', 'p2'] },
            { id: 'p1', component: 'ProgressBar', label: 'Progress', value: 72, max: 100 },
            { id: 'p2', component: 'ProgressBar', label: 'Second', value: 30, max: 100 }
        ],
        fallback: 'ProgressBar FAILED'
    });

    t.push({
        name: 'Slider (v1)', catalog: 1,
        model: { level: 60 },
        content: [
            { id: 'root', component: 'Column', children: ['slider'] },
            { id: 'slider', component: 'Slider', value: { '@path': '/level' }, label: 'Level', min: 0, max: 100, steps: 10 }
        ],
        fallback: 'Slider FAILED'
    });

    t.push({
        name: 'TextField (v1)', catalog: 1,
        model: { quantity: 42 },
        content: [
            { id: 'root', component: 'Column', children: ['amount'] },
            { id: 'amount', component: 'TextField', value: { '@path': '/quantity' }, variant: 'number', label: 'Quantity' }
        ],
        fallback: 'TextField FAILED'
    });

    t.push({
        name: 'ChoicePicker (v1)', catalog: 1,
        model: { mode: ['test'] },
        content: [
            { id: 'root', component: 'Column', children: ['picker'] },
            {
                id: 'picker', component: 'ChoicePicker',
                value: { '@path': '/mode' },
                label: 'Mode',
                variant: 'mutuallyExclusive',
                displayStyle: 'chips',
                options: [{ label: 'Test', value: 'test' }, { label: 'Status', value: 'status' }]
            }
        ],
        fallback: 'ChoicePicker FAILED'
    });

    t.push({
        name: 'Button (v1)', catalog: 1,
        content: [
            { id: 'root', component: 'Column', children: ['button', 'button_label'] },
            {
                id: 'button', component: 'Button',
                variant: 'primary',
                child: 'button_label',
                action: { event: { name: 'sendPrompt', context: { prompt: { '@call': 'formatString', args: { value: 'Button pressed' } } } } }
            },
            { id: 'button_label', component: 'Text', text: 'Test' }
        ],
        fallback: 'Button FAILED'
    });

    t.push({
        name: 'Map (v1)', catalog: 1,
        content: [
            { id: 'root', component: 'Column', children: ['map'] },
            {
                id: 'map', component: 'Map',
                places: [{ name: 'Berlin', latitude: 52.52, longitude: 13.405 }],
                height: 'short'
            }
        ],
        fallback: 'Map FAILED'
    });

    t.push({
        name: 'Image (v1)', catalog: 1,
        content: [
            { id: 'root', component: 'Column', children: ['img'] },
            {
                id: 'img', component: 'Image',
                url: 'https://picsum.photos/300/200',
                description: 'Test image',
                fit: 'contain',
                variant: 'mediumFeature'
            }
        ],
        fallback: 'Image FAILED'
    });

    t.push({
        name: 'Diagram (v1)', catalog: 1,
        content: [
            { id: 'root', component: 'Column', children: ['diag'] },
            {
                id: 'diag', component: 'Diagram',
                source: 'pie\n"Blue" : 60\n"Green" : 40',
                description: 'Blue 60, green 40',
                svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><rect x="20" y="35" width="120" height="50" fill="#2563eb"/><rect x="140" y="35" width="80" height="50" fill="#059669"/></svg>'
            }
        ],
        fallback: 'Diagram FAILED'
    });

    // ── v4 fix: no Card wrapper around QuizQuestion ──
    t.push({
        name: 'QuizQuestion (v4)', catalog: 4,
        model: { guess: [] },
        content: [
            { id: 'root', component: 'Column', children: ['question'] },
            {
                id: 'question', component: 'QuizQuestion',
                value: { '@path': '/guess' },
                question: 'What is 2 + 2?',
                options: [{ label: 'Three', value: 'three' }, { label: 'Four', value: 'four' }],
                answer: 'four',
                explanation: 'Two pairs make four.'
            }
        ],
        fallback: 'QuizQuestion FAILED'
    });

    // ── v5 fixes: direct in Column, no Card ──
    t.push({
        name: 'Drawing (v5)', catalog: 5,
        content: [
            { id: 'root', component: 'Column', children: ['drawing'] },
            {
                id: 'drawing', component: 'Drawing',
                width: 240, height: 120, description: 'Two shapes',
                shapes: [
                    { type: 'rect', x: 20, y: 20, w: 80, h: 80, fill: 'blue' },
                    { type: 'circle', cx: 170, cy: 60, r: 36, fill: 'green' }
                ]
            }
        ],
        fallback: 'Drawing FAILED'
    });

    t.push({
        name: 'Stepper (v5)', catalog: 5,
        model: { pieces: 3 },
        content: [
            { id: 'root', component: 'Column', children: ['count'] },
            {
                id: 'count', component: 'Stepper',
                value: { '@path': '/pieces' },
                label: 'Pieces', min: 0, max: 10, step: 1
            }
        ],
        fallback: 'Stepper FAILED'
    });

    return t;
}

module.exports = {
    name: 'a2uitest2',
    aliases: ['testa2ui', 'uijson', 'a2ui'],
    category: 'system',
    desc: 'Retest previously failing A2UI components',
    usage: '.a2uitest',
    ownerOnly: true,

    async execute(sock, msg, args, ctx) {
        const from = ctx?.from || msg.key.remoteJid;
        const reply = ctx?.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });

        if (!a2ui || typeof a2ui.buildSurface !== 'function' || typeof a2ui.sendA2UI !== 'function') {
            return reply('❌ lib/a2ui.js not loaded.');
        }

        const tests = buildTests();
        const started = await reply(`🧪 Retesting ${tests.length} failed A2UI components...`).catch(() => null);

        const results = [];
        for (let i = 0; i < tests.length; i++) {
            const t = tests[i];
            const sections = [a2ui.buildSurface({
                name: t.name,
                catalog: t.catalog,
                content: t.content,
                model: t.model || {},
                fallback: t.fallback
            })];

            try {
                const sent = await a2ui.sendA2UI(sock, from, sections, { quoted: msg });
                results.push(`${sent ? '✅' : '❌'} ${t.name} (v${t.catalog})`);
            } catch (e) {
                results.push(`❌ ${t.name} (v${t.catalog}) — ${e.message.slice(0, 50)}`);
            }
            await sleep(900);
        }

        await reply(`📊 *Retest Results*\n${results.join('\n')}`);
    }
};