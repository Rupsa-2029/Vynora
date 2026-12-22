// Verify service worker behavior without contacting push providers.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import vm from 'node:vm'
const listeners={},shown=[],requests=[],open=[]
const room=crypto.randomUUID(),address=crypto.randomUUID()
let active=room,closed=false
const context={
 self:{addEventListener:(type,callback)=>listeners[type]=callback},
 registration:{showNotification:(title,options)=>shown.push({title,...options}),getNotifications:async({tag})=>shown.filter(n=>n.tag===tag).map(()=>({close:()=>closed=true}))},
 clients:{matchAll:async()=>[],openWindow:url=>open.push(url)},URL,
 fetch:async(url,init)=>{requests.push(JSON.parse(init.body));return Response.json({room:active})}
}
vm.runInNewContext(await readFile('web/sw.js','utf8'),context)
const push=payload=>new Promise((resolve,reject)=>listeners.push({data:{json:()=>payload},waitUntil:p=>p.then(resolve,reject)}))
const click=action=>new Promise((resolve,reject)=>listeners.notificationclick({action,notification:{...shown[0],close(){}},waitUntil:p=>p.then(resolve,reject)}))
const call={room,address,kind:'ring',expires:Date.now()+30000}
await push({...call,expires:0})
assert.equal(shown.length,0)
await push(call)
assert.equal(shown.length,1)
assert(!shown[0].body.includes(address))
await click('open')
assert.deepEqual(open,['/'])
await click('decline')
assert.deepEqual(requests.at(-1),{op:'decline',direct:address,room})
await push({...call,kind:'cancel'})
assert(closed)
active=null
await push(call)
assert.equal(shown.length,1)
console.log('Simulated service worker notification, stale ring, open, decline and cancellation passed')
