import {designTools,compact} from './design-tools.mjs'
import {desktopWire,parameters} from './desktop-wire.mjs'
import {apply as core} from './index.mjs'
import {load} from './project.mjs'
import {serve} from './board-service.mjs'
import {currentLayout} from './overview-state.mjs'
import fs from 'node:fs'
import {join,basename} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash,randomUUID} from 'node:crypto'
import {execFile} from 'node:child_process'
import {homedir} from 'node:os'
const read=f=>fs.readFileSync(f,'utf8')
const sha=s=>createHash('sha256').update(s).digest('hex')
const guide=read(new URL('./desktop-prompt.txt',import.meta.url))
const hints={
 brief2space_open:' 同时返回全楼组团总览 layout 与上一版差异 changedSincePrevious。只看布局时 data.room 传「组团总览」。画布坐标 x 向右增大，y 向下增大。',
 brief2space_modify:' 用户明确要求更换全楼房间关系图构图时，单独用 {composition:英文ID}，中心放射 radial、横向轴线 axis、分簇弧线 cluster。只在用户要求换样式时用单个 op {preset:英文ID}，陶土 clay、雪松 cedar、石墨 graphite、雾蓝 delft、勃艮第 wine、黄铜 ochre、鸢尾 iris、苔绿 lichen、夜蓝 night。移动组团用单个 op {canvas:{scope,points:[{id,x,y,locked}]}}。复制最新 layout 完整点集，不传 name，保持其他坐标与锁定不变。'
}
export function extract(bytes,signal){
 return new Promise((resolve,reject)=>{
  const child=execFile(process.env.BRIEF2SPACE_PYTHON||'python',['-B','-X','utf8',fileURLToPath(new URL('./extract-brief.py',import.meta.url))],{windowsHide:true,signal,timeout:90000,maxBuffer:8388608,encoding:'utf8'},(err,out)=>{
   try{if(err)throw Error('附件提取失败，请核查 Python 和 pdfplumber')
    const data=JSON.parse(out);if(data.error)throw Error(data.error);resolve(data)
   }catch(e){reject(e)}
  })
  child.stdin.on('error',reject);child.stdin.end(bytes)
 })
}
export function latestFiles(session){
 const latest=session.snapshotEvents().filter(e=>e.type==='user/message'&&e.data?.source?.kind==='user').at(-1)
 const parts=latest?.data?.content
 if(!Array.isArray(parts))return []
 return parts.flatMap(a=>{
  if(a.type==='file'&&a.attachment)return [a.attachment]
  if(a.type!=='text')return []
  // Native desktop file picker encodes selected local files as standalone @ references.
  const m=/^@(?:"([^"\r\n]+)"|([^\s"]+))$/.exec(a.text.trim())
  const file=m?.[1]||m?.[2]
  if(!file||!/^[A-Za-z]:[\\/][^:*\x00?<>|]+\.(pdf|txt|md|csv)$/i.test(file))return []
  return [{name:basename(file),desktopPath:file}]
 })
}
export function mount(ctx){
 const base=process.env.B2S_PROJECTS||join(process.env.DSH_HOME||join(homedir(),'.dsh'),'brief2space')
 const audit=process.env.B2S_AUDIT||join(base,'events.jsonl')
 const run=desktopWire()
 const registry=new Map(),instances=new Map(),boards=new Map(),seen=new Map()
 fs.mkdirSync(base,{recursive:true})
 const log=(event,fields={})=>{try{fs.appendFileSync(audit,JSON.stringify({time:new Date().toISOString(),event,...fields})+'\n')}catch{}}
 const sidKey=id=>sha(String(id)).slice(0,24)
 const sessionDir=id=>join(base,sidKey(id))
 function active(id){
  const d=sessionDir(id),file=join(d,'active.json')
  if(!fs.existsSync(file))return
  const {hash}=JSON.parse(read(file))
  if(!/^[a-f0-9]{64}$/.test(hash))return
  return join(d,hash,'Brief2Space')
 }
 const ready=root=>root&&fs.existsSync(join(root,'project.json'))&&fs.existsSync(join(root,'index.html'))
 function definitions(root){
  const map=new Map()
  core({tools:{register:t=>map.set(t.name,t)}},undefined,root)
  for(const tool of designTools)map.set(tool.name,tool)
  return map
 }
 function tools(root){
  if(!instances.has(root))instances.set(root,definitions(root))
  return instances.get(root)
 }
 async function receive(session,id,signal){
  const list=latestFiles(session)
  if(list.length!==1)throw Error('请在本会话中一次发送一份文字 PDF 或 TXT 任务书。')
  const ref=list[0]
  const chunks=[];let count=0
  const stream=ref.desktopPath?fs.createReadStream(ref.desktopPath,{signal}):ctx.attachments.readFileStream(ref,signal)
  for await(const bytes of stream){
   count+=bytes.length;if(count>50*1024*1024)throw Error('任务书超过 50 MB')
   chunks.push(bytes)
  }
  const raw=Buffer.concat(chunks),hash=sha(raw)
  if(!raw.subarray(0,4).equals(Buffer.from('%PDF'))&&!/\.(?:txt|md|csv)$/i.test(ref.name))throw Error('请上传文字 PDF、TXT、Markdown 或 CSV。')
  const data=await extract(raw,signal)
  signal?.throwIfAborted()
  const parent=sessionDir(id),dir=join(parent,hash),root=join(dir,'Brief2Space')
  fs.mkdirSync(dir,{recursive:true})
  const file=join(dir,'brief.txt')
  if(!fs.existsSync(file)){
   fs.writeFileSync(file,data.text,'utf8')
   fs.writeFileSync(join(dir,'source.json'),JSON.stringify({hash,name:ref.name,pages:data.pages},null,2))
  }
  const tmp=join(parent,randomUUID()+'.tmp')
  fs.writeFileSync(tmp,JSON.stringify({hash,sourceKey:sha(ref.desktopPath||ref.attachmentId||hash)}))
  fs.renameSync(tmp,join(parent,'active.json'))
  const text=read(file)
  log('attachment',{session:sidKey(id),hash,count,pages:data.pages.length,lines:text.split('\n').length})
  return {ok:true,hash,pages:data.pages,existing:ready(root)?load(root).version:null,original:text.split('\n').map((t,i)=>(i+1)+' | '+t).join('\n'),next:ready(root)?'项目已存在，请 open 读取，不要覆盖':'行号在首个竖线之前。按流程继续 parse({data:{}}) 和 requirements。无法读取的页不能推测。'}
 }
 ctx.systemPrompt.section({name:'brief2space:desktop',order:135,text:guide})
 const enabled=definitions(undefined)
 enabled.delete('brief2space_lookup')
 enabled.delete('brief2space_needs')
 enabled.set('brief2space_import',{name:'brief2space_import',description:'用户发送建筑设计任务书文件（含仅附件、无文字）时首先使用，自动读取当前会话已发送的文件，返回带行号原文。随后直接完成面积表和功能气泡图。无需传路径。',parameters:{type:'object',properties:{},additionalProperties:false},output:{schema:{type:'string'},render:(_,v)=>[{type:'text',text:v}]}})
 for(const [name,t] of enabled){
  ctx.tools.register({...t,parameters:parameters(t),description:t.description.replaceAll('requestId:"b1",','').replaceAll('selection:"low",','').replace(/requestId、(当前 )?projectId、version 和 |用新 requestId、当前 projectId、version 和 |requestId、projectId、version、/g,'')+(hints[name]||''),async execute(args,exec){
   const session=exec.agent?.session,id=session?.header?.id
   if(!id)throw Error('需要桌面会话')
   const record={session:sidKey(id),name}
   try{
    exec.signal?.throwIfAborted()
    if(name==='brief2space_import')return JSON.stringify(await receive(session,id,exec.signal))
    const root=active(id)
    if(!root)throw Error('本会话尚未导入任务书。请先用 brief2space_import 读取本次附件。')
    const current=latestFiles(session)
    if(current.length>1||current.length===1&&sha(current[0].desktopPath||current[0].attachmentId||'')!==JSON.parse(read(join(sessionDir(id),'active.json'))).sourceKey)throw Error('附件已改变，请先调用 brief2space_import。')
    const result=await run(root,tools(root).get(name),args,exec)
    if(name==='brief2space_open'&&result.ok){
     const layout=currentLayout(root,result.version)
     if(layout){const project=load(root,result.version);layout.preset=project.preset||'clay';if(project.network?.presentation==='adaptive')layout.composition=project.composition||'radial'}
     result.data=args.data?.room==='组团总览'?{layout,used:result.data.used}:{layout,...result.data}
    }
    log('tool',{...record,allocation:result.data?.allocation?.applied,ok:result.ok,status:result.status,version:result.version,error:result.error?.message?.slice(0,180),section:args.data?.section,topic:result.data?.topic,semantic:result.data?.semantic?.primary.length,revision:result.requestId})
    return JSON.stringify(compact(root,result))
   }catch(e){
    log('tool-error',{...record,error:e.message?.slice(0,195)})
    if(exec.signal?.aborted)throw e
    return JSON.stringify({ok:false,error:{message:e.message}})
   }
  }})
 }
 ctx.effect(()=>ctx.webServer.register({kind:'exact',path:'/brief2space/v1/view',auth:'required',resource:async(request,peer)=>{
  const q=new URL(request.url).searchParams,id=q.get('session')
  const reply=value=>Response.json(value,{headers:{'Cache-Control':'no-store'}})
  if(!id||id.length>240||peer?.principal&&peer.principal.kind!=='owner')return reply({})
  const session=sidKey(id)
  const state=[q.get('seen'),q.get('error')].join('|')
  if(seen.get(session)!==state){seen.set(session,state);log('client',{session,displayed:!!q.get('seen'),error:q.get('error')})}
  const root=active(id)
  if(!ready(root))return reply({})
  if(!boards.has(root)){
   boards.set(root,serve(root).then(b=>{
    const key=randomUUID()
    log('board-ready',{session,version:load(root).version,key})
    return {...b,key}
   }).catch(e=>{boards.delete(root);throw e}))
  }
  const board=await boards.get(root)
  if(q.get('seen')===board.key&&!registry.has(board.key)){registry.set(board.key,true);log('tab-opened',{session,key:board.key})}
  return reply({url:board.url+'#auto',key:board.key})
 }}))
 ctx.effect(()=>()=>{for(const board of boards.values())board.then(b=>b.close()).catch(()=>{});boards.clear();instances.clear()})
 log('mounted',{version:'0.30.0',tools:enabled.size})
}
