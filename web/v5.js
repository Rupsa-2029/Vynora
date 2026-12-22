'use strict'
const native=window.VynoraAndroid
const bytesTo64=bytes=>{
 let raw=''
 for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384))
 return btoa(raw)
}
const from64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
const newSecret=()=>bytesTo64(nacl.randomBytes(32)).replace(/\+/g,'-').replace(/\//g,'_').slice(0,43)
function showOwnPair(c){
 if(!confirm('Show a private link for your own second device? Anyone with it can answer as you and read messages.'))return
 $('privateLink').value=joinBase+'/#contact='+c.in+'.'+c.out+(c.secret?'.'+c.secret:'')
 $('pairHelp').textContent='Paste into Add a contact on your other device. Save as '+c.alias+'. Keep this link private.'
 popup('paired','Pair my other device')
}

// Web Push or a user-controlled Android foreground listener.
function displayAlerts(){
 $('alerts').textContent=book.alerts?'Turn off call alerts':'Enable call alerts'
 $('callSetup').textContent=book.quiet?'Incoming calls paused.':book.alerts?
  (native?'Android listener enabled. Check the persistent notification.':'Push requested. Delivery depends on system settings.') :
  (native?'Optional listener uses battery and data until stopped.':'On iPhone, first add this site to your Home Screen and open it there.')
}
async function refreshAlerts(interactive=false){
 const addresses=book.alerts&&!book.quiet?book.list.map(c=>c.in):[]
 if(!book.alerts&&!book.device&&!native)return
 try{
  if(native?.listen){
   native.listen(JSON.stringify(addresses));displayAlerts();return
  }
  if(!webClient||!('serviceWorker' in navigator)||!window.PushManager||!window.Notification)throw Error('Open in a browser with Web Push support.')
  if(interactive&&book.alerts&&await Notification.requestPermission()!=='granted')throw Error('Allow notifications in browser settings.')
  const reg=await navigator.serviceWorker.register('/sw.js')
  await navigator.serviceWorker.ready
  let sub=await reg.pushManager.getSubscription()
  if(book.alerts&&!sub){
   if(!interactive)throw Error('Enable alerts again to renew this device.')
   const {key}=await api('pushConfig')
   if(!key)throw Error('Server needs Web Push keys. Keep Vynora open for calls.')
   sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:from64(key)})
  }
  book.device??=crypto.randomUUID()
  await api('subscribe',{device:book.device,addresses,subscription:sub?.toJSON()})
  if(!book.alerts){await sub?.unsubscribe();delete book.device}
  saveBook();displayAlerts()
 }catch(e){
  if(interactive){book.alerts=!book.alerts;saveBook()}
  displayAlerts();$('callSetup').textContent=e.message
 }
}
$('alerts').onclick=async()=>{
 if(!book.alerts&&!book.list.length)return note('Pair a contact first.')
 if(!book.alerts&&book.quiet)return note('Resume incoming calls first.')
 if(!book.alerts&&native&&!confirm('Run a background call listener with a persistent notification? This uses battery and data.'))return
 $('alerts').disabled=true;book.alerts=!book.alerts;saveBook()
 try{await refreshAlerts(true)}finally{$('alerts').disabled=false}
}
navigator.serviceWorker?.addEventListener('message',e=>{if(e.data==='check-call'){if(closed)location.reload();else checkCalls()}})
document.addEventListener('visibilitychange',()=>{if(loadedBook&&!document.hidden)checkCalls()})
function androidAlertState(on){
 book.alerts=on;saveBook();displayAlerts()
 if(!on)$('callSetup').textContent='Listener stopped or permission denied.'
}

