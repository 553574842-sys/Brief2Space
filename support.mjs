import {hub} from './business.mjs'
import {apart} from './direction.mjs'
const service=/卫生间|厕所|盥洗|走廊|走道|库房|茶水间|服务台|储藏室|器材室|准备室/
const publicSpace=/走廊|走道|交通空间|门厅|大厅|公共区|前厅/
const available=r=>!['outdoor','included'].includes(r.scope)&&r.necessity!=='optional'&&!/其他房间|其它房间|待定/.test(r.name)
export function serviceReview(p,adj){
 const isolated=p.rooms.filter(r=>available(r)&&service.test(r.name)&&!adj.get(r.id)?.size)
 return isolated.map(r=>{
  const rank=t=>Number(publicSpace.test(t.name))*3+Number(t.zone===r.zone)+Number(r.floor!=null&&r.floor===t.floor)
  const candidates=p.rooms.filter(t=>t.id!==r.id&&available(t)&&rank(t)>0&&(!r.building||r.building===t.building)&&
    (r.floor==null||t.floor==null||[r.floor].flat().some(v=>[t.floor].flat().includes(v)))&&
    !p.links.some(l=>apart(l)&&[l.fromId,l.toId].includes(t.id)&&[l.fromId,l.toId].includes(r.id)))
   .sort((a,b)=>rank(b)-rank(a)).slice(0,4).map(x=>[x.id,x.name])
  return {id:r.id,name:r.name,candidates}
 })
}
// Show all explicit obligations. Preserve paths within each positive component
// using a maximum-priority forest, including verified references and shared services.
export function prioritize(g){
 const roots=new Map(g.nodes.map(n=>[n,n]))
 function root(n){while(roots.get(n)!==n)n=roots.get(n);return n}
 const positive=g.edges.filter(e=>e.w>0)
 for(const e of g.edges){
  const hard=e.raw.some(l=>l.proof==='brief'||l.derivedParent)
  const ref=e.raw.some(l=>l.proof==='reference')
  const optional=[e.a,e.b].some(n=>n.room?.necessity==='optional')
  e.category=e.w<0?'分离':hard?'原文':ref?'图例类比':'方案建议'
  e.priority=(hard?100:ref?20:0)+(e.w===2?6:e.w)+(optional?-10:0)-([e.a,e.b].some(n=>hub(n.room))?12:0)
  e.keep=hard||ref
 }
 for(const e of positive.sort((a,b)=>b.priority-a.priority)){
  const a=root(e.a),b=root(e.b)
  if(a!==b){roots.set(a,b);e.keep=true}
 }
 for(const edge of positive)edge.secondary=!edge.keep
 g.secondary=positive.filter(e=>e.secondary).length
 return g
}
