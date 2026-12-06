'use strict';
function buildPingHtml(ms){
const n=Math.max(1,Math.floor(Number(ms)||1));
let s='Excellent',c='#2aff7a',g='BLAZING';
if(n>=120){s='Slow';c='#ff2a2a';g='SLOW'}else if(n>=60){s='Good';c='#ffaa00';g='GOOD'}
const p=Math.min(100,Math.max(5,(n/200)*100)).toFixed(1);
return `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=320">
<style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:320px;height:240px;overflow:hidden;background:#000}
body{font-family:Inter,system-ui,sans-serif}
.card{width:320px;height:240px;padding:11px 12px;color:#fff;background:#140909;position:relative;overflow:hidden;display:flex;flex-direction:column;justify-content:center}
.sh{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:150px;height:150px;opacity:.14}
.sh svg{width:100%;height:100%;animation:sp 14s linear infinite}
@keyframes sp{to{transform:rotate(360deg)}}
.top,.ghost,.main,.btn{position:relative;z-index:2}
.top{display:flex;align-items:center;gap:7px}
.logo{width:26px;height:26px;flex-shrink:0;border-radius:8px;background:#ff2a2a;display:grid;place-items:center;font-size:12px}
.top h1{font-size:12px;white-space:nowrap}.live{margin-left:auto;font-size:8px;font-weight:700;color:#6dff8a;white-space:nowrap}
.ghost{margin-top:5px}.ghost h2{font-size:18px;line-height:1;font-weight:900}.ghost h2 em{color:#ff1a1a;font-style:normal}
.main{display:flex;gap:7px;margin-top:7px;min-width:0}
.left{flex:1.3;min-width:0;background:rgba(255,255,255,.06);border-radius:10px;padding:8px}
.big{font-size:26px;font-weight:800;line-height:1;white-space:nowrap}.big span{font-size:11px;color:#ff5a5a}
#st{font-size:9px;color:#aaa}
.bar{height:5px;background:#222;border-radius:20px;overflow:hidden;margin-top:6px}
.bar i{display:block;height:100%;width:${p}%;background:${c}}
.right{flex:0.85;min-width:0;display:flex;flex-direction:column;gap:5px}
.mini{display:flex;justify-content:space-between;align-items:center;flex:1;background:rgba(255,255,255,.06);border-radius:8px;padding:5px 7px;min-width:0}
.mini small{font-size:7px;color:#888}.mini b{font-size:9px;white-space:nowrap}
.btn{margin-top:7px;width:100%;padding:6px;border:0;border-radius:9px;background:#fff;font-weight:700;font-size:11px}
</style></head><body><div class="card">
<div class="sh"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="96" fill="#c80000"/><circle cx="100" cy="100" r="38" fill="#e60000" stroke="#000" stroke-width="3"/><circle cx="100" cy="100" r="10" fill="#000"/><g fill="#000"><path d="M100 22 Q122 52 100 72 Q78 52 100 22 Z"/><path d="M100 22 Q122 52 100 72 Q78 52 100 22 Z" transform="rotate(120 100 100)"/><path d="M100 22 Q122 52 100 72 Q78 52 100 22 Z" transform="rotate(240 100 100)"/></g></svg></div>
<div class="top"><div class="logo">◉</div><h1>MADARA X-MD</h1><div class="live">● ONLINE</div></div>
<div class="ghost"><h2>GHOST <em>AWAKENS</em></h2></div>
<div class="main"><div class="left"><div class="big"><span id="msNum">${n}</span><span> ms</span></div><div id="st">${s}</div><div class="bar"><i id="bar"></i></div></div>
<div class="right"><div class="mini"><small>GRADE</small><b id="grade">${g}</b></div><div class="mini"><small>SERVER</small><b>Online</b></div></div></div>
<button class="btn" onclick="checkNow()">Check Again →</button></div>
<script>
let cur=${n},a=document.getElementById('msNum'),b=document.getElementById('bar'),d=document.getElementById('st'),e=document.getElementById('grade');
function up(v){cur=v;a.textContent=v;b.style.width=Math.min(100,Math.max(5,(v/200)*100))+'%';
if(v<60){b.style.background='#2aff7a';d.textContent='Excellent';e.textContent='BLAZING'}
else if(v<120){b.style.background='#ffaa00';d.textContent='Good';e.textContent='GOOD'}
else{b.style.background='#ff2a2a';d.textContent='Slow';e.textContent='SLOW'}}
function checkNow(){up(Math.floor(Math.random()*60)+25)}
setInterval(()=>{let v=cur+Math.floor(Math.random()*21)-10;up(Math.max(18,Math.min(180,v)))},1200);up(cur);
</script></body></html>`;
}
async function sendRich(sock,msg,ctx,html,fallbackText){
try{const{sendHtmlString}=require('../../utils/sendHtml');await sendHtmlString({sock,jid:ctx.from||msg.key.remoteJid,html,quoted:msg,width:320,height:240});return}catch(e){console.log('[ping] html fail:',e.message)}
return ctx.reply(fallbackText);
}
module.exports={name:'ping',aliases:['latency','speed'],category:'system',desc:'Check bot response time (rich)',usage:'.ping',waitReact:false,
async execute(sock,msg,args,ctx){
const s=ctx.settings||{};const st=msg.messageTimestamp?msg.messageTimestamp*1000:Date.now();const ms=Math.max(1,Date.now()-st);
return sendRich(sock,msg,ctx,buildPingHtml(ms),`🎯 *${s.botName||'MADARA'} sᴘᴇᴇᴅ:* *${ms}ᴍs*${s.FOOTER||''}`);
}};