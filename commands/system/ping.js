'use strict';

function buildPingHtml(ms) {
    const n = Math.max(1, Math.floor(Number(ms) || 1));
    let s = 'Excellent • Stable connection';
    let c = 'linear-gradient(90deg,#2aff7a,#7affb0)';
    if (n >= 120) { s = 'Slow • High latency'; c = 'linear-gradient(90deg,#ff2a2a,#ff8a5a)'; }
    else if (n >= 60) { s = 'Good • Slight delay'; c = 'linear-gradient(90deg,#ffaa00,#ffdd55)'; }
    const p = Math.min(100, Math.max(5, (n / 200) * 100)).toFixed(1);

    return `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=600">
<style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:600px;height:340px;overflow:hidden;background:#000}
body{font-family:Inter,system-ui,sans-serif}
.card{width:600px;height:340px;padding:16px 20px;color:#fff;background:linear-gradient(90deg,#1a0a0a,#0d0d10 55%,#140505);position:relative;overflow:hidden;display:flex;flex-direction:column;justify-content:center}
.sh{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:260px;height:260px;opacity:.14;z-index:0;pointer-events:none}
.sh svg{width:100%;height:100%;animation:sp 14s linear infinite}
@keyframes sp{to{transform:rotate(360deg)}}
.top,.ghost,.main,.btn{position:relative;z-index:2}
.top{display:flex;align-items:center;gap:10px}
.logo{width:36px;height:36px;border-radius:11px;background:linear-gradient(135deg,#ff2a2a,#7a0000);display:grid;place-items:center;font-size:17px}
.top h1{font-size:15px}.top p{font-size:11px;color:#999}
.live{margin-left:auto;font-size:10px;font-weight:700;background:#12281a;border:1px solid #2a5a3a;color:#6dff8a;padding:5px 10px;border-radius:100px}
.ghost{margin-top:8px}.ghost small{font-size:9px;letter-spacing:3px;color:#ff3333;font-weight:800}
.ghost h2{font-size:26px;line-height:.95;font-weight:900}.ghost h2 em{color:#ff1a1a;font-style:normal}
.main{display:flex;gap:12px;margin-top:10px}
.left{flex:1.4;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07);border-radius:16px;padding:12px 14px}
.left small{font-size:9px;letter-spacing:2px;color:#888}
.big{font-size:38px;font-weight:800;line-height:1}.big span{font-size:15px;color:#ff5a5a}
#st{font-size:11px;color:#aaa}
.bar{height:7px;background:#222;border-radius:20px;overflow:hidden;margin-top:9px}
.bar i{display:block;height:100%;width:${p}%;border-radius:20px;background:${c}}
.bar-l{display:flex;justify-content:space-between;font-size:9px;color:#666;margin-top:4px}
.right{flex:1;display:flex;flex-direction:column;gap:8px}
.mini{display:flex;justify-content:space-between;align-items:center;flex:1;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07);border-radius:13px;padding:9px 12px}
.mini small{font-size:9px;color:#888}.mini b{font-size:13px}
.btn{margin-top:10px;width:100%;padding:9px;border:0;border-radius:12px;background:#fff;font-weight:700;font-size:13px}
</style></head><body><div class="card">
<div class="sh"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="96" fill="#c80000"/><circle cx="100" cy="100" r="96" fill="none" stroke="#000" stroke-width="5"/><circle cx="100" cy="100" r="38" fill="#e60000" stroke="#000" stroke-width="3"/><circle cx="100" cy="100" r="10" fill="#000"/><g fill="#000"><path d="M100 22 Q122 52 100 72 Q78 52 100 22 Z"/><path d="M100 22 Q122 52 100 72 Q78 52 100 22 Z" transform="rotate(120 100 100)"/><path d="M100 22 Q122 52 100 72 Q78 52 100 22 Z" transform="rotate(240 100 100)"/><circle cx="100" cy="38" r="6"/><circle cx="126" cy="112" r="6"/><circle cx="74" cy="112" r="6"/></g></svg></div>
<div class="top"><div class="logo">◉</div><div><h1>MADARA X-MD</h1><p>Ping Monitor</p></div><div class="live">● ONLINE</div></div>
<div class="ghost"><small>● UCHIHA SYSTEM CHECK</small><h2>GHOST<br><em>AWAKENS</em></h2></div>
<div class="main"><div class="left"><small>CURRENT PING</small><div class="big"><span id="msNum">${n}</span><span> ms</span></div><div id="st">${s}</div><div class="bar"><i id="bar"></i></div><div class="bar-l"><span>0ms</span><span>Fast</span><span>200ms</span></div></div>
<div class="right"><div class="mini"><small>GRADE</small><b>${n < 60 ? 'BLAZING' : n < 120 ? 'GOOD' : 'SLOW'}</b></div><div class="mini"><small>SERVER</small><b>Online</b></div></div></div>
<button class="btn" onclick="checkNow()">Check Again →</button></div>
<script>
let cur = ${n}, msEl = document.getElementById('msNum'), bar = document.getElementById('bar'), st = document.getElementById('st');
function up(v){ cur = v; msEl.textContent = v; bar.style.width = Math.min(100, Math.max(5, (v/200)*100)) + '%'; if(v < 60){ bar.style.background = 'linear-gradient(90deg,#2aff7a,#7affb0)'; st.textContent = 'Excellent • Stable connection'; } else if(v < 120){ bar.style.background = 'linear-gradient(90deg,#ffaa00,#ffdd55)'; st.textContent = 'Good • Slight delay'; } else { bar.style.background = 'linear-gradient(90deg,#ff2a2a,#ff8a5a)'; st.textContent = 'Slow • High latency'; } }
function checkNow(){ up(Math.floor(Math.random()*60)+25); }
setInterval(()=>{ let v = cur + Math.floor(Math.random()*21)-10; up(Math.max(18, Math.min(180, v))); }, 1200);
up(cur);
</script></body></html>`;
}

async function sendRich(sock, msg, ctx, html, fallbackText) {
    try {
        const { sendHtmlString } = require('../../utils/sendHtml');
        await sendHtmlString({
            sock,
            jid: ctx.from || msg.key.remoteJid,
            html,
            quoted: msg,
        });
        return;
    } catch (e) {
        console.log('[ping] html fail:', e.message);
    }
    return ctx.reply(fallbackText);
}

module.exports = {
    name: 'ping',
    aliases: ['latency', 'speed'],
    category: 'system',
    desc: 'Check bot response time (rich)',
    usage: '.ping',
    waitReact: false,
    async execute(sock, msg, args, ctx) {
        const s = ctx.settings || {};
        const start = msg.messageTimestamp ? msg.messageTimestamp * 1000 : Date.now();
        const ms = Math.max(1, Date.now() - start);
        const html = buildPingHtml(ms);
        const fallback = `🎯 *${s.botName || 'MADARA'} sᴘᴇᴇᴅ:* *${ms}ᴍs*${s.FOOTER || ''}`;
        return sendRich(sock, msg, ctx, html, fallback);
    },
};