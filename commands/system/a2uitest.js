// language: JavaScript, file: commands/system/a2uitest.js
'use strict';

let a2ui = null;
try { a2ui = require('../../lib/a2ui'); } catch (_) {}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// ── each test: { name, catalog, content, model?, palette?, fallback } ──
function buildTests() {
    const t = [];

    // ── catalog 1 ──
    t.push({
        name: 'Text', catalog: 1,
        content: [
            { id: 'root', component: 'Card', child: 'title' },
            { id: 'title', component: 'Text', text: 'Text · h2', variant: 'h2' }
        ],
        fallback: 'Text failed'
    });

    t.push({
        name: 'Column+Row', catalog: 1,
        content: [
            { id: 'root', component: 'Card', child: 'col' },
            { id: 'col', component: 'Column', children: ['r1', 'r2'] },
            { id: 'r1', component: 'Row', justify: 'spaceBetween', children: ['k1', 'v1'] },
            { id: 'k1', component: 'Text', text: 'Left' },
            { id: 'v1', component: 'Text', text: 'Right' },
            { id: 'r2', component: 'Row', justify: 'spaceBetween', children: ['k2', 'v2'] },
            { id: 'k2', component: 'Text', text: 'Left2' },
            { id: 'v2', component: 'Text', text: 'Right2' }
        ],
        fallback: 'Column+Row failed'
    });

    t.push({
        name: 'Divider', catalog: 1,
        content: [
            { id: 'root', component: 'Card', child: 'col' },
            { id: 'col', component: 'Column', children: ['a', 'd', 'b'] },
            { id: 'a', component: 'Text', text: 'Above' },
            { id: 'd', component: 'Divider', axis: 'horizontal' },
            { id: 'b', component: 'Text', text: 'Below' }
        ],
        fallback: 'Divider failed'
    });

    t.push({
        name: 'Callout', catalog: 1,
        content: [
            { id: 'root', component: 'Card', child: 'col' },
            { id: 'col', component: 'Column', children: ['c1', 'c2', 'c3'] },
            { id: 'c1', component: 'Callout', text: 'Positive callout', tone: 'positive' },
            { id: 'c2', component: 'Callout', text: 'Neutral callout', tone: 'neutral' },
            { id: 'c3', component: 'Callout', text: 'Warning callout', tone: 'warning' }
        ],
        fallback: 'Callout failed'
    });

    t.push({
        name: 'ProgressBar', catalog: 1,
        content: [
            { id: 'root', component: 'Card', child: 'col' },
            { id: 'col', component: 'Column', children: ['p1', 'p2'] },
            { id: 'p1', component: 'ProgressBar', label: 'Progress 72%', value: 72, max: 100 },
            { id: 'p2', component: 'ProgressBar', label: 'Progress 30%', value: 30, max: 100 }
        ],
        fallback: 'ProgressBar failed'
    });

    t.push({
        name: 'Slider', catalog: 1,
        model: { level: 60 },
        content: [
            { id: 'root', component: 'Card', child: 'col' },
            { id: 'col', component: 'Column', children: ['s'] },
            { id: 's', component: 'Slider', value: { '@path': '/level' }, label: 'Level', min: 0, max: 100, steps: 10 }
        ],
        fallback: 'Slider failed'
    });

    t.push({
        name: 'CheckBox', catalog: 1,
        model: { isOn: true },
        content: [
            { id: 'root', component: 'Card', child: 'col' },
            { id: 'col', component: 'Column', children: ['b', 'n'] },
            { id: 'b', component: 'CheckBox', value: { '@path': '/isOn' }, label: 'Show details' },
            { id: 'n', component: 'Text', text: 'Details visible', visible: { '@path': '/isOn' } }
        ],
        fallback: 'CheckBox failed'
    });

    t.push({
        name: 'TextField', catalog: 1,
        model: { quantity: 42 },
        content: [
            { id: 'root', component: 'Card', child: 'col' },
            { id: 'col', component: 'Column', children: ['tf'] },
            { id: 'tf', component: 'TextField', value: { '@path': '/quantity' }, variant: 'number', label: 'Quantity' }
        ],
        fallback: 'TextField failed'
    });

    t.push({
        name: 'ChoicePicker', catalog: 1,
        model: { mode: ['test'] },
        content: [
            { id: 'root', component: 'Card', child: 'col' },
            { id: 'col', component: 'Column', children: ['cp'] },
            {
                id: 'cp', component: 'ChoicePicker',
                value: { '@path': '/mode' },
                label: 'Mode',
                variant: 'mutuallyExclusive',
                displayStyle: 'chips',
                options: [{ label: 'Test', value: 'test' }, { label: 'Status', value: 'status' }]
            }
        ],
        fallback: 'ChoicePicker failed'
    });

    t.push({
        name: 'Button', catalog: 1,
        content: [
            { id: 'root', component: 'Card', child: 'col' },
            { id: 'col', component: 'Column', children: ['btn', 'lbl'] },
            {
                id: 'btn', component: 'Button',
                variant: 'primary',
                child: 'lbl',
                action: { event: { name: 'sendPrompt', context: { prompt: { '@call': 'formatString', args: { value: 'Button pressed' } } } } }
            },
            { id: 'lbl', component: 'Text', text: 'Press me' }
        ],
        fallback: 'Button failed'
    });

    t.push({
        name: 'Tabs', catalog: 1,
        content: [
            { id: 'root', component: 'Card', child: 'col' },
            { id: 'col', component: 'Column', children: ['title', 'tabs'] },
            { id: 'title', component: 'Text', text: 'Tabs', variant: 'h3' },
            {
                id: 'tabs', component: 'Tabs',
                tabs: [
                    { title: 'One', child: 'one' },
                    { title: 'Two', child: 'two' }
                ]
            },
            { id: 'one', component: 'Text', text: 'First panel' },
            { id: 'two', component: 'Text', text: 'Second panel' }
        ],
        fallback: 'Tabs failed'
    });

    t.push({
        name: 'Icon', catalog: 1,
        content: [
            { id: 'root', component: 'Card', child: 'col' },
            { id: 'col', component: 'Column', children: ['ic', 'tx'] },
            { id: 'ic', component: 'Icon', name: 'star' },
            { id: 'tx', component: 'Text', text: 'Icon above' }
        ],
        fallback: 'Icon failed'
    });

    t.push({
        name: 'Map', catalog: 1,
        content: [
            { id: 'root', component: 'Card', child: 'col' },
            { id: 'col', component: 'Column', children: ['m', 't'] },
            {
                id: 'm', component: 'Map',
                places: [{ name: 'Berlin', latitude: 52.52, longitude: 13.405 }],
                height: 'short'
            },
            { id: 't', component: 'Text', text: 'Berlin' }
        ],
        fallback: 'Map failed'
    });

    t.push({
        name: 'Image', catalog: 1,
        content: [
            { id: 'root', component: 'Card', child: 'col' },
            { id: 'col', component: 'Column', children: ['im', 'tx'] },
            {
                id: 'im', component: 'Image',
                url: 'https://picsum.photos/300/200',
                description: 'Test image',
                fit: 'cover'
            },
            { id: 'tx', component: 'Text', text: 'Image above' }
        ],
        fallback: 'Image failed'
    });

    // ── catalog 4 ──
    t.push({
        name: 'Flashcard (v4)', catalog: 4,
        content: [
            { id: 'root', component: 'Card', child: 'fc' },
            { id: 'fc', component: 'Flashcard', front: 'Capital of France?', back: 'Paris' }
        ],
        fallback: 'Flashcard failed'
    });

    t.push({
        name: 'QuizQuestion (v4)', catalog: 4,
        model: { guess: [] },
        content: [
            { id: 'root', component: 'Card', child: 'q' },
            {
                id: 'q', component: 'QuizQuestion',
                value: { '@path': '/guess' },
                question: 'What is 2 + 2?',
                options: [{ label: 'Three', value: 'three' }, { label: 'Four', value: 'four' }],
                answer: 'four',
                explanation: 'Two pairs make four.'
            }
        ],
        fallback: 'QuizQuestion failed'
    });

    // ── catalog 5 ──
    t.push({
        name: 'Header (v5)', catalog: 5,
        content: [
            { id: 'root', component: 'Column', children: ['head', 'body'] },
            { id: 'head', component: 'Header', title: 'Header', subtitle: 'Subtitle' },
            { id: 'body', component: 'Text', text: 'Body below header' }
        ],
        fallback: 'Header failed'
    });

    t.push({
        name: 'Footer (v5)', catalog: 5,
        content: [
            { id: 'root', component: 'Column', children: ['body', 'foot'] },
            { id: 'body', component: 'Text', text: 'Body above footer' },
            { id: 'foot', component: 'Footer', text: 'Footer text' }
        ],
        fallback: 'Footer failed'
    });

    t.push({
        name: 'List (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'List',
                items: [{ title: 'Editor', caption: 'Ready' }, { title: 'Studio', caption: 'Idle' }],
                density: 'regular', dividers: true
            }
        ],
        fallback: 'List failed'
    });

    t.push({
        name: 'Stats (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'Stats',
                items: [{ label: 'Runs', value: '42' }, { label: 'Success', value: '98%' }],
                layout: 'grid'
            }
        ],
        fallback: 'Stats failed'
    });

    t.push({
        name: 'Bars (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'Bars',
                items: [{ label: 'Alpha', value: 8, max: 10 }, { label: 'Beta', value: 5, max: 10 }],
                style: 'thick'
            }
        ],
        fallback: 'Bars failed'
    });

    t.push({
        name: 'Rings (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'Rings',
                items: [{ label: 'Read', value: 6, max: 10 }, { label: 'Write', value: 8, max: 10 }]
            }
        ],
        fallback: 'Rings failed'
    });

    t.push({
        name: 'Table (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'Table',
                columns: ['Plan', 'Seats'],
                rows: [{ cells: ['Basic', '1'] }, { cells: ['Team', '5'] }],
                layout: 'even'
            }
        ],
        fallback: 'Table failed'
    });

    t.push({
        name: 'Timeline (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'Timeline',
                items: [
                    { title: 'Started', time: '09:00', state: 'done' },
                    { title: 'Running', time: '10:00', state: 'current' },
                    { title: 'Finish', time: '11:00', state: 'upcoming' }
                ],
                marker: 'dot'
            }
        ],
        fallback: 'Timeline failed'
    });

    t.push({
        name: 'Chart (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'Chart',
                kind: 'line',
                labels: ['Mon', 'Tue', 'Wed'],
                series: [{ name: 'Tasks', values: [3, 8, 6] }]
            }
        ],
        fallback: 'Chart failed'
    });

    t.push({
        name: 'Radar (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'Radar',
                axes: ['Speed', 'Power', 'Range'],
                series: [{ name: 'Alpha', values: [8, 6, 9] }],
                max: 10
            }
        ],
        fallback: 'Radar failed'
    });

    t.push({
        name: 'Calendar (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'Calendar',
                year: 2026, month: 12, today: 16, firstDay: 'monday',
                days: [{ day: 16, dots: 1, highlighted: true }]
            }
        ],
        fallback: 'Calendar failed'
    });

    t.push({
        name: 'Message (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'Message',
                sender: 'Studio', body: 'The new drawing is ready.', subject: 'Preview'
            }
        ],
        fallback: 'Message failed'
    });

    t.push({
        name: 'Receipt (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'Receipt',
                lines: [
                    { label: 'Pen', amount: '2.00', kind: 'item' },
                    { label: 'Paper', amount: '3.00', kind: 'item' },
                    { label: 'Total', amount: '5.00', kind: 'total' }
                ]
            }
        ],
        fallback: 'Receipt failed'
    });

    t.push({
        name: 'Pick (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'Pick',
                title: 'Blue pen', caption: 'Fine tip', reason: 'Works well for sketching'
            }
        ],
        fallback: 'Pick failed'
    });

    t.push({
        name: 'Hero (v5)', catalog: 5,
        content: [
            { id: 'root', component: 'Hero', value: '98', unit: '%', label: 'Uptime' }
        ],
        fallback: 'Hero failed'
    });

    t.push({
        name: 'Section (v5)', catalog: 5,
        content: [
            { id: 'root', component: 'Column', children: ['title', 'grp'] },
            { id: 'title', component: 'Text', text: 'Section', variant: 'h3' },
            { id: 'grp', component: 'Section', title: 'System', children: ['in'] },
            { id: 'in', component: 'Text', text: 'Ready' }
        ],
        fallback: 'Section failed'
    });

    t.push({
        name: 'Stepper (v5)', catalog: 5,
        model: { pieces: 3 },
        content: [
            {
                id: 'root', component: 'Stepper',
                value: { '@path': '/pieces' },
                label: 'Pieces', min: 0, max: 10, step: 1
            }
        ],
        fallback: 'Stepper failed'
    });

    t.push({
        name: 'Checklist (v5)', catalog: 5,
        model: { paint: true, line: false },
        content: [
            {
                id: 'root', component: 'Checklist',
                items: [
                    { label: 'Select color', value: { '@path': '/paint' } },
                    { label: 'Draw line', value: { '@path': '/line' } }
                ],
                style: 'check', layout: 'stacked'
            }
        ],
        fallback: 'Checklist failed'
    });

    t.push({
        name: 'Drawing (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'Drawing',
                width: 240, height: 120, description: 'Two shapes',
                shapes: [
                    { type: 'rect', x: 20, y: 20, w: 80, h: 80, fill: 'blue' },
                    { type: 'circle', cx: 170, cy: 60, r: 36, fill: 'green' }
                ]
            }
        ],
        fallback: 'Drawing failed'
    });

    t.push({
        name: 'Scale (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'Scale',
                label: 'Level', value: 65, min: 0, style: 'mono',
                zones: [{ label: 'Low', to: 40 }, { label: 'Mid', to: 70 }, { label: 'High', to: 100 }]
            }
        ],
        fallback: 'Scale failed'
    });

    t.push({
        name: 'Breakdown (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'Breakdown',
                parts: [{ label: 'Work', value: 65 }, { label: 'Rest', value: 35 }],
                legend: true
            }
        ],
        fallback: 'Breakdown failed'
    });

    t.push({
        name: 'Ranges (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'Ranges',
                items: [
                    { label: 'Monday', low: 8, high: 16, current: 12 },
                    { label: 'Tuesday', low: 10, high: 20, current: 14 }
                ],
                unit: '°C', style: 'temperature'
            }
        ],
        fallback: 'Ranges failed'
    });

    t.push({
        name: 'Ranking (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'Ranking',
                items: [{ label: 'Alpha', value: 95, text: '95' }, { label: 'Beta', value: 80, text: '80' }],
                max: 100
            }
        ],
        fallback: 'Ranking failed'
    });

    t.push({
        name: 'Matchup (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'Matchup',
                left: { name: 'Blue', value: '3' },
                right: { name: 'Green', value: '2' },
                status: 'Final'
            }
        ],
        fallback: 'Matchup failed'
    });

    t.push({
        name: 'Versus (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'Versus',
                left: { name: 'Blue' },
                right: { name: 'Green' },
                rows: [{ label: 'Points', left: '8', right: '6', leftValue: 8, rightValue: 6, winner: 'left' }]
            }
        ],
        fallback: 'Versus failed'
    });

    t.push({
        name: 'Journey (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'Journey',
                legs: [{ mode: 'train', from: { code: 'BER', time: '08:15' }, to: { code: 'HAM', time: '10:15' } }]
            }
        ],
        fallback: 'Journey failed'
    });

    t.push({
        name: 'SleepStages (v5)', catalog: 5,
        content: [
            {
                id: 'root', component: 'SleepStages',
                start: '22:00', end: '23:00',
                stages: [{ stage: 'light', minutes: 20 }, { stage: 'deep', minutes: 30 }, { stage: 'rem', minutes: 10 }]
            }
        ],
        fallback: 'SleepStages failed'
    });

    t.push({
        name: 'Diagram (v1)', catalog: 1,
        content: [
            {
                id: 'root', component: 'Diagram',
                source: 'pie\n"Blue" : 60\n"Green" : 40',
                description: 'Blue 60, green 40',
                svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><rect x="20" y="35" width="120" height="50" fill="#2563eb"/><rect x="140" y="35" width="80" height="50" fill="#059669"/></svg>'
            }
        ],
        fallback: 'Diagram failed'
    });

    return t;
}