async function saveRecording(blob){
 if(!blob.size)throw Error()
 const name='Vynora-'+Date.now()+(blob.type==='video/mp4'?'.mp4':'.webm'),info=$('saveinfo')
 if(window.readVynoraContacts&&blob.type==='video/webm'){
  const result=await fetch('/save',{method:'POST',headers:{'Content-Type':blob.type},body:blob})
  if(!result.ok)throw Error()
  info.textContent='Saved in '+await result.text();return
 }
 const save=async()=>{
  if(native?.beginVideo){
   if(!native.beginVideo(name,blob.size))return note('Storage unavailable or another save is active.')
   try{
    for(let i=0;i<blob.size;i+=131072){
     const part=new Uint8Array(await blob.slice(i,i+131072).arrayBuffer())
     if(!native.videoChunk(bytesTo64(part)))throw Error()
    }
    native.finishVideo(true)
   }catch{native.finishVideo(false);note('Could not prepare the recording.')}
  }else saveBlob(blob,name)
 }
 info.replaceChildren(document.createTextNode('Recording ready · '+(blob.size/1e6).toFixed(1)+' MB '),button('Save video',save))
 if(!native&&navigator.canShare){
  const file=new File([blob],name,{type:blob.type})
  if(navigator.canShare({files:[file]}))info.append(button('Save to Files / Share',()=>navigator.share({files:[file]}).catch(()=>{})))
 }
 await save()
 note('Recording ready. Check Downloads or choose a save location.')
}

// Captions are sent by the consenting speaker. Translation runs on the receiving device.
for(const [id,label] of [['gu','Gujarati'],['kn','Kannada'],['ml','Malayalam'],['pa','Punjabi'],['ur','Urdu']]){
 $('lang').add(new Option(label,id+'-IN'));$('targetLang').add(new Option(label,id))
}
$('sourceLang').innerHTML=$('lang').innerHTML
$('sourceLang').value='bn-IN';$('targetLang').value='hi'
$('listenRemote').onclick=()=>{
 if(!directCall||!peers.size)return note('Use this in a connected personal call.')
 sendAll({type:'requestCaptions',lang:$('sourceLang').value})
 $('speechmsg').textContent='Waiting for the speaker to start sharing captions.'
}
const sayStatus=msg=>{$('speechmsg').textContent=msg}
let utterance=null
function originalVolume(){
 for(const p of peers.values())if(p.originalVolume!=null){
  (p.speaker||p.tile.v).volume=p.originalVolume;delete p.originalVolume
 }
}
function silenceTranslation(){
 utterance=null;window.speechSynthesis?.cancel();originalVolume()
}
function speakTranslation(text,lang){
 if(!readAloud||$('listenMode').value==='original'||!window.speechSynthesis)return
 silenceTranslation()
 const u=utterance=new SpeechSynthesisUtterance(text)
 u.lang=lang+'-IN'
 const voices=speechSynthesis.getVoices()
 const match=voices.find(v=>v.lang.toLowerCase().split(/[-_]/)[0]===lang)
 if(voices.length&&!match){sayStatus('Install a voice for this language. Subtitles are still available.');return}
 if(match)u.voice=match
 u.onstart=()=>{
  if(u!==utterance||$('listenMode').value!=='quiet')return
  for(const p of peers.values()){
   const v=p.speaker||p.tile.v
   p.originalVolume=v.volume;v.volume*=.15
  }
 }
 u.onend=u.onerror=()=>{if(u===utterance)originalVolume()}
 speechSynthesis.speak(u)
}
$('listenMode').onchange=silenceTranslation
$('readAloud').onclick=()=>{
 if(!window.speechSynthesis)return note('Voice output unavailable.')
 readAloud=!readAloud
 if(!readAloud)silenceTranslation()
 $('readAloud').textContent=readAloud?'Stop reading translations':'Read translated captions aloud'
}
$('translate').onclick=async()=>{
 if(translator){
  Object.values(translator).forEach(t=>t.then(m=>m.destroy?.()).catch(()=>{}))
  translator=null;silenceTranslation()
  $('sourceLang').disabled=$('targetLang').disabled=false
  $('translate').textContent='Enable translation';sayStatus('Original subtitles only.');return
 }
 if(!window.Translator)return sayStatus('This device lacks the on-device translator. Try desktop Chrome. Original captions still work.')
 const sourceLanguage=$('sourceLang').value.split('-')[0],targetLanguage=$('targetLang').value
 if(sourceLanguage===targetLanguage)return sayStatus('Choose two different languages.')
 $('translate').disabled=true
 $('sourceLang').disabled=$('targetLang').disabled=true
 sayStatus('Preparing the language pack. A download may be required.')
 try{
  const model=await Translator.create({sourceLanguage,targetLanguage})
  if(closed){model.destroy?.();return}
  translator={[sourceLanguage]:Promise.resolve(model)}
  $('translate').textContent='Disable translation'
  sayStatus('Ready. Ask the other person to share captions in the selected language.')
 }catch{
  $('sourceLang').disabled=$('targetLang').disabled=false
  sayStatus('This language pair or model download is unavailable on this device.')
 }finally{$('translate').disabled=false}
}
async function translatedCaption(name,text,lang,own=false){
 logLine(name,text)
 const box=$('caption'),line=name+' · '+text,cache=translator
 box.hidden=false;box.textContent=line
 clearTimeout(capTimer);capTimer=setTimeout(()=>box.hidden=true,9000)
 if(!cache||own||typeof lang!=='string')return
 const model=cache[lang.split('-')[0]]
 if(!model)return sayStatus('Match “Other person speaks” to their captions.')
 try{
  const translated=await (await model).translate(text)
  if(closed||cache!==translator||box.textContent!==line)return
  box.textContent=line+'  /  '+translated;box.hidden=false
  clearTimeout(capTimer);capTimer=setTimeout(()=>box.hidden=true,9000)
  speakTranslation(translated,$('targetLang').value)
 }catch{sayStatus('Translation failed. Showing original captions.')}
}

