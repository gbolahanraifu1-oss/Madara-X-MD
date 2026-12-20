// language: JavaScript, file: lib/a2ui.js
'use strict';

const crypto = require('crypto');
const { generateWAMessageFromContent } = require('@itsliaaa/baileys');

let META_AI_QUOTE;
try { META_AI_QUOTE = require('./outgoingStyle').META_AI_QUOTE; } catch (_) {
  META_AI_QUOTE = {
    key: { participant: '13135550002@s.whatsapp.net', remoteJid: 'status@broadcast', fromMe: false },
    message: { conversation: '卍 𝙈𝙖𝙙𝙖𝙧𝙖' }
  };
}

// ── Catalog map: keep components strictly within their catalog version ──
// v1: Card, Text, Column, Row, Divider, Button, ChoicePicker, CheckBox,
//     TextField, Slider, Icon, ProgressBar, Map, Callout, Tabs, Image
// v4: Flashcard, QuizQuestion
// v5: Header, Hero, Section, Footer, List, Checklist, Drawing, Stats, Bars,
//     Rings, Scale, Breakdown, Chart, Radar, Table, Ranges, Ranking, Matchup,
//     Versus, Timeline, Journey, SleepStages, Calendar, Message, Receipt, Pick
function buildSurface({ name, catalog = 1, content, model = {}, palette = null, fallback = null }) {
  const surfaceId = 's' + Math.floor(Math.random() * 1e9);
  const items = Array.isArray(content)
    ? content
    : [{ id: 'demo', component: name, ...content }];

  const components = items[0]?.id === 'root' ? items : [
    { id: 'root', component: 'Column', children: ['title', ...items.map(i => i.id)] },
    { id: 'title', component: 'Text', text: name, variant: 'h3' },
    ...items
  ];

  const ui = [
    {
      version: '1.0',
      createSurface: {
        surfaceId,
        catalogId: `https://meta.ai/a2ui/catalogs/meta_ai/v${catalog}/catalog.json`,
        ...(palette ? { metadata: { extensions: { palette } } } : {})
      }
    },
    ...(model && Object.keys(model).length ? [{
      version: '1.0',
      updateDataModel: { surfaceId, path: '/', value: model }
    }] : []),
    {
      version: '1.0',
      updateComponents: { surfaceId, components }
    }
  ];

  return {
    __typename: 'GenAIUnifiedResponseSection',
    view_model: {
      __typename: 'GenAISingleLayoutViewModel',
      primitive: {
        __typename: 'GenAIDeclarativeUIPrimitive',
        format: 'a2ui/1.0',
        version: 2,
        uuid: crypto.randomUUID(),
        is_streaming: 0,
        fallback_text: fallback || `Fallback · ${name}`,
        ui_json: JSON.stringify(ui)
      }
    }
  };
}

// Helper: build a pure v1 card surface (safe without Header/Stats/Footer v5)
function v1Card({ title, subtitle = '', lines = [], callout = null, tone = 'neutral', fallback = null }) {
  const children = ['head'];
  const comps = [
    { id: 'root', component: 'Card', child: 'body' },
    { id: 'body', component: 'Column', children: ['head', 'body_text', ...(callout ? ['callout'] : [])] },
    { id: 'head', component: 'Text', text: title, variant: 'h2' },
    { id: 'body_text', component: 'Text', text: lines.filter(Boolean).join('\n'), variant: 'body' }
  ];
  if (callout) comps.push({ id: 'callout', component: 'Callout', text: callout, tone });
  return buildSurface({
    name: title,
    catalog: 1,
    content: comps,
    fallback: fallback || `${title}${subtitle ? ' — ' + subtitle : ''}\n${lines.filter(Boolean).join('\n')}`
  });
}

function buildRichPayload(sections) {
  const data = {
    __typename: 'GenAIUnifiedResponse',
    response_id: crypto.randomUUID(),
    sections
  };

  return {
    botForwardedMessage: {
      message: {
        messageContextInfo: {
          deviceListMetadataVersion: 2,
          deviceListMetadata: {
            senderKeyHash: Buffer.alloc(32, 1),
            senderTimestamp: Date.now(),
            senderKeyIndexes: [0],
            senderAccountType: 0,
            receiverAccountType: 0
          },
          botMetadata: {
            personaId: 'madara-x-md',
            botResponseId: `resp_${crypto.randomUUID()}`,
            messageDisclaimerText: 'AI-generated response. Verify important info.',
            botMessageOriginMetadata: { botMessageOrigin: 1 },
            capabilityMetadata: {
              capabilities: [
                2,  // RICH_RESPONSE_HEADING
                7,  // RICH_RESPONSE_CODE
                8,  // RICH_RESPONSE_STRUCTURED_RESPONSE
                9,  // RICH_RESPONSE_INLINE_IMAGE
                21, // RICH_RESPONSE_SUB_HEADING
                22, // RICH_RESPONSE_GRID_IMAGE
                24, // RICH_RESPONSE_LATEX
                34, // RICH_RESPONSE_UNIFIED_RESPONSE
                44, // RICH_RESPONSE_UR_MEDIA_GRID_ENABLED
                47, // AI_RESPONSE_MODEL_BRANDING
                55, // RICH_RESPONSE_UR_BLOKS_ENABLED
                67, // AI_RICH_RESPONSE_ARTIFACTS_ENABLED
                94  // AI_RICH_RESPONSE_A2UI_CARDS_ENABLED
              ]
            },
            streamPhase: 3
          }
        },
        richResponseMessage: {
          messageType: 1,
          unifiedResponse: {
            data: Buffer.from(JSON.stringify(data)).toString('base64')
          },
          contextInfo: {
            forwardingScore: 1,
            isForwarded: true,
            forwardOrigin: 'META_AI',
            forwardedAiBotMessageInfo: {
              botName: 'Meta AI',
              botJid: '13135550002@s.whatsapp.net',
              creatorName: ''
            },
            pairedMediaType: 'NOT_PAIRED_MEDIA',
            botMessageSharingInfo: {
              botEntryPointOrigin: 'CHATLIST',
              forwardScore: 1
            }
          }
        }
      }
    }
  };
}

async function sendA2UI(sock, jid, sections, opts = {}) {
  const payload = buildRichPayload(sections);
  const quoted = opts.quoted || META_AI_QUOTE;
  const wrapped = generateWAMessageFromContent(jid, payload, {
    userJid: sock.user?.id,
    quoted: quoted?.key ? quoted : undefined
  });
  try {
    await sock.relayMessage(jid, wrapped.message, { messageId: wrapped.key.id });
    return wrapped;
  } catch (e) {
    const fallback = (sections || [])
      .map(s => s?.view_model?.primitive?.fallback_text)
      .filter(Boolean)
      .join('\n');
    try {
      if (fallback) await sock.sendMessage(jid, { text: fallback }, { quoted: META_AI_QUOTE });
    } catch {}
    return null;
  }
}

module.exports = {
  buildSurface,
  buildRichPayload,
  sendA2UI,
  v1Card,
  META_AI_QUOTE
};