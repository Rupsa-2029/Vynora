async function meetings(req,db,push=async()=>{}){
const send=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'no-store'}});
const error=(message,status=400)=>send({message},status);
if(req.method!=='POST'||req.headers.get('content-type')!=='application/json'||req.headers.get('sec-fetch-site')==='cross-site')return error('Invalid request');
const body=await req.text();if(body.length>52000)return error('Too large');
let data;try{data=JSON.parse(body)}catch{return error('Invalid request')}
const {op,room,key,name,to,sdp,kind}=data||{};
const id=()=>crypto.randomUUID(),valid=x=>typeof x==='string'&&/^[0-9a-f-]{36}$/.test(x);
const sql=(s,...a)=>db.prepare(s).bind(...a);
const now=Date.now(),person={id:id(),name:String(name||'Guest').trim().slice(0,28)||'Guest',key:id(),at:now,inbox:[]};
// A paired device has a random inbound address. Phone numbers and local aliases stay on device.
if(op==='listen'){
 const list=data.addresses;
 if(!Array.isArray(list)||!list.length||list.length>40||!list.every(valid))return error('Invalid inbox.');
 const keys=list.map(x=>'ring:'+x);
 const hit=await sql('SELECT r.code AS addr,r.payload AS room,r.expiry AS expiry,m.payload AS state FROM meetings r JOIN meetings m ON r.payload=m.code WHERE r.code IN ('+keys.map(()=>'?').join(',')+') AND r.expiry>? ORDER BY r.expiry LIMIT 1',...keys,now).first();
 if(!hit)return send({});
 const state=JSON.parse(hit.state);
 if(!state.direct||state.answered)return send({});
 return send({room:hit.room,address:hit.addr.slice(5),remaining:hit.expiry-now,voice:state.voice})
}
if(op==='create'){
const code=id(),state={members:[person],locked:false,approval:data.approval===true,waiting:[]};
if(data.direct){
 if(!valid(data.direct))return error('Invalid contact.');
 state.direct=data.direct;state.voice=data.voice===true;state.approval=false;state.until=now+55000;
 // The address reservation and room are created in one transaction.
 const writes=await db.batch([sql('DELETE FROM meetings WHERE expiry<?',now),
  sql('INSERT OR IGNORE INTO meetings VALUES(?,?,?,0)','ring:'+state.direct,code,state.until),
  sql('INSERT INTO meetings SELECT ?,?,?,0 WHERE EXISTS (SELECT 1 FROM meetings WHERE code=? AND payload=?)',code,JSON.stringify(state),state.until,'ring:'+state.direct,code)]);
 if(!writes[1].meta.changes)return error('Contact already ringing.',409);
 await push(state.direct,code,'ring',state.until);
 return send({room:code,key:person.key,id:person.id})
}
await db.batch([sql('DELETE FROM meetings WHERE expiry<?',now),sql('INSERT INTO meetings VALUES(?,?,?,0)',code,JSON.stringify(state),now+14400000)]);
return send({room:code,key:person.key,id:person.id})}
if(!valid(room))return error('Check the meeting code.');
for(let retry=0;retry<12;retry++){
const row=await sql('SELECT * FROM meetings WHERE code=? AND expiry>?',room,now).first();
if(!row)return error('Meeting has ended.',410);
const state=JSON.parse(row.payload),host=state.members[0];
if(now-host.at>65000)return error('Host disconnected.',410);
state.members=state.members.filter(p=>now-p.at<65000);
state.waiting=(state.waiting||[]).filter(p=>now-p.at<65000);
let me=state.members.find(p=>p.key===key),queued=state.waiting.find(p=>p.key===key),out={};
// Keep polling read-only between heartbeats on the bandwidth-limited trial.
const quietSync=op==='sync'&&db.heartbeatMs&&(
 (me&&!me.inbox.length&&now-me.at<db.heartbeatMs)||
 (queued&&now-queued.at<db.heartbeatMs))
if(state.direct){
 if(op==='decline'&&!state.answered&&state.direct===data.direct||op==='leave'&&me){
  const changed=await sql('DELETE FROM meetings WHERE code=? AND rev=?',room,row.rev).run();
  if(!changed.meta.changes)continue;
  await sql('DELETE FROM meetings WHERE code=? AND payload=?','ring:'+state.direct,room).run();
  if(!state.answered)await push(state.direct,room,'cancel',state.until);
  return send({})
 }
 if(op==='join'){
  if(data.direct!==state.direct||state.answered||state.until<=now)return error('Private call unavailable.',403);
  state.answered=true;state.members.push(person);state.locked=true;
  const changed=await sql('UPDATE meetings SET payload=?,expiry=?,rev=rev+1 WHERE code=? AND rev=?',JSON.stringify(state),now+14400000,room,row.rev).run();
  if(!changed.meta.changes)continue;
  await sql('DELETE FROM meetings WHERE code=? AND payload=?','ring:'+state.direct,room).run();
  await push(state.direct,room,'cancel',state.until);
  return send({room,key:person.key,id:person.id})
 }
 if(!['sync','signal','ticket','transfer'].includes(op)||!state.answered&&['ticket','transfer'].includes(op))return error('Unavailable in a private call.',403);
 if(state.answered&&state.members.length!==2)return error('Call ended.',410)
}
if(op==='transfer'){
 const index=state.members.findIndex(p=>valid(data.ticket)&&p.ticket===data.ticket&&p.until>now);
 if(state.locked&&!state.direct||index<0||state.groups)return error('Transfer expired or already used.',403);
 const old=state.members[index];
 person.name=old.name;
 state.members[index]=person;
 out={room,key:person.key,id:person.id,owner:index===0,privateCall:!!state.direct,voice:!!state.voice};
}else if(queued&&op==='sync'){
 queued.at=now;
 out={pending:true,members:[],inbox:[],locked:state.locked};
}else if(queued&&op==='leave'){
 state.waiting=state.waiting.filter(p=>p!==queued);
}else if(op==='join'){
if(state.locked||state.groups)return error('Room locked by the host.');
if(state.members.length>=4)return error('Meeting full (4 people).');
if(state.approval&&state.waiting.length>=8)return error('Waiting room full.');
(state.approval?state.waiting:state.members).push(person);
out={room,key:person.key,id:person.id,pending:!!state.approval}
}else{
if(!me)return error('You are no longer in the meeting.',410);
me.at=now;
if(op==='leave'&&me===host){await sql('DELETE FROM meetings WHERE code=?',room).run();return send({})}
if(op==='leave')state.members=state.members.filter(p=>p!==me);
else if(op==='ticket'){
 if(state.locked&&!state.direct||state.groups)return error('End breakouts and unlock before transfer.');
 me.ticket=id();me.until=now+90000;out={ticket:me.ticket}
}
else if((op==='admit'||op==='deny')&&me===host){
 const applicant=state.waiting.find(p=>p.id===to);
 if(!applicant)return error('Guest left the waiting room.');
 if(op==='admit'){
  if(state.locked||state.groups||state.members.length>=4)return error('Room locked or full.');
  state.members.push(applicant)
 }
 state.waiting=state.waiting.filter(p=>p.id!==to)
}
else if(op==='lock'&&me===host)state.locked=!!data.locked;
else if(op==='remove'&&me===host&&to!==me.id)state.members=state.members.filter(p=>p.id!==to);
else if(op==='groups'&&me===host){
 const split=data.split;
 if(state.groups&&split!==null)return error('Return everyone before reassigning groups.');
 if(split!==null&&(!Array.isArray(split)||split.length!==state.members.length||!state.members.every(p=>split.some(g=>g?.id===p.id&&[1,2].includes(g.group)))))return error('Refresh the participant list.');
 state.groups=!!split;
 for(const p of state.members){
  p.group=split?split.find(g=>g.id===p.id).group:0;
  p.inbox=[];delete p.ticket
 }
}
else if(op==='sync'){
 const visible=state.members.filter(p=>!state.groups||p.group===me.group)
 out={hostId:host.id,group:me.group||0,members:visible.map(({id,name})=>({id,name})),locked:state.locked,inbox:me.inbox.filter(m=>visible.some(p=>p.id===m.from))};me.inbox=[]
if(me===host){out.roster=state.members.map(({id,name,group})=>({id,name,group}));out.approval=!!state.approval;out.waiting=state.waiting.map(({id,name})=>({id,name}))}
}else if(op==='signal'){
const peer=state.members.find(p=>p.id===to);
if(!peer||peer===me||state.groups&&peer.group!==me.group||!['offer','answer'].includes(kind)||typeof sdp!=='string'||sdp.length>42000||!sdp.startsWith('v=0'))return error('Invalid peer or signal');
peer.inbox=peer.inbox.filter(m=>m.from!==me.id);peer.inbox.push({from:me.id,kind,sdp})
}else return error('Invalid action',403)
}
if(quietSync)return send(out)
const result=await sql('UPDATE meetings SET payload=?,rev=rev+1 WHERE code=? AND rev=?',JSON.stringify(state),room,row.rev).run();
if(result.meta.changes)return send(out)
}
return error('Meeting busy. Try again.',503)
}
export {meetings}