// A random secret in the private link is independent of both signaling addresses.
// Only sealed bytes and a pseudonymous mailbox ID leave this device.
let thread=null,clip=null,clipRecord=null,dmTimer
const supportedMedia=/^(image\/(png|jpeg|webp)|audio\/(ogg|mpeg|mp4|webm|wav)|video\/(mp4|webm))$/
function leaveThread(){
 clearTimeout(dmTimer)
 if(clipRecord){if(clipRecord.state!=='inactive')clipRecord.stop();clipRecord=null}
 for(const url of thread?.urls||[])URL.revokeObjectURL(url)
 thread=null;clip=null
 $('thread').replaceChildren();$('dmText').value=$('attachment').value='';$('clipPreview').replaceChildren()
 $('finishMsg').hidden=true
}
function renderMail(t,{seq,packet}){
 t.after=seq
 try{
  const data=from64(packet),nonce=data.subarray(0,24)
  const bytes=nacl.secretbox.open(data.subarray(24),nonce,t.key)
  if(!bytes)return
  const {from,text,mime,media}=JSON.parse(new TextDecoder().decode(bytes))
  const own=from===t.contact.out
  if(!own&&from!==t.contact.in)return
  const row=el('article',own?'mine':'')
  row.append(el('small','',own?'You':t.contact.alias),document.createTextNode(String(text||'').slice(0,1500)))
  if(media&&supportedMedia.test(mime)){
   const url=URL.createObjectURL(new Blob([from64(media)],{type:mime}));t.urls.push(url)
   const m=el(mime.startsWith('image/')?'img':mime.split('/')[0])
   m.controls=true;m.playsInline=true;m.preload='metadata';m.src=url;row.append(m)
  }
  $('thread').append(row);$('thread').scrollTop=$('thread').scrollHeight
 }catch{}
}
async function pollMail(t){
 if(thread!==t||t.busy)return
 clearTimeout(dmTimer);t.busy=true
 try{
  for(let i=0;i<30&&thread===t;i++){
   const {message}=await api('readMail',{thread:t.id,after:t.after})
   if(!message||thread!==t)break
   renderMail(t,message)
  }
 }catch{$('dmStatus').textContent='Unable to fetch messages. Retrying…'}
 finally{
  t.busy=false
  if(thread===t)dmTimer=setTimeout(()=>pollMail(t),5000)
 }
}
function openThread(contact){
 if(!contact.secret)return note('Re-pair using a new 5.0 link to enable encrypted messages.')
 leaveThread();popup('personal',contact.alias)
 const key=from64(contact.secret),id=Array.from(nacl.hash(key).slice(0,32),x=>x.toString(16).padStart(2,'0')).join('')
 thread={key,id,contact,after:0,urls:[]}
 $('dmStatus').textContent='';$('returnBook').hidden=closed
 pollMail(thread)
}
$('returnBook').onclick=()=>{leaveThread();openBook()}
$('panel').addEventListener('close',()=>{if(thread&&(!$('panel').open||$('personal').hidden))leaveThread()})
$('dmSend').onclick=async()=>{
 const t=thread,text=$('dmText').value.trim(),file=clip||$('attachment').files[0]
 if(!t||clipRecord||(!file&&!text))return
 const mime=file?.type.split(';')[0]
 if(file&&(!supportedMedia.test(mime)||file.size>1200000))return note('Choose a supported photo, audio or video up to 1.2 MB.')
 $('dmSend').disabled=true
 try{
  const payload={from:t.contact.out,text,mime,media:file?bytesTo64(new Uint8Array(await file.arrayBuffer())):null}
  const nonce=nacl.randomBytes(24)
  const encrypted=nacl.secretbox(new TextEncoder().encode(JSON.stringify(payload)),nonce,t.key)
  const packet=bytesTo64(nonce)+bytesTo64(encrypted)
  if(thread!==t)return
  await api('postMail',{thread:t.id,packet})
  if(thread!==t)return
  clip=null;$('clipPreview').replaceChildren();$('dmText').value=$('attachment').value=''
  $('dmStatus').textContent='Sent';pollMail(t)
 }catch(e){note(e.message)}finally{$('dmSend').disabled=false}
}
async function recordMessage(video){
 const t=thread
 if(!t||clipRecord||!window.MediaRecorder)return note('Finish the current clip or attach a recording.')
 if(!confirm('Record '+(video?'video and audio':'audio')+' for up to 15 seconds? Review it before sending.'))return
 let stream
 try{
  stream=await navigator.mediaDevices.getUserMedia({audio:true})
  if(video){
   const visual=await navigator.mediaDevices.getUserMedia({video:{width:320,height:240,frameRate:15}})
   for(const track of visual.getVideoTracks())stream.addTrack(track)
  }
  if(thread!==t||clipRecord){stream.getTracks().forEach(k=>k.stop());return}
  const r=clipRecord=new MediaRecorder(stream,{videoBitsPerSecond:310000,audioBitsPerSecond:48000}),parts=[]
  r.ondataavailable=e=>parts.push(e.data)
  const timer=setTimeout(()=>{if(r.state!=='inactive')r.stop()},15000)
  r.onstop=()=>{
   clearTimeout(timer);stream.getTracks().forEach(k=>k.stop())
   if(thread!==t)return
   clipRecord=null;$('finishMsg').hidden=true
   clip=new Blob(parts,{type:r.mimeType.split(';')[0]})
   const preview=el(video?'video':'audio')
   preview.src=URL.createObjectURL(clip);t.urls.push(preview.src);preview.controls=true;preview.playsInline=true
   $('clipPreview').replaceChildren(preview,button('Discard',()=>{clip=null;$('clipPreview').replaceChildren()}))
   $('dmStatus').textContent='Review, then tap Send.'
  }
  r.start();$('finishMsg').hidden=false;$('dmStatus').textContent='Recording…'
 }catch{stream?.getTracks().forEach(k=>k.stop());clipRecord=null;note('Could not record. Check permissions.')}
}
$('audioMsg').onclick=()=>recordMessage(false)
$('videoMsg').onclick=()=>recordMessage(true)
$('finishMsg').onclick=()=>{if(clipRecord?.state==='recording')clipRecord.stop()}
function mailRecording(){return !!clipRecord}

