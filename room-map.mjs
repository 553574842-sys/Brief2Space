import {theme} from './themes.mjs'
import {graph,sheets,shortGroup} from './layers.mjs'
import {compose,route,envelope,roomGlyph,tint,roomLine} from './composition.mjs'
import {txt,esc} from './paper.mjs'

// The audience can still switch to the matrix or to every room. Projections never
// synthesize room pairs from group ties or mutate the underlying project.
export function roomScene(p,full=false){
 const g=graph(p,sheets(p).all,[],false),t=theme(p)
 const grouped=g.groups.map(q=>g.nodes.filter(n=>n.group===q))
 const rank=n=>n.degree*4+Math.min(9,Math.log2(1+(n.room.a||0)))+(n.room.necessity==='optional'?-2:0)
 const pinned=new Set(g.edges.filter(e=>e.raw.some(l=>l.proof==='brief'&&!l.derivedParent)||e.w===3&&!e.raw.some(l=>l.derivedParent)).flatMap(e=>[e.a,e.b]))
 const limit=full||g.nodes.length<=14?Infinity:g.nodes.length<=32?18:22
 const keep=new Set(pinned)
 const candidates=[]
 for(const ns of grouped){
  ns.sort((a,b)=>rank(b)-rank(a))
  keep.add(ns[0]);ns[0].lead=true
  ns.slice(1).forEach((n,i)=>candidates.push({n,score:rank(n)/(1+.5*i)}))
 }
 const size=()=>keep.size+grouped.filter(ns=>ns.some(n=>!keep.has(n))).length
 for(const {n} of candidates.sort((a,b)=>b.score-a.score)){
  if(size()>=limit)break
  keep.add(n)
 }
 const remap=new Map(),out=[]
 for(const ns of grouped){
  const rest=ns.filter(n=>!keep.has(n))
  if(rest.length<2){out.push(...ns);continue}
  const group=ns[0].group
  const more={id:group.id,group,name:'另 '+rest.length+' 项',members:rest.map(n=>n.room),bundle:true,degree:0,role:'other'}
  out.push(...ns.filter(n=>keep.has(n)),more)
  rest.forEach(n=>remap.set(n,more))
 }
 const edges=new Map()
 for(const edge of g.edges){
  const a=remap.get(edge.a)||edge.a,b=remap.get(edge.b)||edge.b
  if(a===b)continue
  const key=[a.id,b.id].sort().join('/')+(edge.w<0?'-':'+')
  const kind=edge.w<0?'分离':edge.raw.every(l=>l.derivedParent)?'内含':edge.w>=3?'密切':'一般'
  const prev=edges.get(key)
  if(prev){
   prev.raw.push(...edge.raw)
   if(edge.w>prev.w||prev.type==='内含'){prev.type=kind;prev.w=edge.w}
  }else edges.set(key,{...edge,a,b,type:kind,raw:edge.raw.slice()})
 }
 g.nodes=out;g.edges=[...edges.values()];g.secondary=0;g.roomMap=true;g.full=full
 g.hub=out.filter(n=>n.room).sort((a,b)=>rank(b)-rank(a))[0]
 g.scope=remap.size?'all~summary|':'all~rooms|'
 compose(g,p,t)
 return g
}
function zones(g,t){
 let under='',tags=''
 const C=t.colors,F=t.type,occupied=[]
 for(const q of g.groups){
  const ns=g.nodes.filter(n=>n.group===q)
  if(ns.length<2)continue
  const d=envelope(ns,g.nodes),name=shortGroup(q.name),label=name.length>12?name.slice(0,11)+'…':name
  const w=label.length*13+4
  const [border,,color]=tint(ns[0],g,t)
  const mid=ns.reduce((s,n)=>s+n.x,0)/ns.length
  const candidates=ns.flatMap(n=>[-1,1].flatMap(dir=>[0,-.45,.45,-.8,.8].map(dx=>({x:n.x+w*dx,y:n.y+dir*(n.r+37),w}))))
  const upper=ns.slice().sort((a,b)=>Math.round(a.y)-Math.round(b.y)||a.x-b.x)[0]
  candidates.unshift({x:upper.x-upper.r*.68+w/2,y:upper.y-Math.max(...ns.map(n=>n.r))-37,w,first:true})
  const hit=(a,b)=>Math.abs(a.x-b.x)<(a.w+b.w)/2+5&&Math.abs(a.y-b.y)<30
  const cost=o=>g.nodes.filter(n=>Math.hypot(Math.max(0,Math.abs(n.x-o.x)-w/2),Math.max(0,Math.abs(n.y-o.y)-13))<n.r+5).length*1e6+occupied.filter(b=>hit(o,b)).length*1e5+g.edges.filter(e=>e.path.dots.some(b=>hit(o,{...b,w:0}))).length*500+(o.first?0:120+Math.abs(mid-o.x)+(o.y-upper.y)*.08)
  const best=candidates.map(o=>({...o,cost:cost(o)})).sort((a,b)=>a.cost-b.cost)[0]
  if(d)under+='<path data-outline="'+q.id+'" d="'+d+'" fill="'+color+'" fill-opacity=".088" stroke="'+border+'" stroke-opacity=".73" stroke-width=".8"><title>'+esc(q.name)+'</title></path>'
  if(best.cost>90000)continue
  const {x,y}=best
  occupied.push(best)
  tags+='<g data-band="'+q.id+'" transform="translate('+x+' '+y+')" tabindex="0" role="button"><title>'+esc(q.name+' · '+ns.flatMap(n=>n.members.map(m=>m.name)).join('、'))+'</title><rect x="'+(-w/2)+'" y="-10" width="'+w+'" height="20" fill="transparent"/>'+txt(0,4,label,{...F,tracking:1},border,12,550)+'</g>'
 }
 return {under,tags,occupied}
}
export function roomPaper(g,p,show,focus){
 route(g)
 const t=theme(p),C=t.colors,F=t.type
 const active=g.nodes.find(n=>n.members.some(r=>r.id===focus))||g.hub
 const {under,tags,occupied}=zones(g,t)
 const pts=g.nodes.flatMap(n=>[{x:n.x-n.r-23,y:n.y-n.r-23},{x:n.x+n.r+23,y:n.y+n.r+23}]).concat(occupied.flatMap(o=>[{x:o.x-o.w/2,y:o.y-14},{x:o.x+o.w/2,y:o.y+14}]),g.edges.flatMap(e=>e.path.dots))
 const xy=k=>pts.map(o=>o[k]),left=Math.floor(Math.min(...xy('x')))-9,top=Math.floor(Math.min(...xy('y')))-9
 const W=Math.max(265,Math.ceil(Math.max(...xy('x'))-left+9)),H=Math.ceil(Math.max(...xy('y'))-top+9)
 let s='<svg xmlns="http://www.w3.org/2000/svg" data-studio="1" data-paper="true" data-composition="'+g.composition+'" data-mode="'+(g.full?'rooms':'adaptive')+'" data-preset="'+t.id+'" class="'+(show?'showSep':'')+'" data-version="'+p.version+'" viewBox="'+[left,top-44,W,H+80].join(' ')+'" width="'+W+'" height="'+(H+80)+'"><style>[data-node],[data-band]{cursor:grab;touch-action:none;outline:none;user-select:none} [data-node] text{pointer-events:none} [data-node]:hover .disc,[data-node]:focus-visible .disc{stroke-width:3} [data-edge]:hover path{stroke-width:5} .separation{display:none} .showSep .separation{display:inline}</style>'
 s+='<rect x="'+left+'" y="'+(top-44)+'" width="'+W+'" height="'+(H+80)+'" fill="'+C.paper+'"/>'+txt(left+12,top-14,p.title,F,C.ink,Math.min(F.title,(W-30)/Math.max(1,p.title.length)),600,F.family,'start')+under
 for(const e of g.edges){
  const l=e.raw[0]
  const path=e.type==='内含'?'<path d="'+e.path.d+'" stroke="'+C.border+'" stroke-dasharray="2 5" fill="none"/>':roomLine(t,e.type,e.path.d)
  s+='<g data-kind="'+e.type+'" data-edge="'+e.a.id+' '+e.b.id+'" data-proof="'+esc(l.proof||'proposal')+'"'+(e.w<0?' class="separation"':'')+'><title>'+esc(e.raw.map(r=>[r.from+' — '+r.to,r.type,r.proof==='brief'?'原文'+(r.citation?' L'+r.citation:''):r.proof==='reference'?'图示类比':'设计建议',r.reason].join(' · ')).join('\n'))+'</title>'+path+'</g>'
 }
 for(const n of g.nodes){
  const a=n===active,r=n.r
  const title=[n.group.name,...n.members.map(m=>m.name),n.bundle?'点击展开全部房间':''].filter(Boolean).join(' · ')
  s+='<g data-'+(n.bundle?'fold':'room')+'="'+n.id+'" data-node="'+n.id+'" data-members="'+n.members.map(m=>m.id).join(' ')+'" data-cx="'+n.x+'" data-cy="'+n.y+'" data-locked="'+!!n.locked+'" transform="translate('+n.x+' '+n.y+')" role="button" tabindex="0" aria-label="'+esc(title)+'"><title>'+esc(title)+'</title>'+roomGlyph(n,g,t,a)
  if(n.locked)s+='<circle cx="'+r*.71+'" cy="'+(-r*.71)+'" r="5" fill="'+C.ink+'"/>'
  s+='</g>'
 }
 s+=tags
 const kinds=['密切','一般','分离'].filter(k=>g.edges.some(e=>e.type===k)&&(k!=='分离'||show))
 kinds.forEach((k,i)=>{const x=left+12+i*68;s+=roomLine(t,k,'M'+x+' '+(top+H+13)+'h21')+txt(x+26,top+H+17,k,F,C.ink,F.legend,500,F.family,'start')})
 if(W>420)s+=txt(left+W-12,top+H+17,'圆径示主次 · 浅色为组团',F,C.ink,F.legend,500,F.family,'end')
 return s+'</svg>'
}
