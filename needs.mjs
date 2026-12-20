import {apart} from './direction.mjs'
import {hub} from './business.mjs'
const key=(a,b)=>JSON.stringify([a,b].sort())
const segments=ids=>ids.slice(1).map((b,i)=>[ids[i],b])
const core=r=>!r.requirementId&&r.scope!=='included'&&r.necessity!=='optional'&&!hub(r)
function checked(p,x,id,phase){
 const ids=x.ids.map(v=>v.trim())
 if(ids.some(i=>!p.rooms.some(r=>r.id===i))||new Set(ids).size!==ids.length)throw Error(id+' 使用不重复的清单 T 编号，检查 '+ids.join(','))
 const mode=x.mode
 if(!ids.length||(['direct','apart'].includes(mode)&&ids.length!==2)||(mode==='via'&&ids.length<3))throw Error(id+' direct/apart 填两个编号，via 填有序的起点、中介、终点，none/pending 至少一项')
 if(!x.actor.trim()||!x.activity.trim()||!x.why.trim())throw Error(id+' 必须写使用者、活动与判断理由')
 const lines=[...new Set(ids.map(i=>p.rooms.find(r=>r.id===i).line).filter(Boolean))]
 return {id,actor:x.actor.trim(),activity:x.activity.trim(),ids,mode,why:x.why.trim(),lines,phase}
}
export function recordNeeds(p,items,phase='before'){
 if(!p?.planning||!p.kb)throw Error('先查库并建项')
 if(phase==='before'&&(p.network||p.needs))throw Error('建网前仅建一次清单，复核新发现请用 review.addNeeds')
 if(!items?.length)throw Error('请提交非空 items')
 const all=[...(p.needs||[])]
 for(const x of items){
  const item=checked(p,x,'N'+(all.length+1),phase)
  if(all.some(y=>y.activity===item.activity&&y.actor===item.actor&&y.ids.join()===item.ids.join()&&y.mode===item.mode))throw Error('重复需求 '+item.activity+' '+item.ids.join())
  all.push(item)
 }
 p.needs=all
}
export function reviewNeeds(p,d){
 if(d.addNeeds?.length)recordNeeds(p,d.addNeeds,'review')
 for(const a of d.remap||[]){
  const prev=p.needs?.find(n=>n.id===a.id)
  if(!prev||!a.why.trim())throw Error('改判需已有需求编号与具体理由 '+a.id)
  const next=checked(p,{...prev,...a},a.id,'review')
  ;(p.needChanges??=[]).push({round:p.network.round,old:prev,next})
  p.needs[p.needs.indexOf(prev)]=next
 }
}
// Start from the saved brief and the retrieved figure vocabulary, never from graph connectivity.
export function checkNeeds(p){
 if(!p.needs)return
 const by=new Map(p.rooms.map(r=>[r.id,r])),raw=p.brief.split(/\r?\n/)
 const edges=new Map(),used=new Set(),involved=new Set(),intended=new Set(),issues=[]
 const add=(id,issue)=>issues.push({id,issue})
 for(const l of p.links){
  const k=key(l.fromId,l.toId)
  if(!edges.has(k))edges.set(k,[])
  edges.get(k).push(l)
 }
 const rows=p.needs.map(n=>{
  const notes=[],links=[],bad=n.ids.filter(id=>!by.has(id))
  const expressed=['direct','via','apart'].includes(n.mode)
  const ends=[n.ids[0],n.ids.at(-1)]
  if(expressed)intended.add(key(...ends))
  for(const i of (n.mode==='via'?ends:n.ids))involved.add(i)
  if(bad.length)notes.push('空间已失效 '+bad.join())
  if(expressed)for(const [a,b] of segments(n.ids)){
   const k=key(a,b),ls=edges.get(k)||[]
   const ok=ls.find(l=>apart(l)===(n.mode==='apart')&&(apart(l)||!/内含|包含/.test(l.type)))
   if(!ok)notes.push((ls.length?'关系类型不符 ':'缺联系 ')+a+'-'+b)
   else{
    used.add(k)
    links.push([a,b,ok.type,ok.proof,ok.reason])
    if(ls.some(l=>apart(l)!==apart(ok)))notes.push('正负冲突 '+a+'-'+b)
   }
  }
  if(n.mode==='pending')notes.push('需确认')
  if(p.network&&notes.length)add(n.id,n.actor+' · '+n.activity+' '+n.mode+' '+notes.join('，'))
  return {...n,names:n.ids.map(i=>by.get(i)?.name||i),links,notes,status:!p.network?'建网前':notes.length?'待核':!expressed?'说明不连':'已映射'}
 })
 const primary=p.rooms.filter(core)
 const uncovered=primary.filter(r=>!involved.has(r.id)).map(r=>[r.id,r.name,r.line,(raw[r.line-1]||'').slice(0,110)])
 for(const [id,name]of uncovered)add('U-'+id,name+' 未作为业务对象。对照原文，在 addNeeds 补活动或说明独立，不强制连线')
 const reference=[]
 for(const f of p.kb?.figures||[]){
  const match=role=>p.rooms.filter(r=>!r.requirementId&&role.split('|').some(t=>t&&r.name.includes(t)))
  for(const [a,b]of f.pairs){
   const left=match(a),right=match(b)
   if(left.some(l=>right.some(r=>r!==l))&&!left.some(l=>right.some(r=>intended.has(key(l.id,r.id)))))
    reference.push([f.id,a,b,left.map(r=>r.id),right.map(r=>r.id)])
  }
 }
 const untraced=p.links.filter(l=>core(by.get(l.fromId)||{})&&core(by.get(l.toId)||{})&&!used.has(key(l.fromId,l.toId))).map(l=>[l.fromId,l.toId,l.type])
 const excerpts=p.rooms.filter(r=>!r.requirementId&&r.scope!=='included').map(r=>[r.id,r.line,raw[r.line-1]||''])
 return {rows,uncovered,reference,untraced,issues,excerpts,changes:p.needChanges||[]}
}
export function compactNeeds(p){
 const a=checkNeeds(p)
 if(!a)return
 return {items:a.rows.map(r=>[r.id,r.actor,r.activity,r.mode,r.ids,r.status]),uncovered:a.uncovered,figureQuestions:a.reference,untraced:a.untraced,
  instruction:'逐项回看任务书原文和图示。uncovered 是遗漏候选，figureQuestions 是资料图角色类比，untraced 是无需求映射的主要联系。先独立检查角色及实际活动，再核对每项关系理由，不因同类强连。原文行仅定位空间，不能证明活动成立。'}
}
