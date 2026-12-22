import assert from 'node:assert/strict'
import {generateVAPIDKeys} from 'web-push'
import {createHmac} from 'node:crypto'
import {database} from '../server/db.js'
import {notifyDevices,validSubscription} from '../server/push.js'
import {issueRelay} from '../server/turn.js'
import meet from '../api/meet.js'
import session from '../api/session.js'
import camera from '../api/camera.js'
process.env.VYNORA_DB_URL='file::memory:'
const db=await database()
const post=(fn,body,headers={})=>fn({headers:{'content-type':'application/json',...headers},method:'POST',body},{setHeader(){},status(code){this.code=code;return this},json(body){return {code:this.code,body}}})
const call=async(fn,body,code=200)=>{
 const r=await post(fn,body)
 assert.equal(r.code,code,JSON.stringify(r.body));return r.body
}
assert.deepEqual(issueRelay({}),[])
const secret=crypto.randomUUID()
process.env.TURN_SHARED_SECRET=secret
process.env.TURN_URLS='turn:relay.example.org:3478?transport=udp,turns:relay.example.org:5349?transport=tcp,https://bad'
const host=await call(session,{op:'create',name:'Host',approval:true})
const [ice]=host.iceServers
assert.equal(ice.urls.length,2)
assert(!JSON.stringify(host).includes(secret))
assert.equal(ice.credential,createHmac('sha1',secret).update(ice.username).digest('base64'))
assert(+ice.username.split(':')[0]>Date.now()/1000+14400)
const guest=await call(session,{op:'join',name:'Guest',room:host.room})
assert(guest.pending&&!guest.iceServers)
assert(!(await call(meet,{...guest,op:'sync',awaitingRelay:true})).iceServers)
await call(meet,{...host,op:'admit',to:guest.id})
assert.equal((await call(meet,{...guest,op:'sync',awaitingRelay:true})).iceServers.length,1)
await call(meet,{op:'create'},403)
assert.equal((await post(meet,{op:'listen'},{'sec-fetch-site':'cross-site'})).code,403)
await call(session,{op:'signal',name:'Test'},400)
const split=[{id:host.id,group:1},{id:guest.id,group:2}]
await call(meet,{...guest,op:'groups',split},403)
await call(meet,{...host,op:'groups',split})
assert.equal((await call(meet,{...guest,op:'sync'})).members.length,1)
await call(meet,{...guest,op:'signal',to:host.id,kind:'offer',sdp:'v=0'},400)
await call(meet,{...host,op:'groups',split:null})
assert.equal((await call(meet,{...guest,op:'sync'})).members.length,2)
console.log('Session broker, admission, coturn credentials, breakout isolation and reunion passed')
const direct=crypto.randomUUID()
const a=await call(session,{op:'create',name:'A',direct})
const b=await call(session,{op:'join',name:'B',direct,room:a.room})
const ticket=(await call(meet,{...b,op:'ticket'})).ticket
const move={op:'transfer',name:'B',room:a.room,ticket}
assert((await call(session,move)).privateCall)
await call(session,move,403)
await call(meet,{...b,op:'sync'},410)
await call(meet,{...a,op:'leave'})
const keys=generateVAPIDKeys()
Object.assign(process.env,{VAPID_PRIVATE_KEY:keys.privateKey,VAPID_PUBLIC_KEY:keys.publicKey,VAPID_SUBJECT:'mailto:test@example.org'})
const sub={keys:{p256dh:keys.publicKey,auth:'A'.repeat(22)},endpoint:'https://fcm.googleapis.com/fcm/send/test-only'}
assert(validSubscription(sub))
for(const endpoint of ['http://fcm.googleapis.com','https://fcm.googleapis.com@localhost','https://127.0.0.1','https://evil.example.org'])assert(!validSubscription({...sub,endpoint}))
const devices=[crypto.randomUUID(),crypto.randomUUID()]
for(const device of devices)await call(meet,{op:'subscribe',device,addresses:[direct],subscription:sub})
const notifications=[]
const send=async(s,p,o)=>{notifications.push(JSON.parse(p));assert.equal(o.urgency,'high')}
await notifyDevices(db,direct,a.room,'ring',Date.now()+55000,send)
assert.equal(notifications.length,2)
await call(meet,{op:'subscribe',device:devices[0],addresses:[]})
await notifyDevices(db,direct,a.room,'cancel',Date.now()+55000,send)
assert.equal(notifications.length,3)
await notifyDevices(db,direct,a.room,'ring',Date.now()+55000,async()=>{throw {statusCode:410}})
assert.equal((await db.execute('SELECT * FROM devices')).rows.length,0)
console.log('One-time private transfer, mock push fan-out, unsubscribe and stale-device removal passed')
const thread='b'.repeat(64),packet='a'.repeat(100)
await call(meet,{op:'postMail',thread,packet})
const msg=(await call(meet,{op:'readMail',thread,after:0})).message
assert.equal(msg.packet,packet)
assert.equal((await call(meet,{op:'readMail',thread,after:msg.seq})).message,null)
assert.equal((await call(meet,{op:'readMail',thread:'d'.repeat(64),after:0})).message,null)
assert((await call(camera,{action:'create',sdp:'v=0 m=video'})).guest)
console.log('Mailbox isolation and same-origin camera backend passed')
