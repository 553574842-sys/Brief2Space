import {place,separate,halo} from './free.mjs'
import {txt,line} from './paper.mjs'

export const compositions={radial:'中心放射',axis:'横向轴线',cluster:'分簇弧线'}
export const composition=p=>Object.hasOwn(compositions,p.composition)?p.composition:'radial'
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)
const intersects=(a,b,c,d)=>cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0
function clearance(a,b,p){
 const x=b.x-a.x,y=b.y-a.y,dx=p.x-a.x,dy=p.y-a.y
 const u=Math.max(0,Math.min(1,(dx*x+dy*y)/(x*x+y*y||1)))
 return Math.sqrt((dx-u*x)**2+(dy-u*y)**2)
}
function slots(g){
 const {nodes,hub,edges}=g,axis=g.composition==='axis'
 const neighbours=new Set(edges.filter(e=>e.w>0&&(e.a===hub||e.b===hub)).flatMap(e=>[e.a,e.b]))
 const list=nodes.filter(n=>n!==hub).sort((a,b)=>Number(neighbours.has(b))-Number(neighbours.has(a))||b.degree-a.degree)
 Object.assign(hub,{x:0,y:0})
 const pts=[]
 if(axis){
  // Offset alternate rows. Place first-order links on both sides of the spine.
  const nx=Math.max(1,Math.min(5,Math.ceil((nodes.length-1)/6)),Math.floor(Math.sqrt(nodes.length/2.6)))
  for(let j=0;pts.length<list.length;j++){
   const row=[]
   for(let i=-nx;i<=nx;i++)for(const sign of j?[1,-1]:[1]){
    if(!i&&!j||j%2&&i===nx)continue
    row.push({x:(i+(j%2)*.5)*184,y:sign*j*160})
   }
   pts.push(...row.sort((a,b)=>Math.abs(a.x)-Math.abs(b.x)))
  }
 }else{
  for(let ring=1;pts.length<list.length;ring++){
   const n=Math.min(list.length-pts.length,ring===1?Math.min(10,Math.max(6,neighbours.size-1)):ring*8)
   const r=Math.max(165+(ring-1)*152,n<2?0:74/Math.sin(Math.PI/n))
   for(let i=0;i<n;i++){
    const angle=(i+(ring%2?0:.5))*2*Math.PI/n
    pts.push({x:r*Math.cos(angle),y:r*Math.sin(angle)})
   }
  }
 }
 list.forEach((n,i)=>Object.assign(n,pts[i]))
 if(nodes.length>36||edges.length>80)return
 // Swap slots without changing the grid, hub, graph or room membership.
 const siblings=g.groups.map(q=>nodes.filter(n=>n.group===q)).filter(ns=>ns.length>1)
 const bands=siblings.flatMap(ns=>ns.flatMap((n,i)=>ns.slice(i+1,ns.length>8?i+2:ns.length).map(m=>[n,m])))
 function cost(){
  let score=0
  for(let i=0;i<bands.length;i++){
   const [a,b]=bands[i],r=Math.max(a.r,b.r)
   score+=dist(a,b)*1.6
   for(const n of nodes)if(n.group!==a.group){
    const deficit=r+20+n.r+(n.group.member.length>1?42:12)-clearance(a,b,n)
    if(deficit>0)score+=deficit*80
   }
   for(let j=0;j<i;j++)if(bands[j][0].group!==a.group&&intersects(a,b,...bands[j]))score+=10000
   for(const e of edges)if(e.a.group!==a.group&&e.b.group!==a.group&&intersects(a,b,e.a,e.b))score+=1750
  }
  for(let i=0;i<edges.length;i++){
   const {a,b,w}=edges[i]
   score+=dist(a,b)*(w>0?w:-.2)
   for(const c of nodes)if(c!==a&&c!==b&&clearance(a,b,c)<c.r+18)score+=30000
   for(let j=0;j<i;j++)if(intersects(a,b,edges[j].a,edges[j].b))score+=1400
  }
  return score
 }
 function swap(a,b){[a.x,b.x]=[b.x,a.x];[a.y,b.y]=[b.y,a.y]}
 let best=cost(),result=list.map(({x,y})=>({x,y}))
 const trials=nodes.length>24||bands.length>48?1:5
 for(let t=0;t<trials;t++){
 if(t){
  let seed=t*9751
  for(let i=list.length-1;i>0;i--){
   seed=seed*16807%2147483647
   swap(list[i],list[seed%(i+1)])
  }
 }
 let local=cost()
 for(let k=0;k<5;k++){
  let improved=false
  for(let i=0;i<list.length;i++)for(let j=0;j<i;j++){
   const a=list[i],b=list[j]
   swap(a,b)
   const s=cost()
   if(s<local-.01){local=s;improved=true}else swap(a,b)
  }
  if(!improved)break
 }
 if(local<best){best=local;result=list.map(({x,y})=>({x,y}))}
 }
 list.forEach((n,i)=>Object.assign(n,result[i]))
}
const cache=new Map()
export function compose(g,p,t){
 g.composition=composition(p)
 const old=g.scope
 g.scope=old.slice(0,-1)+'~'+g.composition+'|'
 const guide=p.compositionGuides
 if(g.composition==='radial'&&p.bubbleLayouts?.[old]&&!p.bubbleLayouts?.[g.scope])g.scope=old
 const saved=p.bubbleLayouts?.[g.scope]??[]
 const points=new Map(saved.map(v=>[v.id,v]))
 for(const n of g.nodes){
  const info=guide?.nodes?.[n.id]
  n.detail=info?.name===n.room?.name&&n.room?info:null
  const minor=n.bundle||n.group.role==='distributed'||n.group.role==='independent'||n.room?.placement==='outside'||!n.lead&&n.degree<=1
  n.r=([37.5,50,70].includes(n.detail?.radius)?n.detail.radius:n===g.hub?70:minor?37.5:50)*t.circle.diameter/96
 }
 if(!g.nodes.length)return
 if(g.nodes.some(n=>!points.has(n.id))){
  if(g.composition==='cluster')place(g,{})
  else{
   const key=JSON.stringify([g.scope,g.hub.id,g.nodes.map(n=>[n.id,n.group.id,n.r]),g.edges.map(e=>[e.a.id,e.b.id,e.w])])
   if(!cache.has(key)){
    slots(g)
    if(cache.size>32)cache.clear()
    cache.set(key,g.nodes.map(({x,y})=>({x,y})))
   }
   g.nodes.forEach((n,i)=>Object.assign(n,cache.get(key)[i]))
  }
 }
 for(const n of g.nodes){
  const point=points.get(n.id)
  if(point){n.x=point.x;n.y=point.y;n.locked=!!point.locked}
 }
 const fixed=new Set(g.nodes.filter(n=>n.locked).map(n=>n.id))
 if(g.nodes.some((n,i)=>g.nodes.slice(i+1).some(b=>dist(n,b)<n.r+b.r+23.9))){
  const before=g.nodes.map(({x,y})=>({x,y}))
  separate(g.nodes,fixed)
  g.nodes.forEach((n,i)=>{if(n.locked)Object.assign(n,before[i])})
 }
 g.curves=guide?.curves?.[g.composition]
}
const pair=p=>Number(p.x.toFixed(3))+' '+Number(p.y.toFixed(3))
function arc(a,b,h){
 const d=dist(a,b)||1,ux=(b.x-a.x)/d,uy=(b.y-a.y)/d
 const start={x:a.x+ux*a.r,y:a.y+uy*a.r},end={x:b.x-ux*b.r,y:b.y-uy*b.r}
 const L=dist(start,end),H=L*Math.abs(h),R=H?L*L/(8*H)+H/2:0
 const dots=[],steps=Math.min(128,Math.max(12,Math.ceil(L/8)))
 const theta=R?Math.asin(L/(2*R)):0
 for(let i=0;i<=steps;i++){
  const k=i/steps,angle=(2*k-1)*theta
  const x=R?L/2+R*Math.sin(angle):L*k,y=R?Math.sign(h)*(R*(Math.cos(angle)-1)+H):0
  dots.push({x:start.x+x*ux-y*uy,y:start.y+y*ux+x*uy})
 }
 return {dots,d:'M '+pair(start)+(R?' A '+R+' '+R+' 0 0 '+Number(h<0)+' ':' L ')+pair(end)}
}
export function route(g){
 const used=[]
 for(const edge of [...g.edges].sort((e,f)=>dist(e.a,e.b)-dist(f.a,f.b))){
  const {a,b}=edge,outer=g.composition==='cluster'&&a!==g.hub&&b!==g.hub
  const hint=g.curves?.[a.id+'/'+b.id]??-g.curves?.[b.id+'/'+a.id]
  const bend=Math.abs(hint)===.08?hint:outer&&!g.curves?Math.sign(cross(a,b,g.hub))*-.08:0
  let best=Infinity
  for(const h of new Set([bend,-bend,0,.08,-.08,.16,-.16,.24,-.24,.32,-.32])){
   const path=arc(a,b,h)
   let cost=0
   for(const n of g.nodes)if(n!==a&&n!==b){
    if(clearance(a,b,n)>n.r+14+Math.abs(h)*dist(a,b))continue
    let near=Infinity
    for(const pt of path.dots)near=Math.min(near,dist(n,pt))
    cost+=Math.max(0,n.r+12-near)*100
   }
   const seg=h?path.dots.filter((x,i)=>!(i%4)||i===path.dots.length-1):[path.dots[0],path.dots.at(-1)]
   for(const other of used){
    if(other.some((v,i)=>i&&seg.some((w,j)=>j&&intersects(other[i-1],v,seg[j-1],w))))cost+=75
   }
   cost+=Math.abs(h-bend)
   if(cost<best){edge.path=path;edge.segments=seg;best=cost}
   if(!cost)break
  }
  used.push(edge.segments)
 }
}
// Round the convex hull with tangent segments and equal-radius circular caps.
export function envelope(ns,all){
 const sorted=ns.slice().sort((a,b)=>a.x-b.x||a.y-b.y)
 function half(list){
  const h=[]
  for(const n of list){while(h.length>1&&cross(h.at(-2),h.at(-1),n)<=0)h.pop();h.push(n)}
  return h.slice(0,-1)
 }
 const hull=half(sorted).concat(half(sorted.reverse())),base=Math.max(...ns.map(n=>n.r))
 let r=base+20
 const next=i=>hull[(i+1)%hull.length]
 for(const n of all)if(!ns.includes(n)){
  if(hull.length>2&&hull.every((a,i)=>cross(a,next(i),n)>=0))return halo(ns,all)
  for(let i=0;i<hull.length;i++)r=Math.min(r,clearance(hull[i],next(i),n)-n.r-5)
  if(r<base+7)return halo(ns,all)
 }
 const normals=hull.map((a,i)=>{
  const b=next(i),d=dist(a,b)||1
  return {x:r*(b.y-a.y)/d,y:r*(a.x-b.x)/d}
 })
 const at=(a,v)=>pair({x:a.x+v.x,y:a.y+v.y})
 return 'M '+at(hull[0],normals.at(-1))+hull.map((a,i)=>' A '+r+' '+r+' 0 0 1 '+at(a,normals[i])+' L '+at(next(i),normals[i])).join('')+' Z'
}
const colors={clay:['#954835','#f3d8c9','#c66a42'],neutral:['#70675c','#eee9df','#968167'],blue:['#436372','#dce8eb','#4b8197'],green:['#526e59','#e0e9dc','#658957'],core:['#923d29','#a2462f','#9c4029']}
export function tint(n,g,t){
 const C=t.colors
 if(t.id!=='clay')return n===g.hub?[C.accent,C.accent,C.border]:[C.border,n.lead?C.linked:C.other,C.linked]
 const byRole=n.group.role==='independent'?'green':n.group.role==='distributed'?'neutral':+n.group.id.slice(1)%2?'clay':'blue'
 return colors[n===g.hub?'core':Object.hasOwn(colors,n.detail?.tone)?n.detail.tone:byRole]
}
export function roomGlyph(n,g,t,active){
 const r=n.r,hub=n===g.hub,[border,fill]=tint(n,g,t)
 const title=n.name.replace(/[（(][^（）()]*[）)]$/,'').trim()||n.name
 const short=g.nodes.filter(b=>b.name.startsWith(title)).length===1?title:n.name
 const text=short.length>18?short.slice(0,17)+'…':short
 const len=Math.ceil(text.length/Math.ceil(text.length/(r<41?4:5)))
 const rows=n.detail?.lines||text.match(new RegExp('.{1,'+Math.max(1,len)+'}','gu'))||[text]
 const F={...t.type,tracking:hub?1.1:.2}
 const size=Math.min((hub?16:r<41?12:14)*F.size/15,1.58*r/Math.max(...rows.map(s=>s.length)),1.38*r/(rows.length*1.2))
 return (active&&!hub?'<circle r="'+(r+4)+'" fill="none" stroke="'+border+'" stroke-width="1.4"/>':'')+
 '<circle class="disc" r="'+r+'" fill="'+fill+'" stroke="'+border+'" stroke-width="'+(t.id==='clay'?1.1:t.circle.stroke)+'"'+(n.bundle?' stroke-dasharray="3 4"':'')+'/>'+
 rows.map((s,i)=>txt(0,size*(.35+(i-(rows.length-1)/2)*1.28),s,F,hub?t.colors.selectedText:t.id==='clay'?'#252d2b':t.colors.ink,size,hub?650:F.weight)).join('')
}
export function roomLine(t,kind,d){
 if(t.id!=='clay'||kind==='分离')return line(t,kind,d)
 return line({...t,colors:{...t.colors,line:kind==='密切'?'#873e2d':'#404844'},lines:{...t.lines,normal:1.2,strong:2.4}},kind,d)
}

