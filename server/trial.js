// Opt-in, low-volume Vercel backend. One private, versioned snapshot per
// workload keeps large chat attachments out of the call signaling path.
import {DatabaseSync} from 'node:sqlite'
import {setTimeout as delay} from 'node:timers/promises'
import {get, put, BlobPreconditionFailedError} from '@vercel/blob'
import {schema} from './db.js'

const tables = {calls:['meetings','devices','rooms','limits'],mail:['mail','limits']}
const limits = {calls:2_000_000,mail:6_000_000}
export class TrialFull extends Error {}

function restore(sqlite, names, state){
  for(const sql of schema) sqlite.exec(sql)
  if(!state) return
  if(state.version!==1) throw Error('Unknown snapshot version')
  for(const name of names){
    const n=sqlite.prepare('SELECT * FROM '+name).columns().length
    const insert=sqlite.prepare('INSERT INTO '+name+' VALUES('+Array(n).fill('?').join(',')+')')
    for(const row of state[name]) insert.run(...row)
  }
  // Preserve a reader's cursor even after all previous messages expire.
  if(state.seq){
    sqlite.exec("DELETE FROM sqlite_sequence WHERE name='mail'")
    sqlite.prepare("INSERT INTO sqlite_sequence VALUES('mail',?)").run(state.seq)
  }
}

function snapshot(sqlite,names){
  const state={version:1,seq:sqlite.prepare("SELECT seq FROM sqlite_sequence WHERE name='mail'").get()?.seq}
  for(const name of names){
    const rows=sqlite.prepare('SELECT * FROM '+name)
    rows.setReturnArrays(true)
    state[name]=rows.all()
  }
  return JSON.stringify(state)
}

function adapter(sqlite){
  const changes=sqlite.prepare('SELECT changes() AS n')
  return {
    heartbeatMs:20000,
    execute(sql,...args){
      const rows=sqlite.prepare(sql).all(...args)
      return {rows,rowsAffected:changes.get().n}
    },
    prepare:sql=>({bind:(...args)=>({
      first:()=>sqlite.prepare(sql).get(...args),
      run:()=>({meta:sqlite.prepare(sql).run(...args)})
    })}),
    batch:statements=>statements.map(s=>s.run())
  }
}

// Each attempt gets an isolated SQLite view. Publish only after all statements
// succeed. A losing writer replays the entire request on the newest revision.
// Never send a notification or return a room key from an uncommitted attempt.
export async function trial(kind,work,storage={get,put}){
  const path='vynora/v1/'+kind+'.json'
  for(let attempt=0;attempt<6;attempt++){
    // Conditional writes need the source ETag, not a compressed variant.
    const file=await storage.get(path,{access:'private',useCache:false,headers:{'accept-encoding':'identity'}})
    if(file && (file.statusCode!==200 || !file.blob.etag || file.blob.size>limits[kind]))
      throw Object.assign(Error('Invalid snapshot'),{code:'INVALID_SNAPSHOT'})
    const state=file?await new Response(file.stream).json():null
    const sqlite=new DatabaseSync(':memory:')
    try{
      restore(sqlite,tables[kind],state)
      const total=sqlite.prepare('SELECT total_changes() AS n')
      const before=total.get().n
      const result=await work(adapter(sqlite))
      if(total.get().n===before) return result
      const data=snapshot(sqlite,tables[kind])
      if(Buffer.byteLength(data)>limits[kind]) throw new TrialFull()
      try{
        await storage.put(path,data,{
          access:'private',addRandomSuffix:false,contentType:'application/octet-stream',
          allowOverwrite:!!file,...(file?{ifMatch:file.blob.etag}:{})
        })
        return result
      }catch(error){
        // A simultaneous first write may report a plain "already exists".
        if(!(error instanceof BlobPreconditionFailedError) &&
           (file || !/already exists/i.test(error.message))) throw error
      }
    }finally{sqlite.close()}
    await delay(30+Math.random()*60*(attempt+1))
  }
  throw Object.assign(Error('Concurrent changes, retry later'),{code:'REVISION_CONFLICT'})
}
