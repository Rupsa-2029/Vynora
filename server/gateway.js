import {database,allowed} from './db.js'
import {trial,TrialFull} from './trial.js'
import {issueRelay} from './turn.js'
import {notifyDevices,register} from './push.js'
import {meetings} from '../meetings.js'
import camera from '../web/camera.mjs'
const sessions=new Set(['join','create','transfer'])
const actions=new Set(['listen','decline','sync','signal','ticket','lock','remove','leave','admit','deny','groups','pushConfig','subscribe','postMail','readMail'])
const limited={subscribe:12,postMail:15,create:12,join:35,transfer:20}

async function mailbox(db,{op,thread,packet,after}){
  if(typeof thread!=='string'||!/^[0-9a-f]{64}$/.test(thread))return null
  if(op==='readMail'){
    if(!Number.isSafeInteger(after)||after<0)return null
    // Limit the result by bytes so even an all-video inbox fits a serverless response.
    const {rows}=await db.execute('SELECT seq,packet FROM mail WHERE thread=? AND expires>? AND seq>? ORDER BY seq LIMIT 1',thread,Date.now(),after)
    return {message:rows[0]||null}
  }
  if(typeof packet!=='string'||packet.length<56||packet.length>1800000||!/^[A-Za-z0-9+/]+=*$/.test(packet))return null
  const result=await db.execute('INSERT INTO mail(thread,packet,expires) SELECT ?,?,? WHERE (SELECT COALESCE(sum(length(packet)),0) FROM mail WHERE thread=?) + ? <= 24000000',thread,packet,Date.now()+7*86400000,thread,packet.length)
  return result.rowsAffected?{ok:true}:null
}

export const gateway=path=>async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store')
  const fail=(status,message)=>res.status(status).json({message})
  if(req.method!=='POST'||req.headers['sec-fetch-site']==='cross-site'||req.headers['content-type']?.split(';')[0]!=='application/json')return fail(403,'Invalid request.')
  const body=req.body||{}, {op,name}=body
  if(path==='session'&&(!sessions.has(op)||typeof name!=='string'||!name.trim()||name.length>28))return fail(400,'Check your name and meeting code.')
  if(path==='meet'&&!actions.has(op))return fail(403,'Unsupported action.')
  const raw=JSON.stringify(body)
  if(raw.length>(op==='postMail'?1800200:52000))return fail(413,'Request too large.')
  try{
    if(path==='meet'&&op==='pushConfig')return res.status(200).json(await register(null,body))
    const blob=process.env.VYNORA_STORAGE==='blob-trial'
    if(blob&&(process.env.VYNORA_DB_URL||process.env.VYNORA_DB_TOKEN))throw Error('Select a single storage backend')
    const run=async(kind,task)=>blob?trial(kind,task):task(await database())
    const isMail=path==='meet'&&(op==='postMail'||op==='readMail')
    const result=await run(isMail?'mail':'calls',async db=>{
      const scope=path==='camera'?'camera':op
      if((limited[scope]||scope==='camera')&&!await allowed(db,req,scope,limited[scope]||120))
        return {status:429,data:{message:'Too many requests. Please wait a minute.'}}
      if(isMail||(path==='meet'&&op==='subscribe')){
        const out=await (isMail?mailbox:register)(db,body)
        return out?{status:200,data:out}:{status:400,data:{message:'Invalid device or message, or mailbox full.'}}
      }
      const request=new Request('https://localhost/api/'+path,{method:'POST',headers:{'content-type':'application/json'},body:raw})
      const notifications=[]
      const push=(...args)=>notifications.push(args)
      const response=path==='camera'?await camera.fetch(request,{DB:db}):await meetings(request,db,push)
      const data=await response.json()
      if(path==='session'&&response.ok&&!data.pending)data.iceServers=issueRelay()
      if(path==='meet'&&op==='sync'&&response.ok&&body.awaitingRelay===true&&!data.pending)data.iceServers=issueRelay()
      return {status:response.status,data,notifications}
    })
    // Resolve recipients only after commit. Cleanup of dead endpoints also
    // goes through a fresh transaction and can't replay a sent notification.
    for(const args of result.notifications||[]){
      const db={execute:(...params)=>run('calls',conn=>conn.execute(...params))}
      await notifyDevices(db,...args).catch(()=>{})
    }
    return res.status(result.status).json(result.data)
  }catch(e){
    if(e instanceof TrialFull)return fail(507,'Trial storage is full. Please try later.')
    // Only fixed error categories go into logs. Provider messages can include private values.
    const reason=['etag','already exists','rate limit','invalid token','contenttype','if-match','ifmatch','forbidden','timed out','not allowed','failed to fetch'].find(tag=>e.message?.toLowerCase().includes(tag))
    const line=e.stack?.match(/(?:trial|gateway|meetings|db)\.js:\d+/)?.[0]
    console.error('Vynora storage operation failed',e.constructor.name,e.code||reason||'unknown',line||'unknown')
    return fail(503,'Service unavailable. Check the shared database configuration.')
  }
}
