from playwright.sync_api import sync_playwright
import os,sys
def wait(page,expr):
 for _ in range(215):
  if page.evaluate(expr):return
  page.wait_for_timeout(200)
 raise AssertionError((expr,page.evaluate("[document.querySelector('#msg').innerText,document.querySelector('#hint').innerText,[...peers.values()].map(p=>[p.pc.connectionState,p.ch?.readyState,p.state]),!!audio,!!camera]")))
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8911'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--allow-loopback-in-peer-connection','--autoplay-policy=no-user-gesture-required','--no-sandbox'])
 pages=[];errors=[]
 for mobile in [False,True]:
  p=b.new_page(viewport={'width':390,'height':844} if mobile else {'width':1366,'height':768},is_mobile=mobile,has_touch=mobile)
  p.on('pageerror',lambda e:errors.append(e.stack));p.on('dialog',lambda d:d.accept())
  p.goto(url);p.set_default_timeout(16000);pages.append(p)
  if os.getenv('LAB_RELAY'):p.add_init_script("""window.addEventListener('DOMContentLoaded',()=>{document.querySelector('#relay').value='turn:127.0.0.1:3478';document.querySelector('#relayUser').value='test';document.querySelector('#relayPass').value='test-only'})""");p.reload()
 a,z=pages
 try:
  for p,my,other in [(a,'Alice','Bob'),(z,'Bob','Alice')]:
   p.fill('#name',my);p.click('#calls');p.fill('#alias',other)
  a.click('#pair');z.fill('#pairURL',a.input_value('#privateLink'));z.click('#saveBuddy');z.click('#close');a.click('#bookBack')
  a.click('.buddy button:last-child');z.wait_for_selector('#acceptCall:visible')
  assert z.evaluate('!auth&&!camera&&!audio')
  z.click('#acceptCall')
  for p in pages:
   wait(p,"[...peers.values()].some(p=>p.ch?.readyState==='open'&&p.tile.v.videoWidth>0)")
   assert p.evaluate("document.querySelector('#grid .tile:not(.self)').clientWidth>document.querySelector('#grid').clientWidth*.9")
   print('Large video',p.evaluate("[innerWidth,document.body.scrollWidth,document.querySelector('#grid').clientHeight]"))
  a.click('#fx');a.select_option('#look','sun');wait(a,'!!fx');a.click('#close');print('Filter OK')
  a.click('#screen');a.click('#startScreen');wait(a,'!!display');wait(z,"[...peers.values()][0].state.screen")
  assert z.evaluate("getComputedStyle(document.querySelector('.sharing video')).objectFit==='contain'")
  a.click('#screen');wait(z,"![...peers.values()][0].state.screen");print('Screen start, remote fit and stop OK')
  z.click('#leave');wait(a,'closed');print('Video call hangup OK')
  for p in pages:p.reload()
  z.click('#calls');z.click('.buddy button:first-of-type');a.wait_for_selector('#rejectCall:visible');a.click('#rejectCall');wait(z,'closed')
  print('Reverse voice ring, decline and contacts after reload OK')
  for p in pages:p.reload()
  a.click('#calls');a.click('.buddy button:first-of-type');z.click('#acceptCall')
  for p in pages:
   wait(p,"!!audio&&!camera&&[...peers.values()].some(p=>p.ch?.readyState==='open'&&p.state.mic&&!p.state.cam)")
  a.click('#leave');wait(z,'closed')
  print('Voice-only call and hangup OK');assert not errors,errors
 finally:
  print(errors);b.close()
