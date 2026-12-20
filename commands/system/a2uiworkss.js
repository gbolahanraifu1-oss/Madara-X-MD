// language: JavaScript, file: commands/system/a2uiworks.js
'use strict';

let a2ui = null;
try { a2ui = require('../../lib/a2ui'); } catch (_) {}

function buildAllSections() {
    const sections = [];

    // ── Surface 1: dashboard (verified working components only, NO Image) ──
    sections.push(a2ui.buildSurface({
        name: 'MADARA X-MD · Dashboard',
        catalog: 1,
        content: [
            { id: 'root', component: 'Card', child: 'main' },
            {
                id: 'main', component: 'Column',
                children: ['title', 'div', 'r1', 'r2', 'r3', 'prog', 'callout']
            },
            { id: 'title', component: 'Text', text: '卍 MADARA X-MD', variant: 'h2' },
            { id: 'div', component: 'Divider', axis: 'horizontal' },

            { id: 'r1', component: 'Row', justify: 'spaceBetween', children: ['k1', 'v1'] },
            { id: 'k1', component: 'Text', text: 'Status' },
            { id: 'v1', component: 'Text', text: 'Online' },

            { id: 'r2', component: 'Row', justify: 'spaceBetween', children: ['k2', 'v2'] },
            { id: 'k2', component: 'Text', text: 'Engine' },
            { id: 'v2', component: 'Text', text: 'A2UI v1' },

            { id: 'r3', component: 'Row', justify: 'spaceBetween', children: ['k3', 'v3'] },
            { id: 'k3', component: 'Text', text: 'Mode' },
            { id: 'v3', component: 'Text', text: 'Normal' },

            { id: 'prog', component: 'ProgressBar', label: 'Heap usage', value: 72, max: 100 },
            { id: 'callout', component: 'Callout', text: 'All systems online', tone: 'positive' }
        ],
        fallback: 'MADARA X-MD Dashboard · Online · Heap 72%'
    }));

    // ── Surface 2: Image alone (exact sample props, isolated) ──
    sections.push(a2ui.buildSurface({
        name: 'Image',
        catalog: 1,
        content: [
            { id: 'root', component: 'Column', children: ['img'] },
            {
                id: 'img',
                component: 'Image',
                url: 'https://picsum.photos/600/300',
                description: 'Test image',
                fit: 'contain',
                variant: 'mediumFeature'
            }
        ],
        fallback: 'IMAGE FALLBACK (Image component rejected)'
    }));

    // ── Surface 3: Quiz (catalog 4, proven working) ──
    sections.push(a2ui.buildSurface({
        name: 'Quiz',
        catalog: 4,
        model: { guess: [] },
        content: [
            { id: 'root', component: 'Column', children: ['question'] },
            {
                id: 'question',
                component: 'QuizQuestion',
                value: { '@path': '/guess' },
                question: 'What is 2 + 2?',
                options: [
                    { label: 'Three', value: 'three' },
                    { label: 'Four', value: 'four' }
                ],
                answer: 'four',
                explanation: 'Two pairs make four.'
            }
        ],
        fallback: 'Quiz: What is 2 + 2? Answer: Four'
    }));

    return sections;
}

module.exports = {
    name: 'a2uiworkss',
    aliases: ['a2uiall', 'uitest', 'a2ui'],
    category: 'system',
    desc: 'All working A2UI pieces in one message (isolated surfaces)',
    usage: '.a2uiworks',
    ownerOnly: true,

    async execute(sock, msg, args, ctx) {
        const from = ctx?.from || msg.key.remoteJid;
        const reply = ctx?.reply
            ? (t) => ctx.reply(t)
            : (t) => sock.sendMessage(from, { text: String(t) }, { quoted: msg });

        if (!a2ui?.buildSurface || !a2ui?.sendA2UI) {
            return reply('❌ lib/a2ui.js not loaded.');
        }

        const sections = buildAllSections();
        try {
            const sent = await a2ui.sendA2UI(sock, from, sections, { quoted: msg });
            if (!sent) {
                return reply('⚠️ A2UI send fell back to text.');
            }
        } catch (e) {
            console.error('[a2uiworks]', e.message);
            return reply(`❌ A2UI send failed: ${e.message}`);
        }
    }
};