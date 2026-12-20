import {recordNeeds} from './needs.mjs'
import {extractRequirements,trace,progress} from './requirements.mjs'
import {scanNotes} from './completeness.mjs'
import {step,networkReport} from './functional.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {randomUUID,createHash} from 'node:crypto'
import {payloads,envelope,response,validateRequest,canonicalOps,fail} from './protocol.mjs'
import {commit,home,history,load,summary,update} from './project.mjs'
import {repair} from './fix-input.mjs'
import {areaFields} from './room-area.mjs'
import {buildPlan} from './merge.mjs'
import {outputs} from './render.mjs'
import {extract} from './schema.mjs'
import {diff,check} from './modify.mjs'
const sorted=v=>Array.isArray(v)?v.map(sorted):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sorted(v[k])])):v
const digest=x=>createHash('sha256').update(JSON.stringify(sorted(x))).digest('hex')
const exists=root=>fs.existsSync(path.join(root,'project.json'))
const record=(root,key)=>path.join(root,'requests',digest(key)+'.json')
const get=(root,key)=>JSON.parse(fs.readFileSync(record(root,key),'utf8'))
const save=(file,x)=>{
 fs.mkdirSync(path.dirname(file),{recursive:true})
 const tmp=file+'.'+randomUUID()
 fs.writeFileSync(tmp,JSON.stringify(x,null,2),{flag:'wx'})
 try{fs.renameSync(tmp,file)}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
}
function locate(root,p,id){
 for(let i=p?.version||0;i>0;i--){
  const q=i===p.version?p:load(root,i)
  if(q.delivery?.requestId===id||q.delivery?.source===id)return q
 }
}
function stale(p,root){
 const missed=[]
 for(const [file,value] of Object.entries(outputs(p))){
  if(file.endsWith('.cmd'))continue
  try{if(fs.readFileSync(path.join(root,file),'utf8')!==value)missed.push(file)}catch{missed.push(file)}
 }
 try{if(digest(load(root,p.version))!==digest(p))missed.push('history/'+p.version+'.json')}catch{missed.push('history')}
 return missed
}
const pick=(obj,shape)=>Object.fromEntries(Object.keys(shape.properties).filter(k=>obj[k]!==undefined).map(k=>[k,obj[k]]))
const roomRow=r=>pick(r.groupArea===undefined?{...r,...areaFields(r)}:r,payloads.build.properties.rooms.items)
function report(p,root,offset=0){
 const {budget:b,errors}=check(p)
 const ids=p.delivery?.claims
 const rows=ids?ids.map(id=>p.rooms.find(r=>r.id===id)).filter(Boolean):p.rooms
 return {verification:p.requirements?progress(p):undefined,network:networkReport(p),version:p.version,path:root,submitted:ids?.length??null,matched:rows.length,planning:!!p.planning,relations:p.links.length,knowledge:p.kb?{layers:p.kb.layers,semanticPages:p.kb.semantic?.primary.map(r=>r.page),topic:p.kb.topic,figures:p.kb.figures.map(x=>x.id),style:p.kb.style.id,matched:p.links.filter(x=>x.proof==='reference').length,standards:p.kb.rules.length}:undefined,selectedAreas:b.selected,trialRows:p.rooms.filter(x=>x.areaSource==="trial").length,roomTypes:p.rooms.length,
  unresolvedLinks:p.links.filter(l=>l.proof==='unmatched').map(l=>[l.from,l.to]),quantity:p.rooms.some(r=>r.n==null)?null:p.rooms.reduce((s,r)=>s+r.n,0),unknownQuantity:p.rooms.filter(r=>r.n==null).map(r=>r.name),control:b.control,heldAmount:b.heldAmount,used:b.used,roomRange:b.roomRange,gross:b.gross,estimate:b.estimate,limits:b.limits,
  adjusted:p.delivery?.adjusted||[],pending:b.pending.length,alerts:b.flags.length,errors,
  next:offset+25<rows.length?offset+25:null,rows:rows.slice(offset,offset+25).map(r=>({id:r.id,inputId:r.inputId,name:r.name,n:r.n,nMin:r.nMin,nMax:r.nMax,k:r.k,kMin:r.kMin,areaSource:r.areaSource,trialN:r.trialN,trialGroupArea:r.trialGroupArea,a:r.a,line:r.line,scope:r.scope,parent:r.parent,...areaFields(r,p.units.filter(u=>u.type===r.id))}))}
}
// Unsuccessful builds in the same project revision still contain user work.
// Claim each earlier room at most once; a corrected suffix is allowed on the same line.
function guardRetries(root,entry,plan,data){
 const normalized=name=>name.normalize('NFKC').replace(/^[xX※•·](?=[\u3400-\u9fff])/,'').replace(/\(.*?\)/g,'').replace(/\s/g,'')
 const missing=[]
 for(const file of fs.readdirSync(path.join(root,'requests'))){
  if(!file.endsWith('.json'))continue
  const old=JSON.parse(fs.readFileSync(path.join(root,'requests',file),'utf8'))
  const req=old.request
  if(req.action!=='build'||old.status!=='rejected'||old.sourceHash!==entry.sourceHash||entry.base!==old.base||!Array.isArray(req.data?.rooms))continue
  const left=[...plan.p.rooms]
  for(const [index,r]of repair(req).req.data.rooms.entries()){
   if(!r||typeof r.name!=='string'||!r.name.trim())continue
   const idx=left.findIndex(x=>x.name===r.name.trim()||r.line&&x.line===r.line&&normalized(x.name)===normalized(r.name))
   const matched=idx>=0?left.splice(idx,1)[0]:null
   if(matched&&(!(r.a>0||r.groupArea>0)||matched.a!=null)&&(!(r.unitArea>0)||matched.unitArea!=null))continue
   const excluded=data.exclusions?.some(e=>e.source===req.requestId&&e.index===index&&e.reason.trim())
   if(!excluded)missing.push({source:req.requestId,index,name:r.name,line:r.line,a:r.a,n:r.n})
  }
 }
 if(missing.length)fail('MISSING_PRIOR','此前提交的房间或已知面积缺失：'+JSON.stringify(missing.slice(0,10))+'。请用 receipt 核对并补回。确属误提时在 data.exclusions 逐项列出 source、index 和 reason。','data.rooms')
}
function bind(req,p){
 if(!p||!req.projectId||p.id!==req.projectId||p.version!==req.version)
  fail('VERSION','当前版本与提交不一致。先 open 核对，再用新 requestId 和当前 projectId、version 调用 resume 恢复原提交。')
}
function readAction(req,p,root){
 const a=req.data
 if(req.action==='requirements'){
  const text=a.text||p?.brief||fs.readFileSync(path.resolve(root,'../brief.txt'),'utf8')
  const rows=p&&!a.text&&!a.items&&p.requirements?trace(p):extractRequirements(text,a.items).filter(t=>t.kind!=='表列')
  return {sourceHash:digest(text),total:rows.length,items:rows,next:'逐项核对原文。空间与面积独立判断。补充原文未识别项用 build.data.requirements，已提取项自动追踪。可选、设施、兼用、功能不强拆。明确子空间可由程序补入。表列行由 parse 展示，建项后按行号单独追踪。外设与室外不同，不得以外设为由将 pending 改成 outdoor；设某空间但未写计入面积时保留 pending。'}
 }
 if(req.action==='parse'){
  const text=a.text||fs.readFileSync(path.resolve(root,'../brief.txt'),'utf8')
  const raw=extract(text)
  const {rooms,review,ratio,control,controls,...rest}=raw
  const format=c=>pick(c,payloads.build.properties.control)
  return {outside:scanNotes(text),instruction:'将 outside.rows 与表内项目分开核实。表外每个空间单列，分栋分层保留，面积未知不计入。核实 prompts 中未自动识别的备注，严禁将可选和占位项解释为必设。',...rest,rooms:rooms.map(roomRow),k:ratio,control:control&&format(control),controls:controls.map(format),
   hints:rooms.map(({name,line,certain,rule})=>({name,line,certain,rule})),review:review.map(([line,text])=>({line,text})),sourceHash:digest(text)}
 }
 if(req.action==='receipt'){
  if(!a.source){
   const dir=path.join(root,'requests')
   return {requests:fs.existsSync(dir)?fs.readdirSync(dir).filter(n=>n.endsWith('.json')).map(n=>{
    const x=JSON.parse(fs.readFileSync(path.join(dir,n),'utf8'))
    return {requestId:x.request.requestId,action:x.request.action,status:x.status,time:x.time}
   }).sort((x,y)=>y.time.localeCompare(x.time)).slice(0,50):[]}
  }
  const entry=get(root,a.source),q=locate(root,p,a.source)
  if(!q)return {state:entry.status,error:entry.error,request:entry.request,raw:entry.raw}
  return {state:'saved',current:p.version,...report(q,root,Math.max(a.offset||0,0))}
 }
 if(!p)fail('EMPTY','尚未建项，可用 receipt 查看之前的提交或用 build 新建')
 if(req.action==='state')return p
 if(req.action==='history')return a.compare!=null?diff(load(root,a.compare),p):history(root)
 if(req.action==='validate')return {...report(p,root),stale:stale(p,root),budget:check(p).budget}
 if(req.action==='open'){
  const match=r=>!a.room||a.room==='*'||[r.id,r.name,r.type].includes(a.room)
  return {...report(p,root),rooms:p.rooms.filter(match).map(roomRow),areaProposals:p.areaPlan?p.rooms.filter(match).map(r=>({id:r.id,original:r.original,proposal:r.proposal,quantityStatus:r.quantityStatus})):undefined,units:a.room?p.units.filter(match):undefined,control:pick(p.control,payloads.build.properties.control),controlSource:p.control.source,groups:p.groups,budget:check(p).budget,links:p.links,entrances:p.entrances,locked:p.units.filter(u=>Object.values(u.lock).some(Boolean)).map(u=>({id:u.id,lock:u.lock}))}
 }
 fail('FORMAT','未知读取操作')
}
function normalize(action,args){
 const x=structuredClone(args)
 // Keep old direct clients usable at the boundary; never treat a partial project as a valid new draft.
 if(!('data'in x)&&!('protocol'in x)){
  const {requestId,projectId,version,...rest}=x
  let data=rest
  if(action==='build'&&Object.hasOwn(rest,'project')){
   if(Object.keys(rest).length!==1)fail('FORMAT','旧版 project 不能混用其他字段')
   data=typeof rest.project==='string'?JSON.parse(rest.project):rest.project
  }
  if(action==='modify'&&typeof rest.ops==='string')data.ops=JSON.parse(rest.ops)
  const write=['build','modify','resume','needs','network','review'].includes(action)||action==='history'&&rest.restore!=null
  return envelope(action,JSON.parse(JSON.stringify({requestId:requestId??(write?'legacy-'+digest([action,x]):undefined),projectId,version,data})))
 }
 return envelope(action,x)
}
export function deliver(action,args={},root=home(),hydrate=x=>x,live=false,harness=false){
 let req=envelope(action,{}),p=null,entry,file,fd,lock,saved=false
 const writes=['build','modify','resume','needs','network','review'].includes(action)||action==='history'&&(args?.data?.restore!=null||args?.restore!=null)
 try{
  if(writes){
   fs.mkdirSync(root,{recursive:true})
   lock=path.join(root,'.delivery-lock')
   fd=fs.openSync(lock,'wx')
  }
  if(exists(root))p=load(root)
  try{req=normalize(action,args)}catch(e){
   if(writes){
    req.requestId='invalid-'+randomUUID()
    file=record(root,req.requestId)
    entry={time:new Date().toISOString(),request:req,raw:args}
   }
   fail('FORMAT',e.message)
  }
  if(!writes){
   if(req.data?.action===action)delete req.data.action
   if(req.action!==action)fail('FORMAT','操作与工具名不一致','action')
   validateRequest(req)
   const data=readAction(req,p,root)
   if(action==='validate'&&(data.stale.length||data.errors.length))return response(req,'inconsistent',data,p,{code:'STALE',message:'文件或项目校验未通过'})
   return response(req,'read',data,p)
  }
  if(!req.requestId)req.requestId='auto-'+digest([action,args])
  if(typeof req.requestId!=='string'||!/^[\p{L}\p{N}_.-]{1,100}$/u.test(req.requestId))fail('FORMAT','requestId 无效')
  const hash=digest(req),key=req.requestId
  file=record(root,key)
  if(fs.existsSync(file)){
   const prev=get(root,key)
   if(prev.hash!==hash){
    const alternate='conflict-'+hash
    save(record(root,alternate),{time:new Date().toISOString(),request:{...req,requestId:alternate},raw:req,status:'rejected',error:{code:'ID_REUSED'}})
    fail('ID_REUSED','同一 requestId 已绑定其他内容。另存供查看 '+alternate+'，请换新编号')
   }
   entry=prev
  }else{
   entry={request:req,hash,time:new Date().toISOString(),status:'received'}
   save(file,entry)
  }
  if(req.action!==action)fail('FORMAT','操作与工具名不一致','action')
  if(action==='build'&&entry.base===undefined){
   const txt=path.resolve(root,'../brief.txt')
   entry.base=p?.version??0
   entry.sourceHash=digest(fs.existsSync(txt)?fs.readFileSync(txt,'utf8'):req.data?.brief??p?.brief??'')
   save(file,entry)
  }
  const fixed=repair(req,p?!!p.planning:harness)
  if(fixed.req.data?.action===action){delete fixed.req.data.action;fixed.changes.push({field:'data.action',reason:'移除重复工具名'})}
  req=fixed.req
  validateRequest(req)
  const done=locate(root,p,key)
  if(done){
   if(done.delivery.requestId===key&&done.delivery.hash!==hash)fail('ID_REUSED','请求号冲突')
   const reply=response(req,'replayed',{...report(done,root),current:p.version},done)
   return reply
  }
  let actual=action,data=structuredClone(req.data),source
  if(action==='resume'){
   source=data.source
   bind(req,p)
   const prev=get(root,source)
   if(prev.status==='busy'||prev.error?.code==='ID_REUSED'||!['modify','build'].includes(prev.request.action)||prev.request.projectId&&prev.request.projectId!==p.id)fail('CONFLICT','仅可恢复同项目建项或修改')
   if(locate(root,p,source))fail('ALREADY_SAVED','已经写入，请用 receipt 查询原请求')
   const again=repair(prev.request,!!p.planning)
   validateRequest(again.req)
   fixed.changes.push(...again.changes)
   actual=again.req.action
   data=again.req.data
  }
  const meta={requestId:key,hash,source,action:actual,adjusted:fixed.changes}
  let result
  if(actual==='needs'){
   bind(req,p)
   const draft=structuredClone(p)
   recordNeeds(draft,data.items)
   result=commit(root,draft,p.version,'使用者与业务需求',{needs:draft.needs.length},meta)
  }else if(actual==='network'||actual==='review'){
   bind(req,p)
   const draft=step(p,data,actual==='review')
   result=commit(root,draft,p.version,actual==='network'?'组团与房间联系':'复核功能关系',{relations:draft.links.length,groups:draft.network.clusters.length},meta)
  }else if(actual==='build'){
   const txt=path.resolve(root,'../brief.txt')
   const text=fs.existsSync(txt)?fs.readFileSync(txt,'utf8'):data.brief??p?.brief??''
   if(data.brief&&data.brief!==text)fail('CONFLICT','data.brief 与 brief.txt 不同。请省略 data.brief，摘要移到 remarks，保留所有房间并换 requestId。')
   const sourceHash=digest(text)
   if(source&&get(root,source).sourceHash!==sourceHash||entry.sourceHash&&entry.sourceHash!==sourceHash)fail('CONFLICT','任务书已经改变，需重新核对提交')
   entry.sourceHash=sourceHash
   save(file,entry)
   if(p||req.projectId||req.version)bind(req,p)
   const hydrated=hydrate({...data,brief:text})
   if(harness&&hydrated.kb&&data.planning&&!p&&data.links?.length)fail('FORMAT','面积与功能分析分步保存。请去除 links 并换 requestId 建项，再调用 network。')
   const plan=buildPlan(hydrated,p)
   guardRetries(root,{...entry,base:p?.version??0},plan,data)
   Object.assign(meta,{claims:plan.claims,adjusted:[...fixed.changes,...plan.adjusted]})
   if(p?.needs&&!plan.p.needs)throw Error('补交会丢失需求清单，请用 modify 局部修改')
   if(!p)Object.assign(plan.p,{id:randomUUID(),schema:6})
   result=commit(root,plan.p,p?.version||0,p?'补交任务书清单':'初稿',plan.changes,meta)
  }else{
   bind(req,p)
   const ops=actual==='modify'?canonicalOps(data.ops):undefined
   result=update({...data,ops,id:req.projectId,version:req.version},root,meta)
   if(result.preview){
    save(file,{...entry,status:'preview'})
    return response(req,'preview',result,p)
   }
  }
  saved=true
  const q=load(root,result.version)
  if(q.delivery?.requestId!==key)fail('VERIFY','写入版本标识不符')
  const receipt=report(q,root)
  if(receipt.submitted!=null&&receipt.submitted!==receipt.matched)fail('VERIFY','项目回读项数不符')
  save(file,{...entry,status:'saved',version:q.version,error:null})
  if(source)save(record(root,source),{...get(root,source),status:'saved',version:q.version,resumedBy:key,error:null})
  return response(req,'saved',live?{project:q,receipt}:receipt,q)
 }catch(e){
  const error={code:e.code||'REJECTED',message:e.message,field:e.field||null}
  if(writes&&e.code==='EEXIST'&&fd==null){
   error.code='BUSY';error.message='正在保存其他请求，按原编号原样重试'
   req.requestId=args?.requestId??null
   try{
    const backup='busy-'+randomUUID()
    save(record(root,backup),{time:new Date().toISOString(),request:{...req,requestId:backup},raw:args,status:'busy',error})
    error.archive=backup
   }catch{error.archive='暂存失败，请保留原请求重试'}
  }
  if(entry&&!saved)try{save(file,{...entry,status:'rejected',error})}catch{error.archive='请求未能写入磁盘，请保留原请求'}
  if(error.field)error.hint='只核对 '+error.field+'，用 receipt 查回原请求。保留其他房间，内容变化须换新编号。'
  if(saved)error.message+='。可能已保存，请用 receipt 按 requestId 查询，勿更换编号重试'
  return response(req,saved?'verify_required':'rejected',null,p,error)
 }finally{if(fd!=null){fs.closeSync(fd);fs.unlinkSync(lock)}}
}
