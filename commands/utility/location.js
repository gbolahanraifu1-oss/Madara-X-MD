// language: JavaScript, file: commands/utility/location.js
'use strict';
const axios = require('axios');
const { buildSurface, sendA2UI } = require('../../lib/a2ui');

async function geocode(name) {
  try {
    const { data } = await axios.get('https://geocoding-api.open-meteo.com/v1/search', {
      params: { name, count: 1, language: 'en', format: 'json' },
      timeout: 12000
    });
    const hit = data?.results?.[0];
    if (!hit) return null;
    return { name: `${hit.name}${hit.country ? ', ' + hit.country : ''}`, latitude: hit.latitude, longitude: hit.longitude };
  } catch { return null; }
}

module.exports = {
  name: 'location', aliases: ['sendlocation', 'getlocation', 'coords', 'locate'], category: 'utility',
  desc: 'Location card', usage: '.location [lat,lng] or .location [city]',

  async execute(sock, msg, args, ctx) {
    const s = ctx?.settings || {};
    const footer = s.FOOTER || '';
    const from = ctx?.from || msg.key.remoteJid;
    const input = (args || []).join(' ').trim();
    if (!input) return ctx.reply(`❌ Usage: ${s.prefix || '.'}location 6.5244,3.3792${footer}`);

    const coords = input.match(/(-?\d+\.?\d*),\s*(-?\d+\.?\d*)/);
    let place = null;

    if (coords) {
      place = { name: `${coords[1]}, ${coords[2]}`, latitude: parseFloat(coords[1]), longitude: parseFloat(coords[2]) };
    } else {
      place = await geocode(input);
      if (!place) return ctx.reply(`❌ Location not found: ${input}${footer}`);
    }

    const sections = [buildSurface({
      name: 'Location', catalog: 1,
      content: [
        { id: 'root', component: 'Card', child: 'main' },
        { id: 'main', component: 'Column', children: ['title', 'div', 'r1', 'r2', 'callout'] },
        { id: 'title', component: 'Text', text: `📍 ${place.name}`, variant: 'h2' },
        { id: 'div', component: 'Divider', axis: 'horizontal' },
        { id: 'r1', component: 'Row', justify: 'spaceBetween', children: ['k1', 'v1'] },
        { id: 'k1', component: 'Text', text: 'Latitude' }, { id: 'v1', component: 'Text', text: String(place.latitude) },
        { id: 'r2', component: 'Row', justify: 'spaceBetween', children: ['k2', 'v2'] },
        { id: 'k2', component: 'Text', text: 'Longitude' }, { id: 'v2', component: 'Text', text: String(place.longitude) },
        { id: 'callout', component: 'Callout', text: place.name, tone: 'positive' }
      ],
      fallback: `📍 ${place.name}\nLat: ${place.latitude}\nLng: ${place.longitude}`
    })];

    await sendA2UI(sock, from, sections, { quoted: msg });
  }
};