import {positions} from './layout.mjs'
import {forceSimulation,forceX,forceY,forceLink,forceCollide,forceManyBody,BubbleSets,circle} from './forces.mjs'
const cache=new Map()
const sepForce=edges=>alpha=>{
 for(const {a,b} of edges){
  let dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||.001
  const f=Math.max(0,(a.r+b.r)*2.12-d)/d*alpha*.33
  a.vx-=dx*f;a.vy-=dy*f;b.vx+=dx*f;b.vy+=dy*f
 }
}
const dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y)
function relax(ns,edges,group=false){
 const links=edges.filter(e=>e.w>0).map(e=>({source:e.a,target:e.b,w:e.w}))
 const sim=forceSimulation(ns).stop().velocityDecay(.45)
 .force('guideX',forceX(d=>d.ax).strength(d=>d.pull||.06))
 .force('guideY',forceY(d=>d.ay).strength(d=>d.pull||.115))
 .force('links',forceLink(links).distance(l=>l.source.r+l.target.r+(l.w===3?49:l.w===2?77:103)).strength(l=>(group?.2:l.source.pull>.4?.08:l.source.group===l.target.group?.44:.115)*(l.w===3?1:.64)))
 .force('repel',forceManyBody().strength(group?-280:-160).distanceMax(600))
 .force('space',sepForce(edges.filter(e=>e.w<0)))
 .force('avoid',forceCollide(n=>n.r+(group?25:19)).iterations(3))
 sim.tick(195)
}
function radial(g){
 const {nodes,hub,edges}=g
 const rest=nodes.filter(n=>n!==hub)
 hub.fx=hub.x=hub.ax=0;hub.fy=hub.y=hub.ay=0
 const dirs={quiet:[-20,20,51],service:[150,123],manage:[205,242],lift:[94,270],active:[0,302],other:[305,265,103,52]}
 const used=[]
 for(const n of rest.slice().sort((a,b)=>a.role==='other'?1:b.role==='other'?-1:0)){
  const base=dirs[n.role]||dirs.other,index=used.filter(u=>u.role===n.role).length
  let angle=base[index%base.length]
  if(used.some(u=>Math.abs(angle-u.angle)<15)){
   let best=-1
   for(let i=0;i<360;i+=7){
    const d=Math.min(...used.map(u=>Math.abs(Math.sin((u.angle-i)*Math.PI/360))))
    if(d>best)angle=i,best=d
   }
  }
  used.push({role:n.role,angle})
  const t=angle*Math.PI/180
  const rx=n.role==='active'&&rest.some(a=>a.role==='quiet')?445:310
  n.x=n.ax=Math.cos(t)*rx
  n.y=n.ay=Math.sin(t)*249
  n.pull=.62
 }
 relax(nodes,edges)
}
function clusters(g,t){
 const {nodes,edges,groups,hub}=g
 const many=groups.length>1
 const anchors=groups.map((q,i)=>{
  const members=nodes.filter(n=>n.group===q)
  const a=(i*2.39996+t*1.72)*(1+Math.floor(t/2)*.23)
  const d=180*Math.sqrt(i+.5)
  const x=d*Math.cos(a),y=d*Math.sin(a)*.77
  return {q,members,r:Math.sqrt(members.length)*96,x,y,ax:0,ay:0,...(hub.group===q?{fx:0,fy:0}:{})}
 })
 const anchor=n=>anchors.find(a=>a.q===n.group)
 if(many)relax(anchors,edges.filter(e=>e.a.group!==e.b.group).map(e=>({a:anchor(e.a),b:anchor(e.b),w:e.w})),true)
 for(const a of anchors){
  a.members.forEach((n,i)=>{
   const u=(i+.5)*Math.PI*2/a.members.length+t
   n.ax=a.x;n.ay=a.y;n.pull=many?.29:.042
   n.x=n.ax+Math.cos(u)*80;n.y=n.ay+Math.sin(u)*80
  })
 }
 relax(nodes,edges)
}
const cross=(a,b,c,d)=>{
 const side=(p,q,r)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x)
 return side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0
}
function topology(g,t){
 const {nodes,edges}=g
 if(t<=2||t>=9){
  const map=positions(nodes.map(n=>({name:n.id,zone:n.group.id})),edges.map(e=>({from:e.a.id,to:e.b.id,type:e.type}))).points
  for(const n of nodes){
   const q=map.get(n.id)
   n.x=n.ax=(q.x-580)*1.25;n.y=n.ay=(q.y-520)*1.23
   n.pull=[.59,.21,.075][t]||[.11,.35,.8][t-9]
  }
 }else{
  const m=nodes.length
  nodes.forEach((n,i)=>{
   n.x=145*Math.sqrt(i+1)*Math.cos(i*(t+1)*.71)
   n.y=114*Math.sqrt(i+1)*Math.sin(i*(t+1)*.71)
   n.ax=n.ay=0;n.pull=.012
  })
 }
 const links=edges.filter(e=>e.w>0).map(e=>({source:e.a,target:e.b,w:e.w}))
 const sim=forceSimulation(nodes).stop().velocityDecay(.46)
 .force('x',forceX(d=>d.ax).strength(d=>d.pull))
 .force('y',forceY(d=>d.ay).strength(d=>d.pull*1.3))
 .force('spring',forceLink(links).distance(l=>l.source.r+l.target.r+(l.w===3?62:105)).strength(l=>l.w===3?.41:.24))
 .force('repel',forceManyBody().strength(-510).distanceMax(730))
 .force('space',sepForce(edges.filter(e=>e.w<0)))
 .force('avoid',forceCollide(n=>n.r+29).iterations(3))
 sim.tick(150)
}
function tune(g){
 const {nodes,edges}=g
 const pos=edges.filter(e=>e.w>0)
 const adj=new Map(nodes.map(n=>[n,pos.filter(e=>e.a===n||e.b===n)]))
 const rest=new Map(nodes.map(n=>[n,pos.filter(e=>e.a!==n&&e.b!==n)]))
 const avoid=new Map(nodes.map(n=>[n,edges.filter(e=>e.w<0&&(e.a===n||e.b===n)).map(e=>e.a===n?e.b:e.a)]))
 const near=new Map(nodes.map(n=>[n,nodes.filter(t=>t!==n&&t.group===n.group)]))
 const cost=(n,a,b)=>{
  const x=b.x-a.x,y=b.y-a.y,u=n.x-a.x,v=n.y-a.y,len=x*x+y*y
  const f=(x*u+y*v)/len
  if(f<=0||f>=1)return 0
  const d=(u-x*f)**2+(v-y*f)**2
  return d<(n.r+20)**2?(n.r+20-Math.sqrt(d))*6:0
 }
 function part(n){
  let s=0
  for(const b of nodes)if(b!==n){
   const d=(n.x-b.x)**2+(n.y-b.y)**2
   if(d<(n.r+b.r+29)**2)return 1e8
  }
  for(const b of avoid.get(n))s+=Math.max(0,2.1*(n.r+b.r)-dist(n,b))*3
  for(const e of adj.get(n)){
   const {a,b}=e
   s+=g.overview?Math.abs(dist(a,b)-a.r-b.r-(e.w===3?45:115))*(e.w===3?1.4:.6):dist(a,b)*(.084+e.w*.065)
   for(const m of nodes)if(m!==a&&m!==b)s+=cost(m,a,b)
   for(const x of rest.get(n))if(cross(a,b,x.a,x.b))s+=320
  }
  for(const x of rest.get(n))s+=cost(n,x.a,x.b)
  const group=near.get(n)
  for(const b of group)s+=dist(n,b)*.16/group.length
  return s+Math.hypot(n.x,n.y)*.028
 }
 let seed=391
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(const step of [190,100,48,26,12,6]){
  for(const n of nodes){
   const x=n.x,y=n.y
   let X=x,Y=y,best=part(n)
   for(let i=0;i<12;i++){
    const a=(i+rand()*.4)*Math.PI/6
    n.x=x+Math.cos(a)*step;n.y=y+Math.sin(a)*step
    const v=part(n)
    if(v<best){best=v;X=n.x;Y=n.y}
   }
   n.x=X;n.y=Y
  }
 }
 separate(nodes,new Set(),28)
}
function refine(g){
 const pairs=g.nodes.flatMap((a,i)=>g.nodes.slice(i+1).filter(b=>a.group===b.group).map(b=>[a,b]))
 const swap=(a,b)=>{const x=a.x,y=a.y;a.x=b.x;a.y=b.y;b.x=x;b.y=y}
 let cost=score(g)
 for(let t=0;t<3;t++){
  let change=false
  for(const [a,b] of pairs){
   swap(a,b)
   const trial=score(g)
   if(trial<cost-1){cost=trial;change=true}else swap(a,b)
  }
  if(!change)break
 }
 separate(g.nodes,new Set(),32)
}
function score(g){
 const all=g.edges.filter(e=>e.w>0)
 let cost=0
 for(const e of g.edges){
  const {a,b,w}=e,d=dist(a,b)
  if(w<0){cost+=Math.max(0,2*(a.r+b.r)-d)*5;continue}
  cost+=g.overview?Math.abs(d-a.r-b.r-(w===3?45:115))*(w===3?1.4:.6):d*w*.09
  for(const v of g.nodes)if(v!==a&&v!==b){
   const t=((v.x-a.x)*(b.x-a.x)+(v.y-a.y)*(b.y-a.y))/(d*d)
   if(t>0&&t<1&&Math.hypot(v.x-a.x-t*(b.x-a.x),v.y-a.y-t*(b.y-a.y))<v.r+10)cost+=460
  }
  for(const u of all)if(cross(a,b,u.a,u.b))cost+=190
 }
 const x=g.nodes.map(n=>n.x),y=g.nodes.map(n=>n.y)
 const ratio=(180+Math.max(...x)-Math.min(...x))/(180+Math.max(...y)-Math.min(...y))
 return cost+Math.abs(1.48-ratio)*320
}
const round=x=>Math.round(x*10)/10
export function separate(ns,fixed,margin=24){
 for(let t=0;t<125;t++){
  let max=0
  for(let i=0;i<ns.length;i++)for(let j=i+1;j<ns.length;j++){
   const a=ns[i],b=ns[j],d=dist(a,b),over=a.r+b.r+margin-d
   if(over<=.02)continue
   const f=fixed.has(a.id),h=fixed.has(b.id)
   if(f&&h){if(d<a.r+b.r+1)return false;continue}
   max=Math.max(over,max)
   const dx=(d?(b.x-a.x)/d:1)*over,dy=(d?(b.y-a.y)/d:0)*over
   if(!f){a.x-=dx*(h?1:.5);a.y-=dy*(h?1:.5)}
   if(!h){b.x+=dx*(f?1:.5);b.y+=dy*(f?1:.5)}
  }
  if(max<.05)break
 }
 ns.forEach(a=>{a.x=round(a.x);a.y=round(a.y)})
 return !ns.some((a,i)=>ns.slice(i+1).some(b=>dist(a,b)<a.r+b.r+1))
}
export function place(g,p){
 const {nodes,edges}=g
 const key=JSON.stringify([g.overview,g.scope,nodes.map(n=>[n.id,n.group.id,n.name,n.r,n.role]),edges.map(e=>[e.a.id,e.b.id,e.w])])
 let coords=cache.get(key)
 if(!coords){
  const star=!g.roomMap&&!g.overview&&nodes.length<=10&&g.hub&&edges.filter(e=>e.w>0&&(e.a===g.hub||e.b===g.hub)).length>=.55*(nodes.length-1)
  let best=Infinity
  for(let t=0;t<(star||nodes.length>75?1:12);t++){
   nodes.forEach(n=>{n.vx=n.vy=0})
   if(g.roomMap)clusters(g,t);else if(star)radial(g);else if((t<6||t>=9)&&nodes.length<=75)topology(g,t);else clusters(g,t)
   separate(nodes,new Set(),32)
   if(!g.roomMap&&!star&&nodes.length<=60){
    if(t>=6&&t<9&&g.groups.length>1)refine(g)
    tune(g)
   }
   const s=score(g)
   if(s<best){best=s;coords=nodes.map(n=>({x:n.x,y:n.y}))}
  }
  if(cache.size>40)cache.clear()
  cache.set(key,coords)
 }
 if(g.roomMap&&Math.max(...coords.map(c=>c.x))-Math.min(...coords.map(c=>c.x))>Math.max(...coords.map(c=>c.y))-Math.min(...coords.map(c=>c.y)))coords=coords.map(({x,y})=>({x:-y,y:x}))
 const saved=p.bubbleLayouts?.[g.scope]||[]
 nodes.forEach((n,i)=>Object.assign(n,coords[i],saved.find(x=>x.id===n.id)))
 if(g.roomMap&&saved.length)separate(nodes,new Set(nodes.filter(n=>n.locked).map(n=>n.id)))
 return g
}
export function halo(members,all){
 const s=new BubbleSets()
 for(const n of all)if(members.includes(n))s.pushMember(circle(n.x,n.y,n.r+7));else s.pushNonMember(circle(n.x,n.y,n.r+4))
 const path=s.compute().sample(5).simplify(0).bSplines().simplify(0).toString()
 return !path||/NaN|Infinity/.test(path)?'':path
}
function bend(a,b,k){
 const d=dist(a,b)||1
 const x=round((a.x+b.x)/2+(a.y-b.y)*k/d),y=round((a.y+b.y)/2+(b.x-a.x)*k/d)
 const dots=Array.from({length:23},(_,i)=>{const t=i/22,h=1-t;return {x:h*h*a.x+2*t*h*x+t*t*b.x,y:h*h*a.y+2*t*h*y+t*t*b.y}})
 return {dots,d:'M'+a.x+' '+a.y+' Q'+x+' '+y+' '+b.x+' '+b.y}
}
export function lines(g){
 const previous=[]
 const bounds={x:Math.min(...g.nodes.map(n=>n.x-n.r))-32,y:Math.min(...g.nodes.map(n=>n.y-n.r))-34,r:Math.max(...g.nodes.map(n=>n.x+n.r))+32,b:Math.max(...g.nodes.map(n=>n.y+n.r))+34}
 for(const e of [...g.edges].sort((a,b)=>Number(!!a.secondary)-Number(!!b.secondary)||b.w-a.w||dist(a.a,a.b)-dist(b.a,b.b))){
  const {a,b}=e
  let best=Infinity,result
  for(const k of [0,42,-42,83,-83,140,-140,180,-180,215,-215,260,-260,310,-310,365,-365,410,-410,490,-490,590,-590]){
   const path=bend(a,b,k)
   let cost=Math.abs(k)*.09
   if(path.dots.some(t=>t.x<bounds.x||t.y<bounds.y||t.x>bounds.r||t.y>bounds.b))cost+=950
   for(const n of g.nodes)if(n!==a&&n!==b){
    let gap=1e6
    for(const t of path.dots)gap=Math.min(gap,dist(t,n)-n.r)
    if(gap<10)cost+=gap<1?600+Math.abs(gap):4*(10-gap)
   }
   if(cost>=best)continue
   if(e.w>0)for(const l of previous){
    if([l.a,l.b].some(n=>n===a||n===b))continue
    let hit=false
    for(let i=2;i<23&&!hit;i+=2)for(let j=2;j<23;j+=2)if(cross(l.path.dots[i-2],l.path.dots[i],path.dots[j-2],path.dots[j])){hit=true;break}
    if(hit)cost+=83
   }
   if(cost<best){result=path;best=cost}
   if(best===0)break
  }
  e.path=result
  if(e.w>0)previous.push(e)
 }
}

