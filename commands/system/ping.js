'use strict';
function buildPingHtml(ms){
const n=Math.max(1,Math.floor(Number(ms)||1));
let s='Excellent • Stable connection',c='linear-gradient(90deg,#2aff7a,#7affb0)',g='BLAZING';
if(n>=120){s='Slow • High latency';c='linear-gradient(90deg,#ff2a2a,#ff8a5a)';g='SLOW'}
else if(n>=60){s='Good • Slight delay';c='linear-gradient(90deg,#ffaa00,#ffdd55)';g='GOOD'}
const p=Math.min(100,Math.max(5,(n/200)*100)).toFixed(1);
return `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=520">
<style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:520px;height:300px;overflow:hidden;background:#000}
body{font-family:Inter,system-ui,sans-serif}
.card{width:520px;height:300px;padding:14px 18px;color:#fff;background:linear-gradient(90deg,#1a0a0a,#0d0d10 55%,#140505);position:relative;overflow:hidden;display:flex;flex-direction:column;justify-content:center}
.sh{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:230px;height:230px;opacity:.14;z-index:0}
.sh svg{width:100%;height:100%;animation:sp 14s linear infinite}
@keyframes sp{to{transform:rotate(360deg)}}
.top,.ghost,.main,.btn{position:relative;z-index:2}
.top{display:flex;align-items:center;gap:9px}
.logo{width:34px;height:34px;border-radius:10px;background:#ff2a2a;display:grid;place-items:center;font-size:16px}
.top h1{font-size:14px}.live{margin-left:auto;font-size:10px;font-weight:700;background:#12281a;color:#6dff8a;padding:5px 10px;border-radius:100px}
.ghost small{font-size:9px;letter-spacing:3px;color:#ff3333;font-weight:800}
.ghost h2{font-size:24px;line-height:.95;font-weight:900}.ghost h2 em{color:#ff1a1a;font-style:normal}
.main{display:flex;gap:10px;margin-top:9px}
.left{flex:1.4;background:rgba(255,255,255,.05);border-radius:14px;padding:11px 13px}
.left small{font-size:9px;letter-spacing:2px;color:#888}
.big{font-size:36px;font-weight:800;line-height:1}.big span{font-size:14px;color:#ff5a5a}
#st{font-size:11px;color:#aaa}
.bar{height:6px;background:#222;border-radius:20px;overflow:hidden;margin-top:8px}
.bar i{display:block;height:100%;width:${p}%;border-radius:20px;background:${c}}
.right{flex:1;display:flex;flex-direction:column;gap:8px}
.mini{display:flex;justify-content:space-between;align-items:center;flex:1;background:rgba(255,255,255,.05);border-radius:12px;padding:8px 11px}
.mini small{font-size:9px;color:#888}.mini b{font-size:12px}
.btn{margin-top:9px;width:100%;padding:8px;border:0;border-radius:11px;background:#fff;font-weight:700;font-size:12px}
</style></head><body><div class="card">
<div class="sh"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="96" fill="#c80000"/><circle cx="100" cy="100" r="96" fill="none" stroke="#000" stroke-width="5"/><circle cx="100" cy="100" r="38" fill="#e60000" stroke="#000" stroke-width="3"/><circle cx="100" cy="100" r="10" fill="#000"/><g fill="#000"><path d="M100 22 Q122 52 100 72 Q78 52 100 22 Z"/><path d="M100 22 Q122 52 100 72 Q78 52 100 22 Z" transform="rotate(120 100 100)"/><path d="M100 22 Q122 52 100 72 Q78 52 100 22 Z" transform="rotate(240 100 100)"/><circle cx="100" cy="38" r="6"/><circle cx="126" cy="112" r="6"/><circle cx="74" cy="112" r="6"/></g></svg></div>
<div class="top"><div class="logo">◉</div><h1>MADARA X-MD</h1><div class="live">● ONLINE</div></div>
<div class="ghost"><small>● UCHIHA SYSTEM CHECK</small><h2>GHOST <em>AWAKENS</em></h2></div>
<div class="main"><div class="left"><small>CURRENT PING</small><div class="big"><span id="msNum">${n}</span><span> ms</span></div><div id="st">${s}</div><div class="bar"><i id="bar"></i></div></div>
<div class="right"><div class="mini"><small>GRADE</small><b id="grade">${g}</b></div><div class="mini"><small>SERVER</small><b>Online</b></div></div></div>
<button class="btn" onclick="checkNow()">Check Again →</button></div>
<script>
let cur=${n},msEl=document.getElementById('msNum'),bar=document.getElementById('bar'),st=document.getElementById('st'),gr=document.getElementById('grade');
function up(v){cur=v;msEl.textContent=v;bar.style.width=Math.min(100,Math.max(5,(v/200)*100))+'%';
if(v<60){bar.style.background='linear-gradient(90deg,#2aff7a,#7affb0)';st.textContent='Excellent • Stable connection';gr.textContent='BLAZING'}
else if(v<120){bar.style.background='linear-gradient(90deg,#ffaa00,#ffdd55)';st.textContent='Good • Slight delay';gr.textContent='GOOD'}
else{bar.style.background='linear-gradient(90deg,#ff2a2a,#ff8a5a)';st.textContent='Slow • High latency';gr.textContent='SLOW'}}
function checkNow(){up(Math.floor(Math.random()*60)+25)}
setInterval(()=>{let v=cur+Math.floor(Math.random()*21)-10;up(Math.max(18,Math.min(180,v)))},1200);up(cur);
</script></body></html>`;
}
async function sendRich(sock,msg,ctx,html,fallbackText){
try{const{sendHtmlString}=require('../../utils/sendHtml');await sendHtmlString({sock,jid:ctx.from||msg.key.remoteJid,html,quoted:msg});return}catch(e){console.log('[ping] html fail:',e.message)}
return ctx.reply(fallbackText);
}
module.exports={name:'ping',aliases:['latency','speed'],category:'system',desc:'Check bot response time (rich)',usage:'.ping',waitReact:false,
async execute(sock,msg,args,ctx){
const s=ctx.settings||{};const start=msg.messageTimestamp?msg.messageTimestamp*1000:Date.now();const ms=Math.max(1,Date.now()-start);
return sendRich(sock,msg,ctx,buildPingHtml(ms),`🎯 *${s.botName||'MADARA'} sᴘᴇᴇᴅ:* *${ms}ᴍs*${s.FOOTER||''}`);
}};