import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {gateway} from './gateway.js'
process.env.VYNORA_DB_URL ||= 'file:vynora.sqlite'
const types={html:'text/html',js:'application/javascript',css:'text/css',webmanifest:'application/manifest+json',png:'image/png',wasm:'application/wasm'}
createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,'http://localhost').pathname
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('Referrer-Policy','no-referrer')
    if(/^\/api\/(session|meet|camera)$/.test(path)){
      const parts=[]
      let size=0
      for await(const part of req){
        if((size+=part.length)>1900000){res.writeHead(413);return res.end()}
        parts.push(part)
      }
      req.body=JSON.parse(Buffer.concat(parts).toString()||'{}')
      res.status=code=>{res.statusCode=code;return res}
      res.json=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data))}
      return await gateway(path.slice(5))(req,res)
    }
    const file=path==='/'?'/index.html':path==='/camera/'?'/camera/index.html':path
    if(!/^\/(static\/[-\w.]+|camera\/index.html|index.html|sw.js|app.webmanifest|icon-(192|512).png)$/.test(file))throw Error()
    const bytes=await readFile('dist'+file)
    res.setHeader('Content-Type',types[file.split('.').pop()]||'application/octet-stream')
    res.end(bytes)
  }catch{res.writeHead(404);res.end()}
}).listen(Number(process.env.PORT||8911),'127.0.0.1',()=>console.log('Vynora local server ready'))
