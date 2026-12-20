import {assignLocations} from './location.mjs'
import {attach,trace} from './requirements.mjs'
import {planCheck} from './planning.mjs'
import {supplement} from './completeness.mjs'
import {shapePlanning} from './planning.mjs'
import {normalizeRow} from './room-area.mjs'
import {parseInput} from './schema.mjs'
import {prepare,modify,diff} from './modify.mjs'
import {fail} from './protocol.mjs'
import {isDeepStrictEqual as same} from 'node:util'
const short=s=>s.normalize('NFKC').replace(/^[xX※•·](?=[\u3400-\u9fff])/,'').replace(/\(.*?\)/g,'').replace(/\s/g,'')
const conflict=(what)=>fail('CONFLICT',what+'。保留原稿，请按 ID 用 modify 明确修改或重新提交')
function verifyRows(input,project){
 const claims=[]
 for(const [i,r]of input.rooms.entries()){
  const x=project.rooms.find(q=>q.name===r.name.trim())
  if(!x)fail('MISMATCH','找不到提交项 '+r.name,'data.rooms['+i+']')
  for(const k of ['n','a','line','scope','zone','parent','note','min','max']){
   if(r[k]===undefined||r[k]===null&&k!=='a')continue
   if(x[k]!==r[k]&&!(k==='a'&&Number.isFinite(x.a)&&Number.isFinite(r.a)&&Math.abs(x.a-r.a)<1e-6))
    fail('MISMATCH',r.name+' '+k+' 提交 '+r[k]+'，解析 '+x[k]+'，需复核原文','data.rooms['+i+'].'+k)
  }
  if(r.id&&r.id!==x.id)x.inputId=r.id
  claims.push(x.id)
 }
 const adjusted=[]
 for(const k of ['cap','tolerance','k','basis'])if(input[k]!=null&&input[k]!==project[k])adjusted.push({field:k,submitted:input[k],saved:project[k]})
 for(const [k,v]of Object.entries(input.control||{}))if(v!=null&&project.control[k]!==v)adjusted.push({field:'control.'+k,submitted:v,saved:project.control[k]??null})
 if(input.control?.ceiling!=null&&input.control.ceiling!==project.control.ceiling&&input.control.ceiling!==project.control.maximum)fail('MISMATCH','提交的绝对上限未被原文支持，请核对控制条件','data.control.ceiling')
 return {claims,adjusted}
}
// Only a budget label in parentheses may be stripped, never a functional qualifier.
export function buildPlan(input,old){
 if(old?.planning)input.planning=true
 if(input.planning)assignLocations(input)
 const extra=!old&&input.planning&&input.kb?supplement(input):null
 const extraction=extra?attach(input):null
 const planAdjust=input.planning?shapePlanning(input):[]
 const zoneNames=new Set([...(old?.rooms||[]),...input.rooms].map(r=>r.zone).filter(Boolean))
 const labels=[...planAdjust]
 const lines=String(input.brief||'').split(/\r?\n/)
 input.rooms=input.rooms.map((r,i)=>normalizeRow(r,lines[r.line-1],labels,i))
 for(const [i,g]of (input.groups||[]).entries()){
  if(zoneNames.has(g.name))continue
  const bare=g.name.replace(/\s*[(（](?:使用面积|建面|面积)?(?:分项)?(?:小计|合计|预算|目标)[)）]\s*$/,'').trim()
  if(zoneNames.has(bare)){
   labels.push({field:'groups['+i+'].name',submitted:g.name,saved:bare})
   g.name=bare
  }else if(zoneNames.size)fail('MISMATCH','分区预算 '+g.name+' 缺少对应的房间分区，请统一 name 与 zone，未分配的空间用 a:null 保留','data.groups['+i+'].name')
 }
 const receipt=p=>{
  const result=verifyRows(input,p)
  result.adjusted.push(...labels)
  return result
 }
 const ids=new Map()
 for(const r of input.rooms){
  if(r.id==null)continue
  if(!r.id.trim()||ids.has(r.id))conflict('提交的房间 ID 为空或重复')
  ids.set(r.id,r.name.trim())
  if(old){
   const matched=old.rooms.filter(x=>x.id===r.id||x.inputId===r.id)
   if(matched.length&&!matched.some(x=>x.name===r.name.trim()))conflict('已有房间 ID '+r.id+' 与房名不同')
  }
 }
 for(const [i,r] of input.rooms.entries()){
  if(r.scope==='included'&&r.parent){
   const names=new Set([...input.rooms,...(old?.rooms||[])].filter(x=>[x.id,x.inputId,x.name].includes(r.parent)).map(x=>x.name.trim()))
   if(names.size!==1||names.has(r.name.trim()))fail('MISMATCH',r.name+' 的母项不存在、含义不唯一或指向自身，请填写母项房名','data.rooms['+i+'].parent')
   r.parent=[...names][0]
   const mom=input.rooms.find(x=>x.name.trim()===r.parent)||old?.rooms.find(x=>x.name===r.parent)
   if(!(input.planning?['net','gross','pending']:['net','pending']).includes(mom?.scope||'net'))fail('MISMATCH',r.name+' 对应母项须是独立使用面积','data.rooms['+i+'].parent')
  }
  if(!r.name.trim()||r.n!==null&&(r.n<1||r.n>1500)||r.a!==null&&r.a<=0||r.line!=null&&(r.line<1||!input.brief?.split(/\r?\n/)[r.line-1]?.trim()))
   fail('FORMAT','核对名称、正整数间数、行号及合计面积，未知面积请传 null','data.rooms['+i+']')
  if(r.parent&&r.scope!=='included')fail('FORMAT','仅内含项可填写母项','data.rooms['+i+'].parent')
  if(r.scope==='included'&&!r.parent)fail('MISSING','内含项须指明母项','data.rooms['+i+'].parent')
  if(!input.planning&&(r.floor!=null||r.lock||r.w!=null)&&(r.a==null||r.scope&&r.scope!=='net'))fail('FORMAT','无图块项请勿传楼层、宽度或锁','data.rooms['+i+']')
  if(Array.isArray(r.floor)&&!r.floor.length||r.w!=null&&r.w<=0)fail('FORMAT','楼层列表或宽度无效','data.rooms['+i+']')
 }
 if(!old){
  const p=prepare(input)
  const result=receipt(p)
  if(extra){
   const {changes,...meta}=extra
   p.supplement=meta
   p.requirements=extraction.items
   planCheck(p)
   p.requirements=trace(p).map(({status,accounting,placement,edges,...rest})=>rest)
   result.adjusted.push(...extraction.changes)
   result.claims=result.claims.slice(0,extra.original)
   result.adjusted.push(...changes)
  }
  return {p,changes:{created:p.units.length},...result}
 }
 if(input.brief!==old.brief)conflict('任务书与当前项目不同')
 const p=structuredClone(old)
 const proposed=parseInput(input)
 // A full resubmission may fill gaps, never silently replace a user's other work.
 for(const k of ['title','kind','city','floors','k','basis','bounds','measurements','links','entrances','refs']){
  if(input[k]===undefined||Array.isArray(input[k])&&!input[k].length)continue
  if(!same(input[k],old[k]))conflict(k+' 与已保存数据不同')
 }
 if(input.cap!=null&&old.control?.target!==undefined&&old.control.target!==proposed.control.target)conflict('建筑面积目标变化')
 if(input.control||input.tolerance!=null){
  if(old.control?.ceiling!=null&&old.control.ceiling!==proposed.control.ceiling)conflict('原有绝对上限与提交不同')
  if(old.control?.mode==='range'&&proposed.control.mode!=='range')conflict('不能用补交清单取消原控制区间')
  p.control=proposed.control;p.cap=proposed.control.target;p.tolerance=proposed.tolerance
 }
 for(const g of proposed.groups){
  const found=p.groups.find(v=>v.name===g.name)
  if(found&&found.target!==g.target)conflict(g.name+' 分区目标变化')
  if(!found)p.groups.push(g)
 }
 const ops=[],claimed=new Set()
 for(const [i,r]of proposed.rooms.entries()){
  const src=input.rooms[i]
  let prior=p.rooms.find(v=>v.name===r.name)
  if(!prior&&r.line){
   const matches=old.rooms.filter(v=>v.line===r.line&&short(v.name)===short(r.name))
   if(matches.length>1)conflict(r.name+' 存在多个候选项')
   prior=matches.length?p.rooms.find(x=>x.id===matches[0].id):null
   if(!prior&&old.rooms.some(v=>v.line===r.line&&!proposed.rooms.some(y=>y.name===v.name)))conflict(r.name+' 与已有条目同一行，请按原名核对')
  }
  if(prior){
   const id=prior.id
   if(claimed.has(id))conflict(r.name+' 重复匹配')
   claimed.add(id)
   if(prior.line&&src.line&&prior.line!==r.line)conflict(r.name+' 来源行不同')
   if(src.scope&&prior.scope!==r.scope||src.parent&&prior.parent!==r.parent)conflict(r.name+' 口径或母项变化')
   if(prior.n==null&&prior.unitArea!=null&&r.n!=null){
    if(r.a==null)r.a=src.a=+(prior.unitArea*r.n).toFixed(6)
    else if(Math.abs(r.a/r.n-prior.unitArea)>1.1e-6)conflict(r.name+' 已有单间面积与本次提交不同')
   }
   if(prior.a!=null&&prior.a!==r.a)conflict(r.name+' 已有合计与本次提交不同')
   if(src.zone&&prior.zone!=='未分区'&&prior.zone!==r.zone)conflict(r.name+' 分区变化')
   if(src.lock||!p.planning&&src.floor!=null||src.w!=null)conflict(r.name+' 的楼层、尺寸或锁定请单独修改')
   if(prior.name!==r.name)ops.push({id,rename:r.name})
   if(src.zone)prior.zone=r.zone
   if(p.planning)for(const k of ['nMin','nMax','k','kMin','areaSource','floor','building'])if(src[k]!=null)prior[k]=r[k]
   if(src.min!=null||src.max!=null)Object.assign(prior,{rangeBasis:r.rangeBasis,groupMin:r.groupMin,groupMax:r.groupMax})
   for(const k of ['note','ref','budgetId','min','max'])if(src[k]!=null)prior[k]=r[k]
   if(r.line)Object.assign(prior,{line:r.line,source:r.source})
   if(prior.n==null&&r.n==null){
    if(src.unitArea!=null)prior.unitArea=src.unitArea
    if(r.trialN!=null)Object.assign(prior,{trialN:r.trialN,trialGroupArea:r.trialGroupArea})
   }
   if(prior.n!==r.n||prior.a!==r.a){
    if(prior.required&&prior.required!==r.n)conflict(r.name+' 数量受约束')
    const current=p.units.filter(u=>u.type===id)
    if(current.some(u=>Object.values(u.lock).some(Boolean))||new Set(current.map(u=>u.a)).size>1)conflict(r.name+' 已锁定或逐间面积不同')
    if(prior.n>r.n)conflict(r.name+' 减少间数须显式修改')
    if(prior.n!==r.n)Object.assign(prior,{min:r.min??prior.min,max:r.max??prior.max,required:r.required,originalN:r.originalN})
    ops.push(r.n==null?{id,total:r.a}:{id,count:r.n,total:r.a})
   }
  }else{
   if(src.lock||!p.planning&&Array.isArray(src.floor))conflict(r.name+' 请先补入，再分层或锁定')
   if(p.rooms.length>=200)conflict('合并后超过200项')
   const id='T'+(Math.max(0,...p.rooms.map(v=>+v.id.slice(1)))+1)
   p.rooms.push({...r,id})
   claimed.add(id)
   if(!p.planning&&r.n!=null&&r.scope==='net'&&r.a!=null)ops.push({id,area:r.a/r.n,width:src.w,floor:src.floor})
  }
 }
 p.warnings=[...new Set([...p.warnings,...proposed.warnings])]
 if(input.remarks&&!p.remarks.includes(input.remarks))p.remarks=[p.remarks,input.remarks].filter(Boolean).join('\n')
 const q=modify(p,ops.length?ops:[{remarks:p.remarks}])
 for(const line of q.coverage)line.rooms=q.rooms.filter(r=>r.line===line.line||line.text.includes(r.name)).map(r=>r.id)
 return {p:q,changes:diff(old,q),...receipt(q)}
}
