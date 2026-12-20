import {step} from './functional.mjs'
import {matrix} from './matrix.mjs'
import {clusterReview} from './cluster-review.mjs'
import {planCheck} from './planning.mjs'
const pair=(a,b)=>[a,b].sort().join('/')
const str=v=>typeof v==='string'?v.trim():''
const ensure=(ok,why)=>{if(!ok)throw Error(why)}
export function partition(old,groups){
 ensure(!old.network&&old.kb&&old.planning,'先完成检索、面积清单，已有图请勿覆盖')
 const p=structuredClone(old),all=new Map(p.rooms.map(r=>[r.id,r])),owners=new Map(),names=new Set()
 ensure(Array.isArray(groups)&&groups.length,'需要 groups')
 p.zoning=groups.map(({name,ids,basis,role='primary'},i)=>{
  name=str(name)
  ensure(name&&!names.has(name)&&str(basis)&&Array.isArray(ids)&&ids.length,'请核对组名、成员与用途 '+name)
  ensure(['primary','distributed','pending','support','independent'].includes(role),'组团类型错误')
  names.add(name)
  for(const id of ids){
   ensure(all.has(id)&&!owners.has(id),'未知或重复成员 '+id)
   owners.set(id,name)
  }
  return {id:'G'+i,name,ids:[...ids],role,basis:str(basis)}
 })
 const left=p.rooms.filter(r=>!owners.has(r.id))
 ensure(!left.length,'漏项 '+left.map(r=>r.id+' '+r.name).join('、'))
 for(const r of p.rooms)if(r.scope==='included'&&r.parent)
  ensure(owners.get(r.id)===owners.get(p.rooms.find(a=>a.name===r.parent)?.id),'内含项请归入母项组 '+r.id)
 ensure(p.zoning.some(g=>g.role!=='distributed'),'需要可见组团')
 return p
}
export function structure(p){
 const by=new Map(p.rooms.map(r=>[r.id,r.name]))
 return p.zoning.map(g=>[g.id,g.name,g.role,g.ids.map(i=>i+' '+by.get(i))])
}
const get=(p,id)=>p.zoning.find(g=>g.id===id||g.name===id)
export function draft(p,edges){
 ensure(p.zoning&&!p.network,'先提交 groups，已有图请勿重建')
 const d={clusters:p.zoning,ties:[],links:[]},seen=new Set()
 ensure(Array.isArray(edges),'请传 edges')
 // Room assertions override projections, independent of model ordering.
 const directPairs=new Set(edges.filter(e=>!get(p,e.from)&&!get(p,e.to)).map(e=>pair(e.from,e.to)))
 for(const e of edges){
  const {from,to,type,anchors,reason,impact,dependency,ref,line}=e
  ensure(['一般','密切','分离'].includes(type)&&str(reason)&&from!==to,'核对端点、类型和理由')
  const a=get(p,from),b=get(p,to)
  const evidence={reason:str(reason),...(ref&&p.kb.figures.some(f=>f.id===ref)?{ref}:{}),...(Number.isInteger(line)&&line>0&&p.brief.split(/\r?\n/)[line-1]?{line}:{})}
  if(!a&&!b){
   ensure([from,to].every(id=>p.rooms.some(r=>r.id===id)),'局部联系只用 T 编号')
   d.links.push({from,to,type,...evidence,emphasis:'detail',scope:'local'})
   continue
  }
  ensure(a&&b&&a!==b&&![a,b].some(g=>g.role==='distributed'),'组团端点错误 '+from+' / '+to)
  const k=pair(a.id,b.id)
  ensure(!seen.has(k),'重复组团对 '+k);seen.add(k)
  const l={from:a.name,to:b.name,type,...evidence,scope:'group'}
  if(anchors?.length){
   ensure(anchors.length===2&&[a,b].every(g=>anchors.some(id=>g.ids.includes(id))),'房间端点与组团不符 '+k)
   l.anchors=anchors
   if(!directPairs.has(pair(...anchors)))d.links.push({from:anchors[0],to:anchors[1],type,...evidence,emphasis:'primary',tieKey:k})
  }
  if(type==='密切'){
   l.dependency=str(dependency)
   l.distanceCost=str(impact)
   l.wholeImpact=str(impact)
  }
  d.ties.push(l)
 }
 const result=step(p,d,false)
 result.network.mode='groups-first'
 result.network.presentation='adaptive'
 result.network.initial=summary(result)
 return result
}
export function summary(p){
 const m=matrix(p)
 return {groups:m.groups.length,excluded:m.excluded.map(g=>g.name),ties:m.cells.map(t=>[get(p,t.from).id,get(p,t.to).id,t.type]),details:p.links.length}
}
export function flags(p){
 const {issues}=clusterReview(p),out=issues.map(x=>[x.group,x.target,x.issue])
 for(const t of p.network.ties){
  if(t.type==='密切'||t.type==='分离'||!t.anchors?.length)out.push([t.from,t.to,'复核是否影响整组及联系强度'])
 }
 for(const l of p.links.filter(x=>!x.derivedParent&&x.proof==='brief')){
  const [a,b]=[l.fromId,l.toId].map(id=>p.zoning.find(g=>g.ids.includes(id)))
  if(a&&b&&a!==b)out.push([a.name,b.name,'原文房间联系涉及多个分区'])
 }
 for(const g of p.zoning){
  const lonely=g.ids.filter(id=>!p.links.some(l=>[l.fromId,l.toId].includes(id)&&!l.derivedParent))
  if(lonely.length)out.push([g.id,lonely,'核实房间服务或交接，不为连通补线'])
 }
 for(const t of p.network.ties)if(t.evaluation?.result==='降为一般')out.push([t.from,t.to,'核对整组依赖与具体房间强度差异'])
 return out
}
export function reviewInput(p){
 const m=summary(p)
 const lines=p.brief.split(/\r?\n/)
 const key=new Set(p.rooms.map(r=>r.line))
 const original=lines.map((s,i)=>[i+1,s]).filter(([n,s])=>s.trim()&&(lines.length<=150||key.has(n)||/使用|服务|功能|联系|分开|邻|靠近|干扰|分区|交接|独立|共享/.test(s))).map(([i,s])=>i+' '+s).join('\n').slice(0,12500)
 return {original,groups:structure(p),relations:m.ties,local:p.links.map(l=>[l.fromId,l.toId,l.type,l.citation||null]),unlinked:p.rooms.filter(r=>!p.links.some(l=>!l.derivedParent&&[l.fromId,l.toId].includes(r.id))).map(r=>[r.id,r.name]),
  doubts:flags(p),figures:p.kb.figures.map(f=>[f.id,f.pairs,f.notes])}
}
export function revise(old,answer){
 const p=structuredClone(old),n=p.network
 ensure(n?.mode==='groups-first'&&!n.reviewed,'无待复核初稿')
 ensure(Array.isArray(answer.changes)&&Array.isArray(answer.isolated)&&str(answer.note),'复核回执不完整')
 const log={added:[],removed:[],resolved:[],remaining:[],round:1,note:str(answer.note),sourceReview:'独立上下文',rejected:[],changes:[]}
 const seen=new Set()
 // A proposed constraint contradicted by its stated purpose is not a valid addition.
 const contradiction=(type,reason)=>type==='分离'&&/(取消|删除|撤销|撤掉|无需|不需|不必|没有必要|不宜|去掉|解除)[^。；]{0,10}(分离|分开|隔离|分隔|强约束)/.test(reason)||type==='一般'&&/(无直接交接|无实际联系|无空间依赖|无需连[接线]|功能独立.*无任务书要求)/.test(reason)
 for(const c of answer.changes){
  const {from,to,type,reason}=c,a=get(p,from),b=get(p,to)
  if(!a||!b||a===b||[a,b].some(g=>g.role==='distributed')||!str(reason)||!['一般','分离','局部','删除','密切'].includes(type)){
   log.rejected.push('无效端点、类型或理由 '+from+' '+to);continue
  }
  const k=pair(a.id,b.id),t=n.ties.find(l=>pair(l.from,l.to)===pair(a.name,b.name))
  if(seen.has(k)||!t&&['删除','局部'].includes(type)){log.rejected.push(k+' 重复或无原线');continue}
  if(contradiction(type,reason)){log.rejected.push(k+' 复核理由与拟议约束矛盾');continue}
  let proposed
  if(!['局部','删除'].includes(type)){
   try{
    const base={...p,network:undefined,links:p.links.filter(l=>l.tieKey!==k||l.proof==='brief')}
    proposed=draft(base,[c])
    if(type==='密切'&&proposed.network.ties[0].type!=='密切')throw Error('缺少可验证的整体依赖')
   }catch(e){log.rejected.push(k+' '+e.message);continue}
  }
  const protectedPair=p.links.some(l=>l.proof==='brief'&&[a,b].every(g=>[l.fromId,l.toId].some(id=>g.ids.includes(id))))
  if(protectedPair&&['删除','分离'].includes(type)&&t?.type!=='分离'){log.rejected.push(k+' 涉及原文要求');continue}
  seen.add(k)
  if(t){
   log.removed.push(k+' '+t.type)
   n.ties.splice(n.ties.indexOf(t),1)
   p.links=p.links.filter(l=>{
    if(l.tieKey!==k||l.proof==='brief'||l.derivedParent)return true
    if(type==='删除'||proposed?.network.ties[0]?.anchors?.length===2&&pair(...proposed.network.ties[0].anchors)===pair(l.fromId,l.toId))return false
    delete l.tieKey;l.emphasis='detail';l.scope='local';return true
   })
  }
  if(proposed){
   const next=proposed.network.ties[0]
   n.ties.push(next);log.added.push(k+' '+next.type)
   for(const l of proposed.links.filter(x=>x.tieKey===k)){
    const dupe=p.links.find(x=>pair(x.fromId,x.toId)===pair(l.fromId,l.toId))
    if(!dupe)p.links.push({...l,stage:'review'})
   }
  }
  log.changes.push([k,t?.type||'无',type,str(reason)])
 }
 // Apply each independently checked room delta without losing valid group decisions.
 log.rooms=[]
 for(const c of Array.isArray(answer.rooms)?answer.rooms:[]){
  const {from,to,type,reason,line}=c||{},a=p.rooms.find(r=>r.id===from),b=p.rooms.find(r=>r.id===to)
  const k=pair(from,to),old=p.links.find(l=>pair(l.fromId,l.toId)===k)
  if(!a||!b||a===b||!str(reason)||!['一般','密切','分离','删除'].includes(type)||seen.has(k)||old?.proof==='brief'||old?.derivedParent||(!old&&type==='删除')){
   log.rejected.push(k+' 无效或受保护房间对');continue
  }
  if(contradiction(type,reason)){log.rejected.push(k+" 复核理由不支持该线");continue}
  if(old?.type===type)continue
  const keep=p.links
  p.links=keep.filter(l=>l!==old)
  if(type!=='删除')p.links.push({from:a.name,to:b.name,fromId:from,toId:to,type,reason:str(reason),scope:'local',emphasis:'detail',stage:'review',ref:'',flow:'',...(Number.isInteger(line)&&line>0?{line}:{})})
  try{
   planCheck(p)
   if(n.audit.conflicts.length||n.ties.some(t=>t.type==='密切'&&t.anchors?.length===2&&pair(...t.anchors)===k&&['删除','分离'].includes(type)))throw Error('与组团依赖冲突')
   seen.add(k);log.rooms.push([k,old?.type||'无',type,str(reason)])
  }catch(err){p.links=keep;log.rejected.push(k+' '+err.message)}
 }
 for(const item of answer.isolated){
  const g=get(p,item.id),v=n.clusters.find(x=>x.name===g?.name)
  if(!v||!str(item.reason)||!['independent','pending'].includes(item.status)||n.ties.some(t=>t.type!=='分离'&&[t.from,t.to].includes(v.name)))continue
  v.isolation={status:item.status,reason:str(item.reason)}
  v.decision={action:item.status==='independent'?'keep':'defer',reason:str(item.reason)}
 }
 planCheck(p)
 ensure(!n.audit.conflicts.length,'复核后出现冲突，保留初稿')
 n.note=log.note;n.round=1;n.stage='reviewed';n.reviewed=true
 log.remaining=clusterReview(p).issues.map(x=>x.id)
 log.resolved=clusterReview(old).issues.filter(x=>!log.remaining.includes(x.id)).map(x=>x.id)
 n.reviews=[log]
 return p
}
