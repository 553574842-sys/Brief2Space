import {graph} from './layers.mjs'
const hard=l=>l.proof==='brief'||l.derivedParent
const main=l=>l.emphasis==='primary'
const eligible=l=>l.emphasis!=='detail'
const essential=l=>hard(l)||main(l)||(eligible(l)&&l.proof==='reference')
const ends=(e,n)=>e.a===n||e.b===n
// Collapse whole groups only. Keep explicit room endpoints and key internal pairs readable.
export function initialFold(p,v,collapse){
 if(!p.network||v.ids.length<=17)return []
 const g=graph(p,v,[],collapse)
 const expanded=g.nodes.length
 if(expanded<=17||g.groups.length<2)return []
 const peak=Math.max(1,...g.nodes.map(n=>n.room?.a||0))
 const ranks=g.groups.map(q=>{
  const ns=g.nodes.filter(n=>n.group===q)
  const local=g.edges.filter(e=>e.a.group===q&&e.b.group===q)
  const external=g.edges.filter(e=>(e.a.group===q)!==(e.b.group===q))
  const size=ns.length
  const protectedPair=[...local,...external].some(e=>e.raw.some(hard))
  const importance=local.filter(e=>e.raw.some(essential)).length*3+
    external.filter(e=>e.raw.some(essential)).length*1.25+
    4*Math.sqrt(Math.max(0,...ns.map(n=>n.room?.a||0))/peak)+
    local.filter(e=>e.w===3).length*.5
  return {id:q.id,size,importance,protectedPair}
 }).filter(g=>g.size>1&&!g.protectedPair).sort((a,b)=>a.importance-b.importance||b.size-a.size)
 let left=expanded
 const folded=[]
 for(const q of ranks){
  if(left<=Math.max(17,g.groups.length+6)||folded.length>=g.groups.length-1)break
  if(left-q.size+1<Math.max(10,g.groups.length+2))continue
  folded.push(q.id);left-=q.size-1
 }
 return folded
}
export function focus(g){
 const positive=g.edges.filter(e=>e.w>0)
 for(const e of g.edges){
  const explicit=e.raw.some(hard),ref=e.raw.some(l=>l.proof==='reference')
  const optional=[e.a,e.b].some(n=>n.room?.necessity==='optional')
  const minor=e.raw.every(l=>!eligible(l))
  e.category=e.w<0?'分离':explicit?'原文':ref?'图例类比':'方案建议'
  e.priority=explicit?100:minor||optional?0:e.raw.some(main)?50:ref?40:e.w===3?25:e.w===2?18:10
  e.keep=explicit||e.priority>=40
 }
 const visible=new Map(g.nodes.map(n=>[n,0]))
 const bump=e=>{for(const x of [e.a,e.b])visible.set(x,visible.get(x)+1)}
 positive.filter(e=>e.keep).forEach(bump)
 for(const e of positive.filter(e=>!e.keep&&e.priority>0).sort((a,b)=>b.priority-a.priority)){
  const low=Math.min(visible.get(e.a),visible.get(e.b)),high=Math.max(visible.get(e.a),visible.get(e.b))
  if((low===0&&(e.priority>=18||high<3||e.a.group===e.b.group))||(e.priority===25&&high<2)){
   e.keep=true;bump(e)
  }
 }
 for(const e of positive)e.secondary=!e.keep
 g.secondary=positive.filter(e=>e.secondary).length
 // Visual emphasis follows the visible graph. A line that is switched off must not create a centre.
 for(const n of g.nodes){
  const links=positive.filter(e=>e.keep&&ends(e,n))
  n.significance=links.reduce((v,e)=>v+(e.w===3?2:1)+(e.priority>=40?1:0),0)
  n.main=false
  if(!n.room)n.r=Math.max(n.r,76)
 }
 const largest=Math.max(1,...g.nodes.map(n=>n.room?.a||0))
 const weight=n=>n.significance?Math.sqrt(n.significance)+1.35*Math.sqrt((n.room?.a||0)/largest):0
 const anchor=g.nodes.slice().sort((a,b)=>weight(b)-weight(a))[0]
 if(anchor?.significance){
  g.hub=anchor;anchor.main=true;anchor.r=Math.max(85,anchor.r)
 }
 return g
}
