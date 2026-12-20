import {apart} from './direction.mjs'
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
const palette=['#147d68','#4173ac','#b8672d','#956ca9','#647b3a','#ab5c71','#267c96','#887142','#505b9a','#587276']
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const wrap=(s,n)=>s.match(new RegExp('.{1,'+n+'}','gu'))||['']
const area=r=>Number(r.a.toFixed(2)).toLocaleString('en-US')
const text=(x,y,v,size=15,c='#153e38',anchor='start',weight=500)=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+c+'" text-anchor="'+anchor+'" font-weight="'+weight+'">'+esc(v)+'</text>'
const key=s=>s.normalize('NFKC').replace(/\s+/g,'')
function segment(a,b,c){
 const t=Math.max(0,Math.min(1,((b.x-a.x)*(c.x-a.x)+(b.y-a.y)*(c.y-a.y))/(dist(a,b)**2||1)))
 return Math.hypot(c.x-a.x-(b.x-a.x)*t,c.y-a.y-(b.y-a.y)*t)
}
function cross(a,b,c,d){
 const side=(a,b,p)=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)
 return side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0
}
// Deterministic spring layout. The bounding disk includes the text under each bubble.
function layout(nodes,edges){
 const count=nodes.length
 if(!count)return
 const width=Math.max(1100,Math.sqrt(count)*220),height=Math.max(420,Math.sqrt(count)*166)
 let best=Infinity,save=[]
 for(let seed=0;seed<(count<55?9:2);seed++){
  let state=321+seed*1203
  const rand=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296)
  nodes.forEach(a=>{a.x=(rand()-.5)*width;a.y=(rand()-.5)*height})
  for(let t=0;t<205;t++){
   for(const a of nodes){a.dx=-.011*a.x;a.dy=-.024*a.y}
   function pair(a,b,k){
    const x=(a.x-b.x)*k,y=(a.y-b.y)*k
    a.dx+=x;b.dx-=x;a.dy+=y;b.dy-=y
   }
   for(let i=1;i<count;i++)for(let j=0;j<i;j++){
    const a=nodes[i],b=nodes[j],d=dist(a,b)||.01,r=a.pad+b.pad
    pair(a,b,(Math.max(0,r+9-d)*.36+Math.min(8,38500/(d*d+80)))/d-(a.zone===b.zone&&a.zone?0.008:0))
   }
   for(const e of edges){
    const a=e.a,b=e.b,d=dist(a,b)||.01
    const want=a.pad+b.pad+(e.far?Math.max(205,width*.27):22)
    pair(a,b,(want-d)/d*(e.far?.09:.13))
   }
   const max=24*(1-t/230)
   for(const a of nodes){
    const k=Math.min(1,max/(Math.hypot(a.dx,a.dy)||1))
    a.x+=k*a.dx;a.y+=k*a.dy
   }
  }
  for(let t=0;t<120;t++){
   let delta=0
   for(let i=1;i<count;i++)for(let j=0;j<i;j++){
    const a=nodes[i],b=nodes[j],d=dist(a,b)||.001,r=a.pad+b.pad+10
    if(d>=r)continue
    const dx=(a.x-b.x)*(r-d)/(2*d),dy=(a.y-b.y)*(r-d)/(2*d)
    a.x+=dx;a.y+=dy;b.x-=dx;b.y-=dy;delta=Math.max(delta,r-d)
   }
   if(delta<.07)break
  }
  let loss=0
  edges.forEach(({a,b,far},i)=>{
   loss+=far?Math.max(0,335-dist(a,b)):dist(a,b)*.4
   for(const n of nodes)if(n!==a&&n!==b&&segment(a,b,n)<n.pad-7)loss+=750
   for(let j=0;j<i;j++)if(cross(a,b,edges[j].a,edges[j].b))loss+=420
  })
  const W=Math.max(...nodes.map(n=>n.x))-Math.min(...nodes.map(n=>n.x)),H=Math.max(...nodes.map(n=>n.y))-Math.min(...nodes.map(n=>n.y))
  loss+=Math.abs(W-H*1.45)*.18
  if(loss<best){best=loss;save=nodes.map(n=>[n.x,n.y])}
 }
 nodes.forEach((n,i)=>{[n.x,n.y]=save[i]})
}
export function graphData(p){
 const top=Math.max(1,...p.rooms.map(x=>x.a)),nodes=[],pairs=new Map(),index=new Map()
 function node(room){
  const {name,a,zone}=room
  const r=room.ghost?0:64*Math.sqrt(a/top),lines=wrap(name,9)
  const n={id:nodes.length,room,zone,r,lines,pad:Math.max(58,Math.min(9,name.length)*8+8,r+28+(lines.length-1)*10),x:0,y:0,degree:0}
  nodes.push(n);return n
 }
 for(const room of p.rooms){
  const k=key(room.name),n=node(room)
  index.set(k,index.has(k)?null:n)
 }
 function at(name){
  const k=key(name)
  if(!index.get(k))index.set(k,node({name,zone:'',ghost:true,a:0,n:0}))
  return index.get(k)
 }
 for(const l of p.links){
  const a=at(l.from),b=at(l.to)
  if(a===b)continue
  const id=[a.id,b.id].sort((a,b)=>a-b).join('/')
  if(!pairs.has(id)){pairs.set(id,{a,b,links:[]});a.degree++;b.degree++}
  const e=pairs.get(id);e.links.push(l)
  e.far=e.far||apart(l)
  e.hold=e.hold||!!l.proposed
 }
 const edges=[...pairs.values()],active=nodes.filter(n=>n.degree),idle=nodes.filter(n=>!n.degree)
 layout(active,edges)
 let w=1120,h=0
 if(active.length){
  const left=Math.min(...active.map(n=>n.x-n.pad)),up=Math.min(...active.map(n=>n.y-n.pad))
  const width=Math.max(...active.map(n=>n.x+n.pad))-left
  w=Math.max(w,Math.ceil(width)+88)
  for(const n of active){n.x=Math.round(n.x-left+(w-width)/2);n.y=Math.round(n.y-up)+24;h=Math.max(h,n.y+n.pad+24)}
 }
 const step=Math.max(158,...idle.map(n=>2*n.pad+10)),cols=Math.max(1,Math.floor((w-48)/step))
 idle.forEach((n,i)=>{n.x=(i%cols+.5)*(w-48)/cols+24;n.y=h+54+step*(Math.floor(i/cols)+.5)})
 return {nodes,edges,active,idle,w,h,H:h+(idle.length?Math.ceil(idle.length/cols)*step+70:0)}
}
export function bubbles(p){
 const {nodes,edges,active,idle,w,h,H}=graphData(p)
 const zones=[...new Set(p.rooms.map(n=>n.zone))]
 let legend='',x=36,y=125
 for(let i=0;i<zones.length;i++){
  const name=zones[i],len=name.length*15+50
  if(x+len>w-20){x=36;y+=28}
  legend+='<rect x="'+x+'" y="'+(y-11)+'" width="12" height="12" rx="3" fill="'+palette[i%palette.length]+'"/>'+text(x+20,y,name,14)
  x+=len
 }
 const off=y+23,high=off+H+20
 let body=''
 for(const e of edges){
  const {a,b}=e
  const title=e.links.map(l=>l.from+' / '+l.to+' · '+l.type+' · '+l.reason+' '+l.ref).join('\n')
  const color=e.far?'#c25637':e.hold?'#bc8329':'#5b897e'
  let path='M'+a.x+' '+a.y+' L'+b.x+' '+b.y
  const obstacles=active.filter(n=>n!==a&&n!==b)
  if(obstacles.some(n=>segment(a,b,n)<n.pad-10)){
   let cost=Infinity
   for(const n of obstacles.filter(n=>segment(a,b,n)<n.pad)){
    for(let i=0;i<18;i++){
     const z={x:n.x+(n.pad+32)*Math.sin(i*Math.PI/9),y:n.y+(n.pad+32)*Math.cos(i*Math.PI/9)}
     if(z.x<25||z.x>w-25||z.y<8||z.y>h-8)continue
     const c=dist(a,z)+dist(z,b)+1500*obstacles.filter(m=>Math.min(segment(a,z,m),segment(b,z,m))<m.pad-8).length
     if(c<cost){cost=c;path='M'+a.x+' '+a.y+' L'+z.x.toFixed(1)+' '+z.y.toFixed(1)+' L'+b.x+' '+b.y}
    }
   }
  }
  body+='<path data-pair="'+a.id+' '+b.id+'" d="'+path+'" stroke="'+color+'" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" fill="none" stroke-dasharray="'+(e.far?'10 7':e.hold?'2 7':'none')+'"><title>'+esc(title)+'</title></path>'
 }
 if(idle.length)body+='<rect x="17" y="'+h+'" width="'+(w-34)+'" height="'+(H-h)+'" rx="15" fill="#f1f5f2"/>'+text(38,h+34,'尚未建立联系  /  '+idle.length+' 项　按清单排列，不代表独立设置',15,'#536c65')
 for(const n of nodes){
  const {room:r,x,y,lines}=n,c=palette[zones.indexOf(n.zone)%palette.length]||'#607b73'
  const dy=n.r>38?-13:-(21+8*(lines.length-1)),ly=dy+n.r+19
  body+='<g data-node="'+n.id+'" tabindex="0" role="button" aria-label="'+esc(r.name)+'" transform="translate('+x+' '+y+')"><title>'+esc(r.name+(r.ghost?' · 面积未关联':' · '+r.zone+' · '+area(r)+' ㎡')+' · '+n.degree+' 组关系')+'</title>'
  if(r.ghost)body+='<rect x="-42" y="-37" width="84" height="27" stroke="#81918d" stroke-dasharray="4 3" fill="white" rx="6"/>'+text(0,-18,'未定面积',13,'#617771','middle')
  else body+='<circle cx="0" cy="'+dy+'" r="'+n.r.toFixed(6)+'" fill="'+c+'" stroke="white" stroke-width="1.5"/>'
  const ty=r.ghost?12:ly
  const span=Math.max(Math.min(9,r.name.length)*8+6,n.r<=38?36:0)
  body+='<rect x="'+(-span)+'" y="'+(ty-15)+'" width="'+(span*2)+'" height="'+(lines.length*18+(n.r<=38&&!r.ghost?20:3))+'" fill="'+(n.degree?'#fff':'#f1f5f2')+'" rx="4"/>'
  body+=lines.map((s,i)=>text(0,ty+18*i,s,15,'#1b3935','middle',650)).join('')
  if(!r.ghost){
   const inside=n.r>=38,stamp=area(r)+' ㎡'
   body+=text(0,inside?dy+5:ty+18*lines.length,stamp,inside?15:13,inside?'#fff':'#3e605a','middle',inside?650:500)
  }
  body+='</g>'
 }
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+high+'" viewBox="0 0 '+w+' '+high+'" font-family="Microsoft YaHei, sans-serif"><rect width="100%" height="100%" fill="white"/><rect x="16" y="12" width="'+(w-32)+'" height="83" fill="#173f39" rx="12"/>'+text(36,47,'空间关系气泡图　/　'+p.title.slice(0,26),22,'#fff','start',700)+text(w-38,46,edges.length+' 组关系 · '+p.rooms.length+' 个面积项',16,'#b8e6d4','end')+text(36,76,'圆面积对应清单合计　·　实线联系　·　红虚线分离　·　金色点线方向待核　·　距离仅用于推敲，未连线不表示应分开',15,'#d1e7e1')+legend+'<g transform="translate(0 '+off+')">'+body+'</g></svg>'
}
