// language: JavaScript, file: commands/search/weather.js
'use strict';
const axios = require('axios');
const { buildSurface, sendA2UI } = require('../../lib/a2ui');

const OWM_KEY = process.env.WEATHER_API_KEY || '060a6bcfa19809c2cd4d97a212b19273';

module.exports = {
  name: 'weather', aliases: ['w', 'climate', 'wthr'], category: 'search',
  desc: 'Weather card', usage: '.weather <city>',

  async execute(sock, msg, args, ctx) {
    const s = ctx?.settings || {};
    const footer = s.FOOTER || '';
    const from = ctx?.from || msg.key.remoteJid;
    const city = (args || []).join(' ').trim();
    if (!city) return ctx.reply(`❌ Usage: ${s.prefix || '.'}weather London${footer}`);

    let d;
    try {
      const res = await axios.get('https://api.openweathermap.org/data/2.5/weather', {
        params: { q: city, units: 'metric', appid: OWM_KEY },
        timeout: 15000
      }).catch(() => null);
      if (!res?.data) return ctx.reply(`❌ Couldn't fetch weather.${footer}`);
      d = res.data;
    } catch (e) {
      return ctx.reply(`❌ Error: ${e.message}${footer}`);
    }

    const place = `${d.name}, ${d.sys.country}`;
    const cond = d.weather?.[0]?.description || '—';
    const temp = d.main?.temp ?? '—';
    const feels = d.main?.feels_like ?? '—';
    const minT = d.main?.temp_min ?? '—';
    const maxT = d.main?.temp_max ?? '—';
    const hum = d.main?.humidity ?? 0;
    const wind = d.wind?.speed ?? '—';
    const vis = ((d.visibility || 0) / 1000).toFixed(1);

    const sections = [buildSurface({
      name: 'Weather', catalog: 1,
      content: [
        { id: 'root', component: 'Card', child: 'main' },
        { id: 'main', component: 'Column', children: ['title', 'div', 'r1', 'r2', 'r3', 'r4', 'r5', 'hum', 'r6', 'callout'] },
        { id: 'title', component: 'Text', text: `🌍 Weather · ${place}`, variant: 'h2' },
        { id: 'div', component: 'Divider', axis: 'horizontal' },
        { id: 'r1', component: 'Row', justify: 'spaceBetween', children: ['k1', 'v1'] },
        { id: 'k1', component: 'Text', text: 'Condition' }, { id: 'v1', component: 'Text', text: String(cond) },
        { id: 'r2', component: 'Row', justify: 'spaceBetween', children: ['k2', 'v2'] },
        { id: 'k2', component: 'Text', text: 'Temperature' }, { id: 'v2', component: 'Text', text: `${temp}°C` },
        { id: 'r3', component: 'Row', justify: 'spaceBetween', children: ['k3', 'v3'] },
        { id: 'k3', component: 'Text', text: 'Feels like' }, { id: 'v3', component: 'Text', text: `${feels}°C` },
        { id: 'r4', component: 'Row', justify: 'spaceBetween', children: ['k4', 'v4'] },
        { id: 'k4', component: 'Text', text: 'Min / Max' }, { id: 'v4', component: 'Text', text: `${minT}°C / ${maxT}°C` },
        { id: 'r5', component: 'Row', justify: 'spaceBetween', children: ['k5', 'v5'] },
        { id: 'k5', component: 'Text', text: 'Wind' }, { id: 'v5', component: 'Text', text: `${wind} km/h` },
        { id: 'hum', component: 'ProgressBar', label: `Humidity ${hum}%`, value: hum, max: 100 },
        { id: 'r6', component: 'Row', justify: 'spaceBetween', children: ['k6', 'v6'] },
        { id: 'k6', component: 'Text', text: 'Visibility' }, { id: 'v6', component: 'Text', text: `${vis} km` },
        { id: 'callout', component: 'Callout', text: place, tone: 'positive' }
      ],
      fallback: `🌍 Weather ${place}\nCondition: ${cond}\nTemp: ${temp}°C (feels ${feels}°C)\nMin/Max: ${minT}/${maxT}°C\nHumidity: ${hum}%\nWind: ${wind}km/h\nVisibility: ${vis}km`
    })];

    await sendA2UI(sock, from, sections, { quoted: msg });
  }
};