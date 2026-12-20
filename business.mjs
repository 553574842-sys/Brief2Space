import {apart} from './direction.mjs'
const commons=/卫生间|厕所|盥洗室|公共走廊|交通空间|走道|走廊|楼梯|电梯|门厅|公共大厅|绿化|其[它他]房间|待定空间/
export const hub=r=>!!r&&commons.test(r.name)
const primary=r=>!hub(r)&&!r.requirementId&&r.scope!=='included'&&r.necessity!=='optional'
const pair=(a,b)=>[a,b].sort().join('/')
const loud=/洗衣|活动室|活动、|舞蹈|音乐|多功能厅|大会议室|体育运动|排练/
const quiet=/普通教室|居室|公寓|寝室|卧室|图书室|阅览室|病房/
const isHome=r=>/居室|公寓|寝室|宿舍|卧室/.test(r.name)

const samePlace=(a,b)=>!(a.building&&b.building&&a.building!==b.building)&&
 (a.floor==null||b.floor==null||[a.floor].flat().some(f=>[b.floor].flat().includes(f)))
const supported=(line,text)=>Number.isInteger(line)&&line>0&&!!text[line-1]
const topic=s=>/急救|医务|伤病|救护/.test(s)?/医务|医疗|急救|保健|救护/:/卫生间|如厕|厕所/.test(s)?/卫生间|厕所|盥洗/:/档案/.test(s)?/档案/:null
// Never synthesize links from reachability. Return candidates for the model to review.
export function businessAudit(p){
 const by=new Map(p.rooms.map(r=>[r.id,r])),main=p.rooms.filter(primary)
 const groups=new Map(p.network.clusters.flatMap(g=>g.ids.map(i=>[i,g.name])))
 const adj=new Map(main.map(r=>[r.id,new Set()])),between=new Map(),all=new Map(),noise=[],concerns=[]
 const lines=(p.brief||'').split(/\r?\n/)
 const positive=p.links.filter(l=>!apart(l))
 for(const l of p.links){
  const a=by.get(l.fromId),b=by.get(l.toId)
  if(!a||!b)continue
  const id=pair(a.id,b.id),reason=l.reason||''
  if(/同一?层|同一楼层/.test(reason)&&!samePlace(a,b)&&!/不同层|非同层/.test(reason))
   concerns.push([id,'同层理由与楼栋楼层字段不符',a.line,b.line])
  if((l.line!=null||/原文(?:明确|明示|规定|要求)|任务书(?:明确|规定|要求)/.test(reason))&&l.proof!=='brief'){
   const src=supported(l.line,lines)?lines[l.line-1]:''
   if(!src||![a,b].every(r=>src.replace(/\s/g,'').includes(r.name.replace(/\s/g,''))))
    concerns.push([id,'原文未直接证明这对关系。改写为建议，保留真实依据，去掉关系行号',l.line||null])
  }
  if([a,b].some(r=>r.necessity==='optional')&&!/可选|若|如设|视情况|待定/.test(reason))concerns.push([id,'可选项请说明前提'])
  if(apart(l))continue
  const key=pair(groups.get(a.id),groups.get(b.id))
  if(!all.has(key))all.set(key,[])
  all.get(key).push([a,b])
  if(!adj.has(a.id)||!adj.has(b.id))continue
  if(!between.has(key))between.set(key,[])
  between.get(key).push([a,b])
  adj.get(a.id).add(b.id);adj.get(b.id).add(a.id)
  if(/仅因|共用.*(?:交通|走道|流线)|同属|同为|均为/.test(reason)&&l.proof==='proposal')concerns.push([id,'核实具体人员、材料、信息或协作任务，避免仅因同类或共用交通连线'])
 }
 const components=[],left=new Set(adj.keys())
 for(const [k] of adj){
  if(!left.delete(k))continue
  const ids=[k]
  for(const i of ids)for(const j of adj.get(i))if(left.delete(j))ids.push(j)
  components.push(ids)
 }
 const supplyOnly=[],mismatch=[]
 for(const t of p.network.ties.filter(t=>!apart(t))){
  const k=pair(t.from,t.to),links=all.get(k)||[],reason=t.reason||''
  if(!links.length)continue
  const re=topic(reason)
  if(re&&!(/门厅|走道|交通/.test(reason)&&/卫生间|厕所/.test(reason))&&!links.flat().some(r=>re.test(r.name)))mismatch.push([t.from,t.to,reason.slice(0,50),links.map(rs=>rs.map(r=>r.id))])
  if(!between.has(k)&&[t.from,t.to].every(g=>main.some(r=>groups.get(r.id)===g)))supplyOnly.push([t.from,t.to,reason.slice(0,48)])
 }
 const concentration=p.rooms.filter(hub).map(r=>[r.id,r.name,positive.filter(l=>[l.fromId,l.toId].includes(r.id)).length]).filter(x=>x[2]>=4)
 const facts=[]
 for(const a of main.filter(r=>loud.test(r.name))){
  const rs=main.filter(b=>a!==b&&quiet.test(b.name)&&samePlace(a,b))
  if(!rs.length)continue
  const unresolved=rs.filter(b=>!p.links.some(l=>apart(l)&&pair(l.fromId,l.toId)===pair(a.id,b.id)))
  if(unresolved.length)noise.push([a.id,unresolved.map(b=>b.id),a.building||'',a.floor||'未指定'])
  const co=rs.filter(b=>a.floor!=null&&b.floor!=null&&isHome(b)&&a.building===b.building)
  if(co.length)facts.push([a.building,a.floor,[a,...co].map(r=>[r.id,r.name,r.line])])
 }
 // A floor containing both a shared activity and residences cannot be dismissed as vertically separated.
 const notes=[p.network.note||'',...p.links.map(l=>l.reason||'')].join('。').split(/[。；\n]/)
 const conflicts=[]
 for(const [building,floor,rooms]of facts){
  if(floor!==1)continue
  for(const text of notes){
   if(building&&!text.includes(building)&&/[A-Z甲乙丙丁][座栋楼]/.test(text))continue
   if(/(?:首层|一层|1层).{0,8}(?:没有|无(?:普通)?(?!障碍)|不设|未设).{0,4}(?:公寓|寝室|居室|宿舍)|(?:公寓|居室|宿舍|寝室)(?:均|全部|只|仅)?(?:设置|设)?在(?:二|2)(?:至|到|层以上|[-~～])|天然分层/.test(text)&&!/并非|不能认为|不应认为|误称|错误/.test(text)&&!conflicts.some(([s])=>s===text.slice(0,90)))conflicts.push([text.slice(0,90),rooms])
  }
 }
 return {components:components.sort((a,b)=>b.length-a.length),businessNodes:main.length,serviceOnly:supplyOnly,serviceHubs:concentration,reasonMismatch:mismatch,weakReasons:concerns.slice(0,16),noiseReview:noise,coLocation:facts,factConflicts:conflicts}
}
export function businessIssues(b){
 if(!b)return []
 const rows=[]
 for(const [id,name,n]of b.serviceHubs)if(/厕所|卫生间/.test(name))rows.push({id:'B-hub-'+id,issue:name+' 有 '+n+' 条联系，核对代表性服务对象，去掉为串联业务组团而重复的共享线，合理的分层服务可保留并 defer。'})
 if(b.components.length>1&&b.serviceHubs.length&&!b.coLocation.length)
  rows.push({id:'B-core',issue:'去除通用服务后分为 '+b.components.length+' 块。请复核独立业务链，禁止以厕所、交通替代。无协作依据可 defer。'})
 for(const [i,[a,c,why]] of b.reasonMismatch.entries())rows.push({id:'B-reason-'+i,issue:a+' / '+c+' 的房间端点无法支撑理由 '+why+'。请用原组名修订 ties 理由或补真实端点。'})
 for(const [i,[ids,t]]of b.weakReasons.entries())if(/同层理由|原文未直接/.test(t))rows.push({id:'B-'+ids.replace('/','-'),issue:ids+' '+t})
 return [...new Map(rows.map(t=>[t.id,t])).values()]
}


