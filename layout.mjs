import {apart} from './direction.mjs'
export const weight=l=>apart(l)?-1:/包含|内含|密切|紧密|强联系|直接|紧邻/.test(l.type)||l.proof==='brief'?3:/一般|弱|共享|服务|间接/.test(l.type)?1:1.8
const cache=new Map()
function orient(a,b,c){return (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)}
function crossing(a,b,c,d){return orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0}
// Discrete annealing keeps the label boxes disjoint. Repulsion is active until two pitches.
export function positions(rows,edges,group=false){
 const key=JSON.stringify([group,rows.map(r=>[r.name,r.zone]),edges.map(l=>[l.from,l.to,weight(l)])])
 if(cache.has(key))return cache.get(key)
 const n=rows.length,cols=group?Math.min(5,Math.max(1,Math.ceil(n/Math.ceil(n/5))||1)):n>25?6:5
 const pitch=group?92:174,dx=1110/cols,ny=Math.ceil(n/cols),count=ny*cols
 const slots=Array.from({length:count},(_,i)=>{
  const x=i%cols,y=Math.floor(i/cols)
  return {x:Math.round(25+(x+.5)*dx+(group?0:Math.sin(y*1.71)*10)),y:Math.round((group?49:78)+pitch*y+(group?0:8*Math.sin(x*2.4+y)))}
 })
 const idx=new Map(rows.map((r,i)=>[r.name,i]))
 const pairs=edges.map(l=>[idx.get(l.from),idx.get(l.to),weight(l)]).filter(([a,b])=>a!=null&&b!=null&&a!==b)
 const adj=slots.map(()=>[]),near=slots.map(()=>[])
 pairs.forEach(([i,j,w],k)=>{adj[i].push([j,w,k]);adj[j].push([i,w,k])})
 if(!group)for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(rows[i].zone===rows[j].zone){near[i].push(j);near[j].push(i)}
 const list=slots.slice(),dist=(a,b)=>((a.x-b.x)/dx)**2+((a.y-b.y)/pitch)**2
 function cost(i,j){
  if(i>=n)return 0
  const a=list[i]
  let s=0
  for(const [k,w] of adj[i]){
   if(k===j)continue
   const b=list[k],d=dist(a,b)
   if(w<0){s+=60*Math.max(0,3.75-d)**2+.05*d;continue}
   s+=w*(d>5?5+1.6*(Math.sqrt(d)-Math.sqrt(5)):d)
   if(d>2.6&&Math.min(Math.abs(a.x-b.x)/dx,Math.abs(a.y-b.y)/pitch)<.3)s+=3
   if(d>1.5&&pairs.length<110)for(const [u,v,r] of pairs){
    if(u===i||v===i||k===u||k===v)continue
    if(crossing(a,b,list[u],list[v]))s+=(r<0?.35:group?7:2.3)
   }
  }
  for(const k of near[i])if(k!==j)s+=.87*dist(a,list[k])/Math.max(2,near[i].length)
  if(!adj[i].length)s-=.12*dist(a,{x:580,y:pitch*ny/2})
  return s
 }
 let seed=371
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const swap=(i,j)=>{const x=list[i];list[i]=list[j];list[j]=x}
 const steps=group?1800:n<65?7200:3600
 let best=Infinity,solution
 for(let trial=0;trial<(n<62&&pairs.length<80?3:1);trial++){
 seed+=trial*857
 if(n<140)for(let it=0;it<steps;it++){
  const i=Math.floor(rnd()*count),j=Math.floor(rnd()*count)
  if(i===j)continue
  const before=cost(i,j)+cost(j,i)
  swap(i,j)
  const delta=cost(i,j)+cost(j,i)-before
  if(delta>0&&rnd()>Math.exp(-delta/(7*(1-it/steps)**3)))swap(i,j)
 }
 const score=list.reduce((sum,_,i)=>sum+cost(i,-1),0)
 if(score<best){best=score;solution=list.slice()}
 }
 if(solution)list.splice(0,list.length,...solution)
 const data={cols,height:ny*pitch+12,points:new Map(rows.map((r,i)=>[r.name,list[i]]))}
 if(cache.size>15)cache.clear()
 cache.set(key,data)
 return data
}
export function route(a,b,points,group=false,prior=[]){
 const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1
 let best=Infinity,result,trace
 const minY=Math.min(...[...points.values()].map(p=>p.y))-(group?40:60)
 const maxY=Math.max(...[...points.values()].map(p=>p.y))+(group?38:88)
 for(const k of [0,48,-48,95,-95,152,-152,230,-230,320,-320]){
  const x=Math.round((a.x+b.x)/2-dy*k/len),y=Math.round((a.y+b.y)/2+dx*k/len)
  let score=Math.abs(k)*.1
  const pts=[a]
  for(let i=1;i<28;i++){
   const t=i/28,h=1-t,px=h*h*a.x+2*h*t*x+t*t*b.x,py=h*h*a.y+2*h*t*y+t*t*b.y
   pts.push({x:px,y:py})
   if(px<16||px>1144||py<minY||py>maxY)score+=80
   for(const p of points.values()){
    if(group){if(p!==a&&p!==b&&Math.abs(px-p.x)<96&&Math.abs(py-p.y)<31)score+=20;continue}
    if(p!==a&&p!==b&&Math.hypot(px-p.x,py-p.y)<41)score+=25
    if(Math.abs(px-p.x)<(p.label||68)&&py>p.y+42&&py<p.y+99)score+=p===a||p===b?3:24
   }
  }
  pts.push(b)
  if(score<best&&prior.length<85)for(const line of prior){
   if([a,b].some(p=>p===line[0]||p===line.at(-1)))continue
   let hit=false
   for(let i=0;i<28&&!hit;i+=2)for(let j=0;j<28;j+=2)if(crossing(pts[i],pts[i+2],line[j],line[j+2])){hit=true;break}
   if(hit)score+=42
  }
  if(score<best){best=score;trace=pts;result='M'+a.x+' '+a.y+' Q'+x+' '+y+' '+b.x+' '+b.y}
  if(!score)break
 }
 prior.push(trace)
 return result
}
