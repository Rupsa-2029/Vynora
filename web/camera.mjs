const headers={'cache-control':'no-store','referrer-policy':'no-referrer','permissions-policy':'microphone=(), camera=(self)','content-security-policy':"frame-ancestors 'none'; default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; media-src 'self' blob:; object-src 'none'; base-uri 'none'"};
export default {async fetch(req,env){
const reply=(data,status=200)=>Response.json(data,{headers,status});
if(req.method==='GET')return new Response(page,{headers:{...headers,'content-type':'text/html;charset=utf-8'}});
if(req.method!=='POST'||req.headers.get('content-type')!=='application/json'||req.headers.get('sec-fetch-site')==='cross-site')return reply({},403);
const {action,key,sdp}=await req.json().catch(()=>({}))||{};
const sql=(q,...args)=>env.DB.prepare(q).bind(...args);
const valid=typeof sdp==='string'&&sdp.startsWith('v=0')&&sdp.length<50000&&sdp.includes('m=video')&&!sdp.includes('m=audio');
const now=Date.now();
if(action==='create'&&valid){
const guest=crypto.randomUUID(),host=crypto.randomUUID();
await env.DB.batch([sql('DELETE FROM rooms WHERE expires<=?',now),sql('INSERT INTO rooms VALUES(?,?,?,NULL,?)',guest,host,sdp,now+600000)]);
return reply({guest,host});
}
if(typeof key!=='string'||!/^[a-f0-9-]{36}$/.test(key))return reply({},400);
let row;
if(action==='offer')row=await sql('SELECT offer FROM rooms WHERE guest=? AND answer IS NULL AND expires>?',key,now).first();
if(action==='answer'&&valid)row=await sql("UPDATE rooms SET answer=?,offer='' WHERE guest=? AND answer IS NULL AND expires>? RETURNING expires",sdp,key,now).first();
if(action==='poll'){
row=await sql('SELECT answer FROM rooms WHERE host=? AND expires>?',key,now).first();
if(row?.answer)await sql('DELETE FROM rooms WHERE host=?',key).run();
}
if(action==='end')await sql('DELETE FROM rooms WHERE host=?',key).run();
return row?reply(row):reply({},410);
}};
const page=`<!DOCTYPE html><html lang="en"><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vynora · Live camera</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f6f6fc;color:#1b1935;font:16px/1.5 system-ui,sans-serif}header,main,footer{width:min(92%,960px);margin:auto}header,footer,.row{display:flex;align-items:center;justify-content:space-between;gap:10px}header{padding:26px 0 20px}strong{display:flex;align-items:center;gap:10px;font-size:23px;letter-spacing:-1px}small,footer{font-size:14px;color:#5c5a73}main{text-align:center;padding:clamp(16px,5vh,60px) 0 24px}h1{font-size:clamp(30px,5vw,48px);letter-spacing:-.05em;line-height:1.1;margin:0}p{color:#57556f;margin:14px auto 28px;max-width:530px}
section{background:#fff;padding:12px;border-radius:28px;box-shadow:0 14px 50px #30206010;border:1px solid #e4e3ef}
article{position:relative;overflow:hidden;border-radius:19px;background:#171432;height:clamp(280px,44vh,510px);display:grid;place-items:center;color:white}article svg,video{position:absolute;width:100%;height:100%;object-fit:contain}video{background:#100e21}#badge{position:absolute;top:17px;left:17px;font-size:14px;background:#171432da;padding:6px 13px;border-radius:20px}#badge:before{content:"";display:inline-block;border-radius:50%;background:#c5baff;width:8px;height:8px;margin-right:8px}.live:before{background:#ff5252!important}.row{padding:16px 8px 4px;flex-wrap:wrap}button,input{font:inherit;border:0;border-radius:14px;padding:14px 22px;min-width:0}button{background:#593ae5;color:white;font-weight:650;cursor:pointer}button:hover{filter:brightness(.92)}button:disabled{opacity:.6}input{background:#f0eefc;flex:1}#end{background:#ffe7eb;color:#b21e39}#info{font-size:15px;color:#53516c;text-align:left}footer{padding-bottom:26px;justify-content:center} [hidden]{display:none!important}article:has(video:not([hidden])){height:55vh}
@media(max-width:650px){header{padding:18px 0}.row>*{width:100%;flex:auto}#info{text-align:center}p{margin-bottom:18px}footer{font-size:13px}section{padding:8px}.row{padding:12px 4px 4px}}
</style>
<header><strong><svg width="37" height="37" viewBox="0 0 40 40"><rect width="40" height="40" rx="13" fill="#593ae5"/><rect x="7" y="12" width="17" height="16" rx="5" fill="white"/><path d="M26 17L33 13V27L26 23Z" fill="#d5ceff"/></svg>Vynora</strong><small>1-to-1 video</small></header>
<main><h1 id="title">View a live camera</h1><p id="desc">Create a link and send it to one person. Their video appears here when they choose to share.</p>
<section><article>
<svg viewBox="0 0 960 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#302765"/><stop offset=".48" stop-color="#9475db"/><stop offset=".77" stop-color="#ffad9a"/><stop offset="1" stop-color="#fee1bb"/></linearGradient><linearGradient id="sun" x2="0" y2="1"><stop stop-color="#fff6d2"/><stop offset="1" stop-color="#ffae75"/></linearGradient></defs>
<rect width="960" height="420" fill="url(#sky)"/><circle cx="480" cy="210" r="90" fill="#ffd4b3" opacity=".09"/><circle cx="480" cy="210" r="68" fill="url(#sun)"/>
<path fill="#8962b2" d="M0 215L150 153 320 243 405 226 520 263 716 183 960 240V420H0Z"/>
<path fill="#523f91" d="M0 120L140 224 197 208 335 284 442 267 540 301 712 224 780 238 960 139V420H0Z"/>
<path fill="#302960" d="M0 234Q145 241 310 322T700 291L960 195V420H0Z"/>
<path fill="#191735" d="M0 271Q170 274 366 363T764 334L960 290V420H0Z"/>
<path stroke="white" fill="none" stroke-width="3" stroke-linecap="round" d="M364 140V120Q364 104 380 104H400 M560 104H580Q596 104 596 120V140 M364 280V300Q364 316 380 316H400 M560 316H580Q596 316 596 300V280"/>
<g fill="white"><circle cx="205" cy="72" r="2"/><circle cx="654" cy="103" r="2"/><circle cx="546" cy="49" r="1.6"/><circle cx="323" cy="132" r="1.6"/><circle cx="793" cy="76" r="1.5"/></g></svg>
<video playsinline muted autoplay hidden></video><span id="badge" role="status">Standby</span></article>
<div class="row"><span id="info">Your camera stays off</span><input readonly hidden aria-label="Guest invite link"><button id="go">Create invite link</button><button hidden id="end">End session</button></div></section></main>
<footer>Camera only &nbsp; • &nbsp; No microphone &nbsp; • &nbsp; No recording by Vynora</footer>
<script>
const $=s=>document.querySelector(s),go=$('#go'),stopBtn=$('#end'),video=$('video'),info=$('#info'),badge=$('#badge'),input=$('input'),guest=location.hash.slice(1);
let pc,stream,host,done=false,timer,live=false;
if(guest){$('#title').textContent='Share your camera?';$('#desc').textContent='The person who created this link will see your live camera once you start and allow access. Only continue if you trust them. They can capture your video.';info.textContent='Camera off · Stop sharing anytime';go.textContent='Start live camera sharing';stopBtn.textContent='Stop sharing'}
async function api(action,key,sdp){
const r=await fetch('/camera/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,key,sdp}),keepalive:action==='end'});
if(!r.ok)throw Error(r.status===410?'This invite has expired or was used. Create a new one.':'Connection failed. Please retry.');
return r.json()}
function finish(msg){
if(done)return;done=true;clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop());pc?.close();video.srcObject=null;video.hidden=true;
if(host)api('end',host).catch(()=>{});badge.className='';badge.textContent='Offline';info.hidden=false;info.textContent=msg;stopBtn.hidden=input.hidden=true;go.hidden=false;go.disabled=false;go.textContent=guest?'Reload':'New session';go.onclick=()=>location.reload()}
stopBtn.onclick=()=>finish('Session ended');window.onpagehide=()=>finish('Session ended');
const delay=n=>new Promise(r=>setTimeout(r,n));
async function local(desc){await pc.setLocalDescription(desc);for(let i=0;i<55&&pc.iceGatheringState!=='complete'&&!done;i++)await delay(100);return pc.localDescription.sdp}
go.onclick=async()=>{
go.disabled=true;stopBtn.hidden=false;badge.textContent='Preparing…';
try{
pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
pc.onconnectionstatechange=()=>{
if(done)return;
if(pc.connectionState==='connected'){clearTimeout(timer);live=true;badge.className='live';badge.textContent=guest?'Live · Sharing camera':'Live';info.textContent=guest?'Your camera is visible to the viewer':'Guest connected';$('#title').textContent=guest?'Sharing your camera':'Live camera';$('#desc').textContent=guest?'One viewer can see your video. Stop sharing whenever you want.':'Only the guest camera is on.'}
if(['failed','disconnected','closed'].includes(pc.connectionState))finish('Connection lost. Start a new session.')};
if(guest){
const {offer}=await api('offer',guest);if(done)return;
await pc.setRemoteDescription({type:'offer',sdp:offer});
if(done)return;
stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'},audio:false});
if(done){stream.getTracks().forEach(t=>t.stop());return}
const track=stream.getVideoTracks()[0];track.onended=()=>finish('Camera stopped');pc.addTrack(track,stream);video.srcObject=stream;video.hidden=false;go.hidden=true;badge.textContent='Camera on · Connecting';info.textContent='Connecting to viewer…';
const answer=await local(await pc.createAnswer());if(done)return;await api('answer',guest,answer)
}else{
pc.addTransceiver('video',{direction:'recvonly'});pc.ontrack=e=>{if(!done){video.srcObject=new MediaStream([e.track]);video.hidden=false;e.track.onended=()=>finish('Sharing ended')}};
const offer=await local(await pc.createOffer());if(done)return;
const room=await api('create',null,offer);host=room.host;if(done){api('end',host).catch(()=>{});return}
input.value=location.origin+'/camera/#'+room.guest;input.hidden=false;info.hidden=true;badge.textContent='Waiting · Link valid for 10 min';go.disabled=false;go.textContent='Copy link';go.onclick=async()=>{try{await navigator.clipboard.writeText(input.value);go.textContent='Copied!'}catch{input.select();go.textContent='Select & copy'}};
while(!done){await delay(2000);if(done)return;const {answer}=await api('poll',host);if(answer){if(done)return;input.hidden=go.hidden=true;info.hidden=false;info.textContent='Connecting…';await pc.setRemoteDescription({type:'answer',sdp:answer});break}}
}
if(!live&&!done)timer=setTimeout(()=>finish('Could not connect. Try another network and a new link.'),30000)
}catch(e){finish(e.name==='NotAllowedError'?'Camera permission denied. Nothing shared.':e.message||'Could not connect. Try again.')}
}
</script></html>`;
