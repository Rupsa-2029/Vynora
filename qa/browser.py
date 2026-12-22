def wait_for(page,expr):
 for i in range(90):
  if page.evaluate(expr):return
  page.wait_for_timeout(180)
 raise AssertionError(expr)
from playwright.sync_api import sync_playwright
import os,sys
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8911'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),headless=True,args=['--allow-loopback-in-peer-connection','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'])
 pages=[]
 for mobile in (False,True):
  c=b.new_context(viewport={'width':390,'height':844} if mobile else {'width':1366,'height':768},is_mobile=mobile,has_touch=mobile)
  p=c.new_page();pages.append(p)
  if os.getenv('LAB_RELAY'):p.add_init_script("""const RTC=window.RTCPeerConnection;window.RTCPeerConnection=class extends RTC{constructor(c){super({...c,iceTransportPolicy:'relay'})}}""")
  p.on('pageerror',lambda e:print('page error',e.stack[:260]))
  p.on('console',lambda e:print(e.type,e.text[:150]) if e.type=='error' else None)
  p.goto(url,timeout=45000);p.set_default_timeout(17000)
  p.fill('#name','Phone' if mobile else 'Laptop')
  if os.getenv('LAB_RELAY'):
   p.click('#fx');p.click('#checkMic');p.wait_for_timeout(500);print('Mic check',p.evaluate("document.querySelector('#meter').value"));p.click('#checkMic');p.select_option('#quality','low');p.click('summary:nth-child(1)' if False else '#studio summary');p.fill('#relay','turn:127.0.0.1:3478');p.fill('#relayUser','test');p.fill('#relayPass','test-only');p.click('#close')
  for k in ['mic','cam']:p.click('#'+k);p.wait_for_selector('#'+k+'.on')
  p.wait_for_timeout(1300)
  print('preview',mobile,p.evaluate('[document.body.scrollWidth,innerWidth,document.querySelector("video").videoWidth]'))
 a,z=pages
 a.check('#gate');a.click('#start');a.wait_for_selector('#roomcode:visible');code=a.input_value('#roomcode')
 from urllib.parse import parse_qs,urlparse
 for dest,key in [('wa','text'),('tg','url')]:
  invite=parse_qs(urlparse(a.get_attribute('#'+dest,'href')).query)[key][0]
  assert invite.endswith('/#join='+code);print(dest,'invite OK')
 a.click('#close')
 try:
  z.fill('#code',url+'/#join='+code);z.click('#join')
  wait_for(z,"inLobby===true&&peers.size===0")
  a.click('#people');a.get_by_role('button',name='Admit',exact=True).click();a.click('#close')
  wait_for(z,"!inLobby");print('Approval gate OK')
  for i in range(20):
   a.wait_for_timeout(2000)
   status=[p.evaluate('[...peers.values()].map(x=>[x.pc.connectionState,x.pc.iceGatheringState,x.tile.status.textContent,x.tile.v.videoWidth,x.ch?.readyState])') for p in pages]
   print(status)
   if all(s and s[0][3]>0 and s[0][4]=='open' for s in status):break
  for p in pages:print(p.evaluate('''async()=>{let out=[];for(const {pc} of peers.values())for(const x of(await pc.getStats()).values())if(x.type==='inbound-rtp')out.push([x.kind,x.bytesReceived,x.framesDecoded,x.totalAudioEnergy]);return out}'''))
  assert all(s and s[0][3]>0 for s in status)
  if all(s and s[0][3]>0 for s in status):
   a.click('#chat');a.fill('#text','Vynora test');a.click('#send');z.click('#chat');z.get_by_text('Vynora test',exact=False).last.wait_for();z.click('#close');a.click('#close');print('chat OK')
   z.click('#audioOnly');z.wait_for_timeout(1200);assert a.evaluate('Array.from(peers.values()).every(p=>p.state.audioOnly&&!p.v.track)');print('audio only OK')
   z.click('#audioOnly');z.wait_for_timeout(1000);assert a.evaluate('Array.from(peers.values()).every(p=>!p.state.audioOnly&&p.v.track)');print('video resumed OK')
   z.click('#mic');a.wait_for_timeout(3200);assert a.evaluate("Array.from(peers.values()).every(p=>!p.state.mic&&!p.state.cam)");print("mute and camera stop OK")
   a.click('#invite');a.click('#qr');a.wait_for_selector('#qrView:visible');a.click('#close');print('QR rendered')
   for p in pages:
    p.click('#more');p.click('#classBtn')
   a.fill('#question','Two plus two?');a.fill('#choices','3\n4');a.fill('#correct','2');a.click('#launch')
   z.click('#quizView button:last-child');wait_for(a,'votes.size===1');a.click('#reveal');wait_for(z,"quiz.result.includes('1/1')")
   a.click('#assign');z.wait_for_selector('#submitWork:visible');z.fill('#reply','My assignment');z.click('#submitWork');wait_for(a,'submissions.size===1')
   z.fill('#reply','My doubt');z.click('#doubt');wait_for(a,"document.getElementById('answers').textContent.includes('My doubt')");print('Quiz, grade, submission and question OK')
   for p in pages:
    p.click('#close');p.click('#more');p.click('#codeBtn')
   a.route('https://raw.githubusercontent.com/**',lambda r:r.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*'},body='print(10)'))
   a.once('dialog',lambda d:d.accept());a.click('#githubTools summary');a.fill('#githubURL','https://github.com/example/demo/blob/main/demo.py');a.click('#githubLoad')
   wait_for(z,"document.querySelector('#editor').value==='print(10)'");print('Mock GitHub import and sync OK')
   a.fill('#editor','hello');wait_for(z,"document.querySelector('#editor').value==='hello'")
   a.select_option('#driver',index=1);wait_for(z,"!document.querySelector('#editor').readOnly")
   z.fill('#editor','print(42)');wait_for(a,"document.querySelector('#editor').value==='print(42)'")
   a.fill('#lineNo','1');a.click('#inspect');wait_for(z,"document.querySelector('#focusLine').textContent.includes('42')");print('Editor sync, control handover and debug line OK')
   for p in pages:
    p.click('#close');p.click('#more');p.click('#filesBtn')
   a.set_input_files('#pick',{'name':'demo.txt','mimeType':'text/plain','buffer':b'hello world'*5000});a.click('#fileSend');z.click('#inbox button');wait_for(z,"document.querySelector('#inbox').textContent.includes('Save demo.txt')")
   with z.expect_download() as down:z.click('#inbox button')
   assert down.value.path().read_bytes()==b'hello world'*5000;print('File byte comparison OK')
   for p in pages:p.click('#close')
   a.click('#more');a.click('#memBtn');a.fill('#marker','Decision: study algorithms');a.click('#bookmark');a.fill('#findText','algorithms');assert 'Decision' in a.inner_text('#timeline');a.click('#cards');a.wait_for_selector('#timeline details');a.click('#close');print('Memory & cards OK')
   a.evaluate("usedBytes=26000000;document.querySelector('#budget').value='25';checkBudget()");wait_for(a,'onlyAudio');a.click('#audioOnly');print('Data limit OK')
   z.click('#more');z.click('#moveBtn');z.wait_for_selector('#moveURL:visible')
   transfer=z.input_value('#moveURL')
   t=b.new_page()
   if os.getenv('LAB_RELAY'):
    t.add_init_script("""const RTC=window.RTCPeerConnection;window.RTCPeerConnection=class extends RTC{constructor(c){super({...c,iceTransportPolicy:'relay'})}}""")
   t.goto(url)
   if os.getenv('LAB_RELAY'):
    t.click('#fx');t.click('#studio summary');t.fill('#relay','turn:127.0.0.1:3478');t.fill('#relayUser','test');t.fill('#relayPass','test-only');t.click('#close')
   t.fill('#code',transfer);t.click('#join');wait_for(t,"auth&&!audio&&!camera");wait_for(z,'closed');wait_for(t,"[...peers.values()].some(p=>p.ch?.readyState==='open')");print('Guest transfer and old session shutdown OK')
 finally:
  a.evaluate("end('Done',true)");a.wait_for_timeout(2000);b.close()