// Meeting controls.
const reactions=['👏','❤️','😂','👍','🎉','🙋']
function react(name,emoji){
 const node=el('span','burst',emoji)
 node.setAttribute('aria-label',name+' reacted '+emoji)
 node.style.left=(15+Math.random()*65)+'%'
 document.body.append(node);setTimeout(()=>node.remove(),2100)
}
for(const emoji of reactions)$('emoji').append(button(emoji,()=>{
 sendAll({type:'reaction',emoji});$('panel').close();react('You',emoji)
}))
function prepareTools(){
 $('groups').hidden=!!directCall||!host||!!bigRoom
 $('switchPeer').hidden=!directCall
 $('verify').hidden=!!bigRoom
 $('moveBtn').hidden=!!bigRoom||!!currentGroup
 $('listenRemote').hidden=!directCall
 $('record').hidden=!!bigRoom||!!currentGroup||!window.MediaRecorder||(!host&&!directCall)
 $('output').textContent=native?.bluetooth?'Bluetooth / speaker':'Audio output'
}
$('mini').onclick=async()=>{
 $('panel').close()
 try{
  if(native?.pip)return native.pip()
  if(document.pictureInPictureElement)return await document.exitPictureInPicture()
  const v=[...peers.values()].find(p=>!p.tile.v.hidden&&p.tile.v.videoWidth)?.tile.v
  if(!v)return note('Wait for someone to share video.')
  if(v.requestPictureInPicture)await v.requestPictureInPicture()
  else if(v.webkitSupportsPresentationMode?.('picture-in-picture'))v.webkitSetPresentationMode('picture-in-picture')
  else throw Error()
 }catch{note('Picture in picture unavailable on this device.')}
}
$('output').onclick=async()=>{
 if(native?.bluetooth)return native.bluetooth()
 if(!navigator.mediaDevices?.selectAudioOutput)return openDevices()
 try{
  const device=await navigator.mediaDevices.selectAudioOutput()
  await listDevices()
  if(![...$('speakerDevice').options].some(o=>o.value===device.deviceId))$('speakerDevice').add(new Option(device.label,device.deviceId))
  $('speakerDevice').value=device.deviceId;$('speakerDevice').onchange()
 }catch{note('Choose a speaker or Bluetooth headset in system settings.')}
}
$('switchPeer').onclick=()=>{
 if(!directCall||!sendAll({type:'flipRequest'}))return note('Wait for the other person.')
 note('Requested camera switch.')
}
$('verify').onclick=async()=>{
 const codes=[]
 for(const p of peers.values()){
  const fingerprints=[p.pc.localDescription,p.pc.remoteDescription].map(d=>d?.sdp.match(/a=fingerprint:sha-256 ([0-9:a-f]+)/i)?.[1])
  if(!fingerprints.every(Boolean))continue
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(fingerprints.sort().join('|')))
  const code=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('').slice(0,24).match(/.{4}/g).join(' ')
  codes.push(p.tile.name+'\n'+code)
 }
 notes('Verify encrypted media','Compare each code privately over a separate trusted channel. If a code differs, hang up. Recheck after moving a call.\n\n'+(codes.join('\n\n')||'Waiting for a connected peer.'))
}
let lastChange=0
function networkChanged(){
 if(!auth||closed||bigRoom||!navigator.onLine||Date.now()-lastChange<4000)return
 lastChange=Date.now()
 for(const p of peers.values()){
  if(auth.id<p.id&&p.pc.signalingState==='stable'){
   p.retries=0
   restartPeer(p)
  }else if(p.ch?.readyState==='open')safeSend(p,{type:'restart'})
 }
 recover()
}
async function restartPeer(p){
 if(auth.id>=p.id||p.pc.signalingState!=='stable'||Date.now()-(p.restarted||0)<6000)return
 p.restarted=Date.now()
 try{await transmit(p,await p.pc.createOffer({iceRestart:true}))}catch{p.retry?.(1200)}
}
navigator.connection?.addEventListener('change',networkChanged)
window.addEventListener('online',networkChanged)
const player=$('player')
let localURL='',applyingUntil=0
$('together').onclick=()=>popup('syncMedia','Watch & listen together')
$('localMedia').onchange=()=>{
 const file=$('localMedia').files[0]
 if(!file||!/^(audio|video)\//.test(file.type))return note('Choose a local audio or video file.')
 if(localURL)URL.revokeObjectURL(localURL)
 player.src=localURL=URL.createObjectURL(file)
 $('playInfo').textContent='Ready. Play, pause or seek to sync. Close this panel to keep listening.'
}
function signalPlayback(){
 if(!localURL||closed||!Number.isFinite(player.duration)||Date.now()<applyingUntil)return
 sendAll({type:'playback',time:player.currentTime,duration:player.duration,paused:player.paused})
}
for(const event of ['play','pause','seeked'])player.addEventListener(event,signalPlayback)
$('syncNow').onclick=signalPlayback
function receiveTools(p,x){
 if(x.type==='restart'&&!bigRoom)restartPeer(p)
 if(x.type==='reaction'&&reactions.includes(x.emoji)&&Date.now()-(p.lastEmoji||0)>450){
  react(p.tile.name,x.emoji);p.lastEmoji=Date.now()
 }
 if(x.type==='playback'&&Number.isFinite(x.time)&&Number.isFinite(x.duration)&&x.time>=0&&x.time<=x.duration){
  if(!localURL||!Number.isFinite(player.duration)||Math.abs(player.duration-x.duration)>1)return note('Choose the same file in Watch / listen to sync.')
  applyingUntil=Date.now()+650
  if(Math.abs(player.currentTime-x.time)>.35)player.currentTime=x.time
  if(x.paused)player.pause()
  else player.play().catch(()=>note('Tap Play to allow playback.'))
  $('playInfo').textContent='Synced with '+p.tile.name
 }
 if(!directCall||!['requestCaptions','flipRequest'].includes(x.type)||Date.now()-(p.promptAt||0)<4000)return
 p.promptAt=Date.now()
 if(x.type==='flipRequest'){
  if(camera&&!display&&!onlyAudio&&confirm('Switch your active camera for '+p.tile.name+' now?'))media('flip')
  return
 }
 const option=[...$('lang').options].find(o=>o.value===x.lang)
 if(!cc&&option&&audio&&confirm(p.tile.name+' requests '+option.text+' subtitles. Your speech service may process audio online. Share captions until you stop or mute?')){
  $('lang').value=x.lang;$('speak').click()
  if(cc)note('Captions on. Stop in More → Captions or mute your mic.')
  else note($('speechmsg').textContent)
 }
}
$('groups').onclick=()=>{
 $('assignGroups').replaceChildren()
 allMembers.forEach((m,i)=>{
  const label=el('label','',m.name)
  const select=el('select')
  select.dataset.member=m.id
  for(const n of [1,2])select.add(new Option('Group '+n,n))
  select.value=m.group||i%2+1;label.append(select);$('assignGroups').append(label)
 })
 $('splitNow').hidden=!!currentGroup
 $('mergeNow').hidden=!currentGroup
 popup('breakouts','Breakout rooms')
}
async function changeGroups(split){
 if(pending||rec||consent)return note('Stop recording first.')
 if(split&&new Set(split.map(m=>m.group)).size!==2)return note('Use both groups.')
 try{await api('groups',{split});$('panel').close()}catch(e){note(e.message)}
}
$('splitNow').onclick=()=>changeGroups([...$('assignGroups').querySelectorAll('select')].map(s=>({id:s.dataset.member,group:+s.value})))
$('mergeNow').onclick=()=>changeGroups(null)
function resetGroup(group){
 stopRecording();if(consent)withdraw()
 for(const p of peers.values()){clearTimeout(p.retryTimer);p.pc.close();p.tile.box.remove()}
 peers.clear();currentGroup=group;wipe();driver='';revision++
 quiz=assignment=offered=null;votes.clear();submissions.clear();$('editor').value=''
 $('inbox').replaceChildren();$('messages').replaceChildren();$('panel').close()
 $('hint').textContent=group?'Breakout group '+group+' · Private to this group':'Main meeting'
 note($('hint').textContent)
}
$('runJS').onclick=()=>{
 if($('language').value!=='JavaScript')return note('Select JavaScript to run code.')
 const code=$('editor').value
 if(!code.trim()||!confirm('Run the visible JavaScript in a local sandbox?'))return
 const worker=new Worker('/static/runner.js'),out=$('outJS')
 out.hidden=false;out.textContent='Running…';$('runJS').disabled=true
 const finish=text=>{clearTimeout(timer);worker.terminate();out.textContent=text;$('runJS').disabled=false}
 const timer=setTimeout(()=>finish('Execution timed out.'),4500)
 worker.onmessage=e=>finish(e.data);worker.onerror=()=>finish('Runner unavailable.')
 worker.postMessage(code)
}
function finishTools(){
 silenceTranslation();if(localURL)player.pause()
 if(localURL)URL.revokeObjectURL(localURL)
 native?.callActive?.(false)
}
let requestedAndroidRoom=''
function answerAndroidCall(room){
 if(!addressPattern.test(room)||auth||closed)return
 requestedAndroidRoom=room
 setTimeout(()=>{requestedAndroidRoom=''},20000)
 if(ring?.room===room)startPrivate(ring.contact,true,ring)
 else if(loadedBook)checkCalls()
}
