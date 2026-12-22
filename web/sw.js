self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()))
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
async function callNotification({room,address,kind,expires}){
  const tag='vynora-'+room
  if(kind==='cancel'){
    for(const n of await registration.getNotifications({tag}))n.close()
    return
  }
  if(kind!=='ring'||Date.now()>=expires)return
  // A call can have been answered on another device while push was in flight.
  const response=await fetch('/api/meet',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'listen',addresses:[address]})})
  if(!response.ok||(await response.json()).room!==room)return
  const windows=await clients.matchAll({type:'window',includeUncontrolled:true})
  if(windows.some(w=>w.focused&&new URL(w.url).pathname==='/')){for(const w of windows)w.postMessage('check-call');return}
  await registration.showNotification('Incoming Vynora call',{
    tag,body:'Open Vynora to answer. Your mic and camera stay off until you accept.',
    icon:'/icon-192.png',vibrate:[300,200,300,200,300],data:{room,address,expires},
    actions:[{action:'open',title:'Open call'},{action:'decline',title:'Decline'}]
  })
}
self.addEventListener('push',event=>event.waitUntil(callNotification(event.data.json())))
self.addEventListener('notificationclick',event=>{
  event.notification.close()
  const {room,address,expires}=event.notification.data
  event.waitUntil((async()=>{
    if(Date.now()>expires)return
    if(event.action==='decline'){
      await fetch('/api/meet',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'decline',direct:address,room})})
      return
    }
    const tabs=await clients.matchAll({type:'window',includeUncontrolled:true})
    const tab=tabs.find(t=>new URL(t.url).pathname==='/')
    if(tab){await tab.focus();tab.postMessage('check-call')}
    else await clients.openWindow('/')
  })())
})
