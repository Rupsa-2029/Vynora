import { createClient } from '@libsql/client'
import { createHash } from 'node:crypto'

export const schema = [
  'CREATE TABLE IF NOT EXISTS rooms(guest TEXT PRIMARY KEY,host TEXT UNIQUE NOT NULL,offer TEXT NOT NULL,answer TEXT,expires INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS meetings(code TEXT PRIMARY KEY,payload TEXT NOT NULL,expiry INTEGER NOT NULL,rev INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS devices(address TEXT,device TEXT,subscription TEXT NOT NULL,expires INTEGER NOT NULL,PRIMARY KEY(address,device))',
  'CREATE INDEX IF NOT EXISTS by_device ON devices(device)',
  'CREATE TABLE IF NOT EXISTS limits(bucket TEXT PRIMARY KEY,hits INTEGER,expires INTEGER)',
  'CREATE TABLE IF NOT EXISTS mail(seq INTEGER PRIMARY KEY AUTOINCREMENT,thread TEXT NOT NULL,packet TEXT NOT NULL,expires INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS by_thread ON mail(thread,seq)'
]
export const hash = value => createHash('sha256').update(value).digest('hex')
let connection
async function connect() {
  const {VYNORA_DB_URL:url, VYNORA_DB_TOKEN:authToken} = process.env
  if (!url || (process.env.VERCEL && (!/^(https|libsql):\/\//.test(url) || !authToken)))
    throw Error('Missing shared database configuration')
  const client = createClient({url,authToken})
  await client.batch(schema,'write')
  const result = r => ({meta:{changes:r.rowsAffected}})
  return {
    execute:(sql,...args)=>client.execute({sql,args}),
    prepare:sql=>({bind:(...args)=>({
      sql,args,
      first:async()=>(await client.execute({sql,args})).rows[0],
      run:async()=>result(await client.execute({sql,args}))
    })}),
    batch:async statements=>(await client.batch(statements.map(({sql,args})=>({sql,args})),'write')).map(result)
  }
}
export function database(){
  return connection ??= connect().catch(e=>{connection=null;throw e})
}
// Shared atomic limit, including across function instances. No raw IP storage.
export async function allowed(db,req,action,max){
  const minute=Math.floor(Date.now()/60000)
  const ip=process.env.VERCEL ? req.headers['x-vercel-forwarded-for'] : req.socket?.remoteAddress
  const key=hash([ip||'local',minute,action].join('|'))
  const {rows}=await db.execute('INSERT INTO limits VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits',key,minute+2)
  if(rows[0].hits===1){
    await db.batch(['DELETE FROM limits WHERE expires < ?','DELETE FROM devices WHERE expires < ?','DELETE FROM mail WHERE expires < ?','DELETE FROM meetings WHERE expiry < ?','DELETE FROM rooms WHERE expires < ?'].map((q,i)=>db.prepare(q).bind(i?Date.now():minute)))
  }
  return rows[0].hits<=max
}
