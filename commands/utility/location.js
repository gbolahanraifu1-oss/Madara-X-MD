// language: JavaScript, file: commands/utility/location.js
'use strict';

const axios = require('axios');

let a2ui = null;
try { a2ui = require('../../lib/a2ui'); } catch (_) {}

async function geocodeCity(name) {
    try {
        const { data } = await axios.get('https://geocoding-api.open-meteo.com/v1/search', {
            params: { name, count: 1, language: 'en', format: 'json' },
            timeout: 12000
        });
        const hit = data?.results?.[0];
        if (!hit) return null;
        return {
            name: `${hit.name}${hit.country ? ', ' + hit.country : ''}`,
            latitude: hit.latitude,
            longitude: hit.longitude
        };
    } catch { return null; }
}

function buildLocationSections(place) {
    if (!a2ui || typeof a2ui.buildSurface !== 'function') return null;
    return [
        a2ui.buildSurface({
            name: 'Location',
            catalog: 1,
            content: [
                { id: 'root', component: 'Card', child: 'main' },
                { id: 'main', component: 'Column', children: ['title', 'map', 'div', 'r1', 'r2', 'callout'] },
                { id: 'title', component: 'Text', text: `📍 ${place.name}`, variant: 'h2' },
                {
                    id: 'map',
                    component: 'Map',
                    places: [{
                        name: place.name,
                        latitude: place.latitude,
                        longitude: place.longitude
                    }],
                    height: 'short'
                },
                { id: 'div', component: 'Divider', axis: 'horizontal' },
                { id: 'r1', component: 'Row', justify: 'spaceBetween', children: ['k1', 'v1'] },
                { id: 'k1', component: 'Text', text: 'Latitude' },
                { id: 'v1', component: 'Text', text: String(place.latitude) },
                { id: 'r2', component: 'Row', justify: 'spaceBetween', children: ['k2', 'v2'] },
                { id: 'k2', component: 'Text', text: 'Longitude' },
                { id: 'v2', component: 'Text', text: String(place.longitude) },
                { id: 'callout', component: 'Callout', text: place.name, tone: 'neutral' }
            ],
            fallback: `📍 ${place.name}\nLat: ${place.latitude}\nLng: ${place.longitude}`
        })
    ];
}

module.exports = {
    name: 'location',
    aliases: ['sendlocation', 'getlocation', 'coords', 'locate'],
    category: 'utility',
    desc: 'Share or get a location',
    usage: '.location [lat,lng] or .location [city name]',

    async execute(sock, msg, args, ctx) {
        const s = ctx.settings || {};
        const footer = s.FOOTER || '';
        const from = ctx.from || msg.key.remoteJid;
        const input = (args || []).join(' ').trim();

        if (!input) {
            return ctx.reply(
`❌ Usage:
\`${s.prefix || '.'}location 6.5244,3.3792\` (coordinates)
\`${s.prefix || '.'}location Lagos, Nigeria\` (city name)${footer}`
            );
        }

        const coords = input.match(/(-?\d+\.?\d*),\s*(-?\d+\.?\d*)/);
        let place = null;

        if (coords) {
            place = {
                name: `${parseFloat(coords[1])}, ${parseFloat(coords[2])}`,
                latitude: parseFloat(coords[1]),
                longitude: parseFloat(coords[2])
            };
        } else {
            place = await geocodeCity(input);
            if (!place) {
                return ctx.reply(
`📍 *Location: ${input}*

For exact coordinates, use: \`${s.prefix || '.'}location [lat],[lng]\`
Example: \`${s.prefix || '.'}location 6.5244,3.3792\`${footer}`
                );
            }
        }

        const sections = buildLocationSections(place);
        if (sections && a2ui && typeof a2ui.sendA2UI === 'function') {
            try {
                const sent = await a2ui.sendA2UI(sock, from, sections, { quoted: msg });
                if (sent) return;
            } catch (e) {
                console.error('[location:a2ui]', e.message);
            }
        }

        // Fallback: native WhatsApp location message for coords
        if (coords) {
            return sock.sendMessage(from, {
                location: {
                    degreesLatitude: place.latitude,
                    degreesLongitude: place.longitude
                }
            }, { quoted: msg });
        }

        return ctx.reply(
`📍 *Location: ${place.name}*

Lat: ${place.latitude}
Lng: ${place.longitude}${footer}`
        );
    }
};