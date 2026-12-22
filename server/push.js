import {sendNotification} from 'web-push'
import {hash} from './db.js'
const valid=x=>typeof x==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(x)
const providers=['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com','wns.windows.com']
export function validSubscription(s){
  try{
    const url=new URL(s.endpoint)
    return s.endpoint.length<2048 && url.protocol==='https:' && !url.username && !url.password && !url.port &&
      (providers.includes(url.hostname)||url.hostname.endsWith('.notify.windows.com')||url.hostname.endsWith('.push.apple.com')) &&
      /^[\w-]{87}$/.test(s.keys.p256dh) && /^[\w-]{22}$/.test(s.keys.auth)
  }catch{return false}
}
function vapid(){
  const {VAPID_PUBLIC_KEY:publicKey,VAPID_PRIVATE_KEY:privateKey,VAPID_SUBJECT:subject}=process.env
  return publicKey && privateKey && subject ? {publicKey,privateKey,subject} : null
}
export async function register(db,{op,device,subscription,addresses}){
  if(op==='pushConfig')return {key:vapid()?.publicKey||null}
  if(!valid(device)||!Array.isArray(addresses)||addresses.length>40||!addresses.every(valid))return null
  if(addresses.length && (!validSubscription(subscription)||!vapid()))return null
  const id=hash(device)
  const writes=[db.prepare('DELETE FROM devices WHERE device=?').bind(id)]
  for(const address of new Set(addresses)){
    writes.push(db.prepare('INSERT INTO devices VALUES(?,?,?,?)').bind(hash(address),id,JSON.stringify(subscription),Date.now()+90*86400000))
  }
  await db.batch(writes)
  return {registered:writes.length-1}
}
export async function notifyDevices(db,address,room,kind,expires,send=sendNotification){
  const vapidDetails=vapid()
  if(!vapidDetails)return
  const {rows}=await db.execute('SELECT device,subscription FROM devices WHERE address=? AND expires>? ORDER BY expires DESC LIMIT 10',hash(address),Date.now())
  await Promise.allSettled(rows.map(async row=>{
    const subscription=JSON.parse(row.subscription)
    if(!validSubscription(subscription))return
    try{
      await send(subscription,JSON.stringify({kind,room,address,expires}),{vapidDetails,TTL:kind==='ring'?45:60,urgency:'high',timeout:2500})
    }catch(e){
      if([404,410].includes(e.statusCode))await db.execute('DELETE FROM devices WHERE device=? AND subscription=?',row.device,row.subscription)
    }
  }))
}
