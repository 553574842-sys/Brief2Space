import http from 'node:http'
import fs from 'node:fs'
import {randomUUID} from 'node:crypto'
import {join} from 'node:path'
import {load} from './project.mjs'
import {deliver} from './delivery.mjs'
import {response,envelope} from './protocol.mjs'
export function serve(root){
const token=randomUUID()

load(root)
let url
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('X-Frame-Options','DENY')
 res.setHeader('Content-Type','application/json; charset=utf-8')
 try{
  if(req.headers.host!==url.host||!req.url.startsWith('/'+token+'/'))throw Error('未授权')
  const name=req.url.slice(token.length+2)
  if(req.method==='GET'&&name===''){
   res.setHeader('Content-Type','text/html; charset=utf-8')
   return res.end(fs.readFileSync(join(root,'index.html')))
  }
  if(req.method==='GET'&&name==='state')return res.end(JSON.stringify(deliver('state',{},root)))
  if(req.method==='GET'&&name==='history')return res.end(JSON.stringify(deliver('history',{},root)))
  if(req.method!=='POST'||name!=='edit'||req.headers.origin!==url.origin||req.headers['content-type']!=='application/json')throw Error('请求无效')
  let raw=''
  req.setEncoding('utf8')
  for await(const chunk of req){raw+=chunk;if(raw.length>200000)throw Error('操作太大')}
  const a=JSON.parse(raw)
  if(!['modify','history'].includes(a.action)||a.action==='history'&&!a.data?.restore||!a.projectId||!a.requestId||a.data?.preview)throw Error('需要完整的写入请求')
  const result=deliver(a.action,a,root,undefined,true)
  if(!result.ok)res.statusCode=409
  res.end(JSON.stringify(result))
 }catch(e){res.statusCode=409;res.end(JSON.stringify(response(envelope('modify',{}),'rejected',null,null,{code:'HTTP',message:e.message})))}
})

return new Promise((resolve,reject)=>{
 server.once('error',reject)
 server.listen(0,'127.0.0.1',()=>{
  url=new URL('http://127.0.0.1:'+server.address().port+'/'+token+'/')
  resolve({url:url.href,close:()=>server.close()})
 })
})
}
