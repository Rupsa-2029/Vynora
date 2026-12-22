import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import router from './router.mjs'
const db=new DatabaseSync(':memory:')
for(const file of ['0001_rooms','0002_meetings'])db.exec(readFileSync('web/migrations/'+file+'.sql','utf8'))
const DB={prepare:q=>({bind:(...args)=>({run:()=>({meta:db.prepare(q).run(...args)}),first:()=>db.prepare(q).get(...args)})}),batch:rows=>rows.map(x=>x.run())}
const request=(path,data)=>router.fetch(new Request('https://localhost'+path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{}),{DB,ASSETS:{fetch:()=>new Response(readFileSync('dist/index.html'))}})
assert.match(await(await request('/')).text(),/Vynora/)
const camera=await(await request('/camera/')).text()
assert.match(camera,/Vynora/)
assert.match(camera,/camera\/#/)
const {guest,host}=await(await request('/camera/',{action:'create',sdp:'v=0 m=video'})).json()
assert.ok(guest&&host)
for(const [action,key,status] of [['offer',guest,200],['answer',guest,200],['answer',guest,410],['poll',host,200],['offer',guest,410]])
 assert.equal((await request('/camera/',{action,key,sdp:'v=0 m=video'})).status,status)
assert.ok((await(await request('/api/meet',{op:'create',name:'Host'})).json()).room)
console.log('Website, camera invitations and meeting routes passed')
const staticCamera=readFileSync('dist/camera/index.html','utf8')
assert.match(staticCamera,/fetch\('\/api\/camera'/)
const config=JSON.parse(readFileSync('vercel.json','utf8'))
assert(!config.rewrites?.length);assert(readFileSync('api/camera.js','utf8').includes("gateway('camera')"))
const html=readFileSync('dist/index.html','utf8')
assert.match(html,/Copy invite link/)
assert.match(html,/iceRestart:true/)
console.log('Static Vercel camera page, local API and meeting invitation controls passed')
