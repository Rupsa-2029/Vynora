import os
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 p=b.new_page()
 p.on('pageerror',lambda e:print(e.stack))
 p.on('console',lambda m:print(m.text[:160]) if m.type=='error' else None)
 p.goto('http://127.0.0.1:8911')
 p.click('#cam');p.wait_for_selector('#cam.on');p.click('#fx')
 for effect in ['beauty','glasses','crown','cat','forest','ocean','studio','violet','peach']:
  p.select_option('#effect',effect)
  for _ in range(65):
   p.wait_for_timeout(220)
   if p.evaluate('!!fx||!camera'):break
  p.wait_for_timeout(500)
  print(effect,p.evaluate("[fx?.out.readyState,!!camera,document.getElementById('msg').textContent]"))
  assert p.evaluate("!!camera&&fx?.out.readyState==='live'")
 b.close()
