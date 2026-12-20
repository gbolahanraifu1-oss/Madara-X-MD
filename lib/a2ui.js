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

function buildRichPayload(sections) {
  const data = {
    __typename: 'GenAIUnifiedResponse',
    response_id: crypto.randomUUID(),
    sections
  };

  return {
    botForwardedMessage: {
      message: {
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
    // Fallback: send plain text from fallback_text if relay fails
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

// Helpers for common surfaces
function card({ title, subtitle, lines = [], tone = 'positive' }) {
  return buildSurface({
    name: title,
    content: [
      { id: 'root', component: 'Column', children: ['head', 'body'] },
      { id: 'head', component: 'Header', title, subtitle: subtitle || '' },
      { id: 'body', component: 'Callout', text: lines.join('\n'), tone }
    ],
    fallback: `${title}${subtitle ? ' · ' + subtitle : ''}\n${lines.join('\n')}`
  });
}

function statsSurface({ title, items = [], footer = '' }) {
  return buildSurface({
    name: title,
    content: [
      { id: 'root', component: 'Column', children: ['head', 'stats', ...(footer ? ['foot'] : [])] },
      { id: 'head', component: 'Header', title, subtitle: '' },
      { id: 'stats', component: 'Stats', layout: 'grid', items },
      ...(footer ? [{ id: 'foot', component: 'Footer', text: footer }] : [])
    ],
    fallback: `${title}\n${items.map(i => `${i.label}: ${i.value}`).join('\n')}${footer ? '\n' + footer : ''}`
  });
}

module.exports = {
  buildSurface,
  buildRichPayload,
  sendA2UI,
  card,
  statsSurface,
  META_AI_QUOTE
};