module.exports = {
    name: 'a2uitest',
    aliases: ['testa2ui', 'uijson', 'a2ui'],
    category: 'system',
    desc: 'Isolate every A2UI component to see which render / fail',
    usage: '.a2uitest [filter]',
    ownerOnly: true,

    async execute(sock, msg, args, ctx) {
        const from = ctx?.from || msg.key.remoteJid;
        const reply = ctx?.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });

        if (!a2ui || typeof a2ui.buildSurface !== 'function' || typeof a2ui.sendA2UI !== 'function') {
            return reply('❌ lib/a2ui.js not loaded — check require path.');
        }

        const filter = String(args?.[0] || '').toLowerCase();
        let tests = buildTests();

        if (filter) {
            tests = tests.filter(t => t.name.toLowerCase().includes(filter) || String(t.catalog) === filter);
        }

        if (!tests.length) {
            return reply(`❌ No A2UI tests matched "${filter}".`);
        }

        const started = await reply(`🧪 Running ${tests.length} A2UI surface test(s)...`).catch(() => null);

        const results = [];
        for (let i = 0; i < tests.length; i++) {
            const t = tests[i];
            const sections = [a2ui.buildSurface({
                name: t.name,
                catalog: t.catalog,
                content: t.content,
                model: t.model || {},
                palette: t.palette || null,
                fallback: t.fallback || `FAILED · ${t.name}`
            })];

            try {
                const sent = await a2ui.sendA2UI(sock, from, sections, { quoted: msg });
                results.push(`${sent ? '✅' : '❌'} #${i + 1} ${t.name} (v${t.catalog})`);
            } catch (e) {
                results.push(`❌ #${i + 1} ${t.name} (v${t.catalog}) — ${e.message.slice(0, 60)}`);
            }
            await sleep(900);
        }

        await reply(
            `📊 *A2UI Test Results*\n` +
            `Total: ${tests.length}\n` +
            `──\n` +
            results.join('\n')
        );
    }
};