// language: JavaScript, file: commands/system/a2uiremain.js
'use strict';

let a2ui = null;
try { a2ui = require('../../lib/a2ui'); } catch (_) {}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function wrap(name, comp) {
    return [
        { id: 'root', component: 'Card', child: 'main' },
        { id: 'main', component: 'Column', children: ['title', 'div', comp.id, 'callout'] },
        { id: 'title', component: 'Text', text: name, variant: 'h2' },
        { id: 'div', component: 'Divider', axis: 'horizontal' },
        comp,
        { id: 'callout', component: 'Callout', text: name, tone: 'positive' }
    ];
}

function buildRemaining() {
    return [
        {
            name: 'Slider (v1)', catalog: 1, model: { level: 60 },
            content: wrap('Slider Test', {
                id: 'slider', component: 'Slider',
                value: { '@path': '/level' }, label: 'Level',
                min: 0, max: 100, steps: 10
            })
        },
        {
            name: 'TextField (v1)', catalog: 1, model: { quantity: 42 },
            content: wrap('TextField Test', {
                id: 'amount', component: 'TextField',
                value: { '@path': '/quantity' }, variant: 'number', label: 'Quantity'
            })
        },
        {
            name: 'ChoicePicker (v1)', catalog: 1, model: { mode: ['test'] },
            content: wrap('ChoicePicker Test', {
                id: 'picker', component: 'ChoicePicker',
                value: { '@path': '/mode' }, label: 'Mode',
                variant: 'mutuallyExclusive', displayStyle: 'chips',
                options: [
                    { label: 'Test', value: 'test' },
                    { label: 'Status', value: 'status' }
                ]
            })
        },
        {
            name: 'Button (v1)', catalog: 1, model: {},
            content: [
                { id: 'root', component: 'Card', child: 'main' },
                { id: 'main', component: 'Column', children: ['title', 'div', 'button', 'button_label', 'callout'] },
                { id: 'title', component: 'Text', text: 'Button Test', variant: 'h2' },
                { id: 'div', component: 'Divider', axis: 'horizontal' },
                {
                    id: 'button', component: 'Button',
                    variant: 'primary',
                    child: 'button_label',
                    action: {
                        event: {
                            name: 'sendPrompt',
                            context: {
                                prompt: {
                                    '@call': 'formatString',
                                    args: { value: 'Button pressed' }
                                }
                            }
                        }
                    }
                },
                { id: 'button_label', component: 'Text', text: 'Test' },
                { id: 'callout', component: 'Callout', text: 'Button Test', tone: 'positive' }
            ]
        },
        {
            name: 'Map (v1)', catalog: 1, model: {},
            content: wrap('Map Test', {
                id: 'map', component: 'Map',
                places: [{ name: 'Berlin', latitude: 52.52, longitude: 13.405 }],
                height: 'short'
            })
        },
        {
            name: 'Diagram (v1)', catalog: 1, model: {},
            content: wrap('Diagram Test', {
                id: 'diag', component: 'Diagram',
                source: 'pie\n"Blue" : 60\n"Green" : 40',
                description: 'Blue 60, green 40',
                svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><rect x="20" y="35" width="120" height="50" fill="#2563eb"/><rect x="140" y="35" width="80" height="50" fill="#059669"/></svg>'
            })
        },
        {
            name: 'Drawing (v5)', catalog: 5, model: {},
            content: wrap('Drawing Test', {
                id: 'drawing', component: 'Drawing',
                width: 240, height: 120, description: 'Two shapes',
                shapes: [
                    { type: 'rect', x: 20, y: 20, w: 80, h: 80, fill: 'blue' },
                    { type: 'circle', cx: 170, cy: 60, r: 36, fill: 'green' }
                ]
            })
        },
        {
            name: 'Stepper (v5)', catalog: 5, model: { pieces: 3 },
            content: wrap('Stepper Test', {
                id: 'count', component: 'Stepper',
                value: { '@path': '/pieces' }, label: 'Pieces',
                min: 0, max: 10, step: 1
            })
        }
    ];
}

module.exports = {
    name: 'a2uiremain',
    aliases: ['a2uiremaining', 'a2ui8'],
    category: 'system',
    desc: 'Retest remaining 8 failed A2UI components individually',
    usage: '.a2uiremain [name]',
    ownerOnly: true,

    async execute(sock, msg, args, ctx) {
        const from = ctx?.from || msg.key.remoteJid;
        const reply = ctx?.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });

        if (!a2ui?.buildSurface || !a2ui?.sendA2UI) {
            return reply('❌ lib/a2ui.js not loaded.');
        }

        const filter = String(args?.[0] || '').toLowerCase();
        let tests = buildRemaining();
        if (filter) tests = tests.filter(t => t.name.toLowerCase().includes(filter));
        if (!tests.length) return reply(`❌ No match for "${filter}"`);

        await reply(`🧪 Testing ${tests.length} component(s) one by one — watch which render vs show fallback...`).catch(() => null);

        const results = [];
        for (const t of tests) {
            const sections = [
                a2ui.buildSurface({
                    name: t.name,
                    catalog: t.catalog,
                    content: t.content,
                    model: t.model || {},
                    fallback: `❌ FALLBACK · ${t.name}`
                })
            ];

            try {
                const sent = await a2ui.sendA2UI(sock, from, sections, { quoted: msg });
                results.push(`${sent ? '✅ sent' : '❌ failed'} · ${t.name}`);
            } catch (e) {
                results.push(`❌ error · ${t.name} — ${e.message.slice(0, 50)}`);
            }
            await sleep(1800);
        }

        await reply(`📊 *Remaining A2UI Retest*\n` + results.join('\n'));
    }
};