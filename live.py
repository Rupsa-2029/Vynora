import subprocess,json,os
origin=os.getenv('TEST_ORIGIN','http://127.0.0.1:8911')
def api(op,**a):
 raw=subprocess.check_output(["curl","-sS","--max-time","20",origin+("/api/session" if op in ["create","join","transfer"] else "/api/meet"),"-H","Content-Type: application/json","-d",json.dumps(dict(a,op=op))]); print(op,len(raw),flush=True)
 if not raw.startswith(b"{"): print(raw[:180])
 x=json.loads(raw);assert "message" not in x,x.get("message");return x
h=api('create',name='Host')
try:
 b=api('join',room=h['room'],name='Guest')
 assert len(api('sync',**h)['members'])==2
 api('signal',**b,to=h['id'],kind='offer',sdp='v=0')
 assert api('sync',**h)['inbox'][0]['from']==b['id']
 api('lock',**h,locked=True)
 api('remove',**h,to=b['id'])
finally: api('leave',**h)
