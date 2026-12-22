import {DatabaseSync} from 'node:sqlite';import fs from 'node:fs';import assert from 'node:assert/strict';
const meetings=(await import('./meetings.js')).meetings;
let db=new DatabaseSync(':memory:');db.exec(fs.readFileSync('web/migrations/0002_meetings.sql','utf8'));let DB={prepare:q=>({bind:(...p)=>({run:()=>({meta:db.prepare(q).run(...p)}),first:()=>db.prepare(q).get(...p)})}),batch:a=>a.map(x=>x.run())};
const api=async(op,a={},status=200)=>{let r=await meetings(new Request("https://localhost/api/meet",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({...a,op})}),DB);assert.equal(r.status,status);return r.json()};
let h=await api("create",{name:'A'}),room=h.room,b=await api("join",{room,name:"B"});
await api("lock",{...b,locked:true},403);await api("lock",{...h,locked:true});await api('join',{room},400);await api("lock",h);
await Promise.all([api('join',{room}),api('join',{room})]);await api('join',{room},400);
await api('signal',{...h,to:b.id,kind:'offer',sdp:'v=0'});let r=await api('sync',b);assert.equal(r.inbox.length,1);assert.equal(r.members.length,4);assert(!JSON.stringify(r).includes(h.key));assert.equal((await api('sync',b)).inbox.length,0);
await api('remove',{...h,to:b.id});await api('sync',b,410);await api('leave',h);await api('join',{room},410);console.log('Meeting tests passed')

const leader=await api('create',{approval:true})
const guest=await api('join',{room:leader.room,name:'Guest'})
assert.equal(guest.pending,true)
assert.deepEqual((await api('sync',guest)).members,[])
await api('signal',{...guest,to:leader.id,kind:'offer',sdp:'v=0'},410)
await api('admit',{...guest,to:guest.id},410)
const waiting=await api('sync',leader)
assert.deepEqual(waiting.waiting,[{id:guest.id,name:'Guest'}])
await api('admit',{...leader,to:guest.id})
assert.equal((await api('sync',guest)).members.length,2)
const denied=await api('join',{room:leader.room})
await api('deny',{...leader,to:denied.id})
await api('sync',denied,410)
await api('ticket',leader).then(async({ticket})=>{
 const request={room:leader.room,ticket}
 const changed=await api('transfer',request)
 assert(changed.owner)
 assert.notEqual(changed.id,leader.id)
 await api('sync',leader,410)
 await api('transfer',request,403)
 assert.equal((await api('sync',guest)).members[0].id,changed.id)
 await api('leave',changed)
})
console.log('Waiting-room isolation, admission, denial and single-use host transfer passed')

const addr=crypto.randomUUID(),caller=await api('create',{direct:addr,name:'Caller',voice:true})
await api('create',{direct:addr},409)
assert.deepEqual(await api('listen',{addresses:[crypto.randomUUID()]}),{})
const ring=await api('listen',{addresses:[addr]})
assert.equal(ring.voice,true);assert.equal(ring.room,caller.room)
await api('join',{room:ring.room},403)
await api('decline',{room:ring.room,direct:crypto.randomUUID()},403)
const receiver=await api('join',{room:ring.room,direct:addr})
assert.equal((await api('sync',caller)).members.length,2)
await api('join',{room:ring.room,direct:addr},403)
assert.deepEqual(await api('listen',{addresses:[addr]}),{})
await api('leave',receiver);await api('sync',caller,410)
const busy=await api('create',{direct:addr})
await api('decline',{room:busy.room,direct:addr});await api('sync',busy,410)
const cancel=await api('create',{direct:addr})
await api('leave',cancel);assert.deepEqual(await api('listen',{addresses:[addr]}),{})
console.log('Contact ringing, duplicate, isolation, two-person limit, decline, cancel and hangup passed')
