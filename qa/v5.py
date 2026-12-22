"""Two isolated Chromium profiles with synthetic devices. Set FORCE_RELAY for a local coturn lab."""
import os,subprocess,json,shutil,io,wave
from pathlib import Path
from playwright.sync_api import sync_playwright
URL=os.getenv('TEST_ORIGIN','http://127.0.0.1:8911')
relay=bool(os.getenv('FORCE_RELAY'))
def wait(p,expression):
 try:
  for _ in range(215):
   if p.evaluate(expression):return
   p.wait_for_timeout(200)
  raise AssertionError(expression)
 except Exception:
  print('failed',expression,p.evaluate("""[document.querySelector('#msg').textContent,document.querySelector('#hint').textContent,document.querySelector('#dmStatus').textContent,[...peers.values()].map(p=>[p.pc.connectionState,p.ch?.readyState,p.tile.status.textContent])]"""))
  raise
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--allow-loopback-in-peer-connection','--autoplay-policy=no-user-gesture-required','--no-sandbox'])
 errors=[]
 def client(width):
  p=b.new_page(viewport={'width':width,'height':820},is_mobile=width<720,has_touch=width<720)
  p.set_default_timeout(17000)
  if relay:p.add_init_script("""const Original=window.RTCPeerConnection;window.RTCPeerConnection=class extends Original{constructor(c){super({...c,iceTransportPolicy:'relay'})}}""")
  p.on('pageerror',lambda e:errors.append(e.stack))
  p.on('dialog',lambda d:d.accept())
  p.goto(URL)
  return p
 a,z=client(1366),client(390)
 try:
  for p,name,contact in [(a,'Alice','Bob'),(z,'Bob','Alice')]:
   p.fill('#name',name);p.click('#calls');p.fill('#alias',contact)
  a.click('#pair');z.fill('#pairURL',a.input_value('#privateLink'));z.click('#saveBuddy');a.click('#bookBack')
  for p in [a,z]:p.get_by_text('Messages ·',exact=False).click()
  a.fill('#dmText','নমস্কার');a.click('#dmSend');z.get_by_text('নমস্কার',exact=False).wait_for()
  z.click('#audioMsg');z.wait_for_timeout(1000);z.click('#finishMsg');z.wait_for_selector('#clipPreview audio')
  z.click('#dmSend');a.wait_for_selector('#thread audio')
  print('Encrypted Bengali text and voice message OK')
  for p in [a,z]:p.click('#returnBook')
  z.click('#close');a.click('.buddy button:last-child');z.click('#acceptCall')
  for p in [a,z]:
   wait(p,"[...peers.values()].some(p=>p.ch?.readyState==='open'&&p.tile.v.videoWidth>0)")
   path=p.evaluate("""async()=>{const pc=[...peers.values()][0].pc,s=await pc.getStats();const pair=[...s.values()].find(v=>v.type==='candidate-pair'&&v.nominated&&v.state==='succeeded');return [s.get(pair.localCandidateId).candidateType,s.get(pair.remoteCandidateId).candidateType]}""")
   print('Selected ICE path',path)
   if relay:assert path==['relay','relay']
  a.click('#more');a.click('#verify');z.click('#more');z.click('#verify')
  code=lambda p:p.inner_text('#records').splitlines()[-1]
  assert code(a)==code(z) and len(code(a))==29
  for p in [a,z]:p.click('#close')
  print('DTLS verification codes agree')
  a.click('#more');a.click('#record')
  wait(a,"!!rec && rec.state==='recording'")
  wait(z,"!!consent")
  a.wait_for_timeout(1700)
  with a.expect_download() as video:z.click('#recbar button')
  path=video.value.path();assert path.stat().st_size>10000
  assert path.read_bytes()[:4]==b'\x1aE\xdf\xa3'
  if shutil.which('ffprobe'):
   tracks=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type','-of','json',str(path)]))['streams']
   assert {s['codec_type'] for s in tracks}=={'audio','video'}
   print('WebM contains audio and video streams')
  wait(a,'!rec&&!pending')
  print('Permission, recording, revoke, WebM download',path.stat().st_size)
  a.click('#more');a.click('#codeBtn');a.select_option('#language','JavaScript')
  a.fill('#editor','console.log(6 * 7)');a.click('#runJS')
  wait(a,"document.querySelector('#outJS').innerText==='42'")
  a.fill('#editor','while (true) {}');a.click('#runJS')
  wait(a,"!document.querySelector('#runJS').disabled")
  print('JS sandbox result and loop interruption',a.inner_text('#outJS')[:95]);a.click('#close')
  sound=io.BytesIO()
  with wave.open(sound,'wb') as f:
   f.setparams((1,2,8000,0,'NONE',''));f.writeframes(bytes(160000))
  for p in [a,z]:
   p.click('#more');p.click('#together')
   p.set_input_files('#localMedia',{'name':'shared.wav','mimeType':'audio/wav','buffer':sound.getvalue()})
   wait(p,"document.querySelector('#player').readyState>=2")
  a.evaluate("document.querySelector('#player').play()")
  wait(z,"!document.querySelector('#player').paused")
  a.wait_for_timeout(800);a.evaluate("document.querySelector('#player').pause()")
  wait(z,"document.querySelector('#player').paused")
  print('Local music sync play/pause OK')
  a.click('#close');z.click('#close')
  a.evaluate("""window.Translator={create:async o=>({translate:async t=>{if(o.sourceLanguage==='bn'&&o.targetLanguage==='hi'&&t==='নমস্কার')return 'नमस्ते';throw Error()}})}""")
  a.evaluate("window.spoken=[];window.speechSynthesis.getVoices=()=>[];window.speechSynthesis.speak=u=>window.spoken.push([u.lang,u.text]);void 0")
  a.click('#more');a.click('#cc');a.click('#translate');a.click('#readAloud');a.click('#close')
  z.evaluate("sendAll({type:'caption',text:'নমস্কার',lang:'bn-IN'})")
  wait(a,"document.querySelector('#caption').innerText.includes('नमस्ते')")
  assert a.evaluate("window.spoken[0]")==['hi-IN','नमस्ते']
  print('Mocked Bengali to Hindi translation routing OK')
  z.click('#more');z.click('#moveBtn');z.wait_for_selector('#moveURL:visible');url=z.input_value('#moveURL')
  third=client(1024);third.fill('#code',url);third.click('#join')
  wait(third,"!!directCall&&!audio&&!camera&&[...peers.values()].some(p=>p.ch?.readyState==='open')")
  wait(z,'closed');third.click('#leave');wait(a,'closed')
  print('Private handoff and hangup OK')
  assert not errors,errors
 finally:
  print('Browser errors',errors);b.close()
