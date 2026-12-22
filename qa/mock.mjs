import {DatabaseSync} from 'node:sqlite';import fs from 'node:fs';import assert from 'node:assert/strict';
const meetings=(await import('../meetings.js')).meetings;
let db=new DatabaseSync(':memory:');db.exec(fs.readFileSync('web/migrations/0002_meetings.sql','utf8'));let DB={prepare:q=>({bind:(...p)=>({run:()=>({meta:db.prepare(q).run(...p)}),first:()=>db.prepare(q).get(...p)})}),batch:a=>a.map(x=>x.run())};
import {JSDOM} from 'jsdom';
import rtc from '@roamhq/wrtc';
const {RTCVideoSource,RTCVideoSink,RTCAudioSource,RTCAudioSink}=rtc.nonstandard;
let source=new RTCVideoSource(),sound=new RTCAudioSource();
function client(name){
const win=new JSDOM(fs.readFileSync('index.html','utf8').replace('<script src="/static/v5.js"></script>',()=>'<script>'+fs.readFileSync('web/v5.js','utf8')+'</script>'),{url:'https://test/app',runScripts:'dangerously',beforeParse(w){
w.HTMLCanvasElement.prototype.getContext=()=>({beginPath(){},moveTo(){},lineTo(){},stroke(){},clearRect(){}});
w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};w.HTMLMediaElement.prototype.play=async()=>{};
let endpoints=globalThis.endpoints??=new Map();
w.RTCPeerConnection=class {
 constructor(){this.id=crypto.randomUUID();endpoints.set(this.id,this);this.iceGatheringState='complete';this.ts=[]}
 addTransceiver(kind){let t={sender:{async replaceTrack(t){this.track=t}},receiver:{track:{kind}}};this.ts.push(t);return t}
 getTransceivers(){return this.ts}
 createDataChannel(){return this.ch={readyState:'connecting'}}
 createOffer(){return {type:'offer',sdp:'v=0\na=candidate:'+this.id}}
 createAnswer(){return {...this.createOffer(),type:'answer'}}
 setLocalDescription(d){this.localDescription=d}
 setRemoteDescription(d){let other=endpoints.get(d.sdp.split(':')[1]);if(d.type==='offer'){this.addTransceiver('audio');this.addTransceiver('video');this.ondatachannel({channel:this.createDataChannel()})}else{
 for(let [a,b] of [[this,other],[other,this]]){a.ch.readyState='open';a.ch.send=data=>setTimeout(()=>b.ch.onmessage({data}),1);a.connectionState='connected';a.ch.onopen()}}}
 close(){this.connectionState='closed'}
};
w.MediaStream=rtc.MediaStream;w.navigator.mediaDevices={getUserMedia:async opt=>new rtc.MediaStream([opt.audio?sound.createTrack():source.createTrack()])};
w.AbortController=AbortController;w.fetch=(url,opts)=>meetings(new Request('https://test'+url,opts),DB);
}}).window;
win.document.getElementById('name').value=name;return s=>win.eval(s)
}
const wait=t=>new Promise(r=>setTimeout(r,t));
let a=client("Alpha"),b=client("Beta"),c=client("Cara"),d=client("Dev");
await a("enter(true)");console.log(a("$('msg').textContent"));for(let x of [b,c,d])await x("$('code').value='"+a("auth.room")+"';enter(false)");
for(let j=0;j<30;j++){await wait(500);if([a,b,c,d].every(x=>x("peers.size===3&&[...peers.values()].every(p=>p.ch?.readyState==='open')")))break}
for(let x of [a,b,c,d])console.log(x("[...peers.values()].map(p=>[p.pc.connectionState,p.ch?.readyState,p.tile.status.textContent])"));
a("$('close').click();$('text').value='hello';$('send').click();$('hand').click()");
await wait(400);
for(let x of [b,c,d])assert(x("$('messages').textContent.includes('hello')"));
console.log('group chat OK');
assert.equal(a("visits.size"),4);a("$('summary').click()");assert(a("$('records').textContent.includes('hello')"));
a("sendAll({type:'board',lines:[[20,20,40,40,'#1c2231']]});sendAll({type:'caption',text:'Meeting tomorrow',lang:'en-IN'})");
await wait(100);
for(let x of [b,c,d]){assert.equal(x('strokes.length'),1);assert(x("$('caption').textContent.includes('tomorrow')"))}
b("sendAll({type:'clear'})");await wait(80);assert.equal(c('strokes.length'),1);
a("$('erase').click()");await wait(80);assert.equal(c('strokes.length'),0);
a("pending=true;nonce='x';approved.clear();extra([...peers.values()][0],{type:'allow',rid:'x'});");assert.equal(a('approved.size'),1);assert(!a('rec'));a("extra([...peers.values()][1],{type:'decline'})");assert(!a('pending'));console.log('attendance, highlights, whiteboard permissions, shared captions, recording refusal OK');
let p=b("peers.get('"+a("auth.id")+"')");assert(p.state.hand);
await a("media('cam')");await a("media('mic')");await wait(200);assert(p.state.cam&&p.state.mic);
let vt=a('camera'),at=a('audio'),vCount=0,aCount=0;
let vs=new RTCVideoSink(vt),as=new RTCAudioSink(at);vs.onframe=()=>vCount++;as.ondata=()=>aCount++;
for(let i=0;i<25;i++){source.onFrame({width:320,height:240,data:new Uint8ClampedArray(320*240*1.5).fill(128)});sound.onData({samples:new Int16Array(480).fill(33),sampleRate:48000,bitsPerSample:16,channelCount:1,numberOfFrames:480});await wait(12)}
vs.stop();as.stop();console.log('Local generated media only',vCount,aCount);assert(vCount>0&&aCount>0);
await a("media('mic')");await a("media('cam')");await wait(300);assert(!p.state.cam&&!p.state.mic);
a("end('Done',true)");await wait(3200);assert(b('closed')&&c('closed'));console.log('End, mic, video OK');process.exit(0)
