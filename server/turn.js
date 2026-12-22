import {createHmac,randomUUID} from 'node:crypto'

// coturn TURN REST time-limited credentials. Server secret never leaves this module.
export function issueRelay(env=process.env,now=Date.now()){
  const secret=env.TURN_SHARED_SECRET
  const urls=(env.TURN_URLS||'').split(',').map(x=>x.trim()).filter(x=>
    /^turns?:[a-z0-9.-]+:(?:3478|5349|443)(?:\?transport=(?:tcp|udp))?$/i.test(x))
  if(!urls.length || !secret || secret.length<32)return []
  const username=Math.floor(now/1000)+14700+':'+randomUUID()
  return [{urls, username, credential:createHmac('sha1',secret).update(username).digest('base64')}]
}
