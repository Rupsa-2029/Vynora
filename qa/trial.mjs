import assert from 'node:assert/strict'
import {BlobPreconditionFailedError} from '@vercel/blob'
import {trial,TrialFull} from '../server/trial.js'
import {allowed} from '../server/db.js'
import {meetings} from '../meetings.js'

const files=new Map()
let writes=0
const storage={
  async get(path,options){
    assert.equal(options.access,'private')
    assert.equal(options.useCache,false)
    assert.equal(options.headers['accept-encoding'],'identity')
    const f=files.get(path)
    if(!f)return null
    return {statusCode:200,blob:{etag:f.etag,size:Buffer.byteLength(f.data)},stream:new Response(f.data).body}
  },
  async put(path,data,options){
    assert.equal(options.access,'private')
    const f=files.get(path)
    if(f&&!options.allowOverwrite)throw Error('Blob already exists')
    if(f&&options.ifMatch!==f.etag)throw new BlobPreconditionFailedError()
    files.set(path,{data,etag:String(++writes)})
  }
}
const run=fn=>trial('calls',fn,storage)
const call=body=>run(async db=>{
  const req=new Request('https://example.org/api/meet',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})
  const r=await meetings(req,db)
  return {status:r.status,...await r.json()}
})
const direct=crypto.randomUUID()
const racers=await Promise.all(['Caller A','Caller B'].map(name=>call({op:'create',name,direct})))
assert.deepEqual(racers.map(r=>r.status).sort(),[200,409])
const {room,key}=racers.find(r=>r.status===200)
assert.equal((await call({op:'listen',addresses:[direct]})).room,room)
const answers=await Promise.all(['Phone','Laptop'].map(name=>call({op:'join',name,room,direct})))
assert.deepEqual(answers.map(r=>r.status).sort(),[200,403])
const before=writes
const state=await call({op:'sync',room,key})
assert.equal(state.members.length,2)
assert.equal(writes,before)
await call({op:'leave',room,key})
assert.equal((await call({op:'sync',room,key})).status,410)
const req={headers:{},socket:{remoteAddress:'127.0.0.1'}}
assert.equal(await run(db=>allowed(db,req,'create',1)),true)
assert.equal(await run(db=>allowed(db,req,'create',1)),false)
const mail=fn=>trial('mail',fn,storage)
const send=db=>db.execute('INSERT INTO mail(thread,packet,expires) VALUES(?,?,?) RETURNING seq','t','opaque',1).rows[0].seq
assert.equal(await mail(send),1)
await mail(db=>db.execute('DELETE FROM mail'))
assert.equal(await mail(send),2)
await assert.rejects(run(db=>db.execute('INSERT INTO meetings VALUES(?,?,?,0)','x','y'.repeat(2000000),1)),TrialFull)
assert.equal((await run(db=>db.execute('SELECT * FROM meetings'))).rows.length,0)
console.log('Private trial storage, simultaneous calls, first answer, quiet sync, throttling, cursors and failed writes passed')
