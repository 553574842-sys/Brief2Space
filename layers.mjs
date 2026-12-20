import {matrix} from './matrix.mjs'
import {apart} from './direction.mjs'
import {locations,short,vertical} from './location.mjs'
export const shortName=short
export function sheets(p){
 const list=locations(p),floors=new Map()
 const multi=new Set(list.map(x=>x.building).filter(Boolean)).size>1
 for(const {r,building,floor} of list){
  for(const level of new Set([floor].flat())){
   if(!Number.isInteger(level)||level<1||level>200)continue
   const k=building+'-'+level
   if(!floors.has(k))floors.set(k,{key:'floor:'+k,building,level,ids:[]})
   floors.get(k).ids.push(r.id)
  }
 }
 const all={key:'all',title:'全楼关系',ids:p.rooms.map(r=>r.id)}
 if(floors.size<2||list.filter(x=>x.floor!=null).length<p.rooms.length*.5)return {all,views:[],main:all}
 const views=[...floors.values()].sort((a,b)=>a.building<b.building?-1:a.building>b.building?1:a.level-b.level)
 let prev
 for(const v of views){
  for(const x of list)if(x.floor==null&&((!multi&&!x.building)||x.building===v.building)&&vertical(x.r))v.ids.push(x.r.id)
  const sig=r=>shortName(r.name).replace(/[·（）()\-\s]/g,'')
  const ns=new Map(p.rooms.filter(r=>v.ids.includes(r.id)).map(r=>[r.id,sig(r)]))
  const topo=p.links.filter(l=>ns.has(l.fromId)&&ns.has(l.toId)).map(l=>[[ns.get(l.fromId),ns.get(l.toId)].sort(),l.type]).sort()
  v.pattern=JSON.stringify([p.rooms.filter(r=>ns.has(r.id)).map(r=>[ns.get(r.id),r.a,r.n,r.scope]).sort(),topo])
  if(prev&&v.building===prev.building&&v.level===prev.level+1&&v.pattern===prev.pattern){
   v.repeat=prev.repeat||[prev]
   prev.repeat=v.repeat
   v.repeat.push(v)
  }
  v.title=v.building+(v.level===1?'首层':v.level+' 层')
  prev=v
 }
 for(const v of views){v.family=v.repeat?.map(t=>t.key)||[v.key];delete v.repeat;delete v.pattern}
 const buildingsOnly=[...new Set(views.map(v=>v.building).filter(Boolean))]
 const towers=buildingsOnly.length<2?[]:buildingsOnly.map(b=>({key:'tower:'+b,title:b+' · 各层',building:b,ids:list.filter(x=>x.building===b).map(x=>x.r.id),family:['tower:'+b]}))
 return {all,views:[...towers,...views],main:views.reduce((a,b)=>b.ids.length>a.ids.length?b:a)}
}
export const shortGroup=x=>x.replace(/(?:功能)?组团$/,'').replace(/组$/,'')||x
export function role(s){
 if(/洗衣|开水|盥洗|茶水|卫生间|厕所|厨房|餐厅/.test(s))return 'service'
 if(/电梯|楼梯|竖井/.test(s))return 'lift'
 if(/交通空间|门厅|大厅|大堂|前厅|公共走廊|走道/.test(s))return 'hub'
 if(/普通公寓|宿舍|居室|寝室|无障碍公寓|人间|卧室|客房/.test(s))return 'quiet'
 if(/传达|管理用房|辅导员|值班|宿管|接待|管理室/.test(s))return 'manage'
 if(/活动|会议|娱乐|礼堂|报告厅|多功能/.test(s))return 'active'
 return 'other'
}
export function leaves(p,v){
 const children=new Map()
 for(const r of p.rooms){
  if(r.scope!=='included'||!v.ids.includes(r.id))continue
  const parent=p.rooms.find(a=>a.name===r.parent&&v.ids.includes(a.id))
  if(!parent)continue
  const links=p.links.filter(l=>l.fromId===r.id||l.toId===r.id)
  const group=p.network?.clusters?.find(c=>c.ids.includes(r.id))
  if(group&&!group.ids.includes(parent.id))continue
  if(links.length&&links.every(l=>[l.fromId,l.toId].includes(parent.id)&&/内含|包含/.test(l.type)))children.set(r.id,parent.id)
 }
 return children
}
export function graph(p,v,fold=[],collapse=false){
 const hidden=collapse?leaves(p,v):new Map()

 const src=p.network?.clusters||[...new Set(p.rooms.map(r=>r.zone))].map(zone=>({name:zone,ids:p.rooms.filter(r=>r.zone===zone).map(r=>r.id)}))
 const groups=src.map((g,i)=>({role:g.role,id:'G'+i,name:g.name,member:g.ids.filter(id=>v.ids.includes(id)),color:i})).filter(g=>g.member.length&&!(v.key==='all'&&fold.includes(g.id)&&g.role==='distributed'))
 const map=new Map(),nodes=[]
 for(const g of groups){
  const rs=g.member.map(id=>p.rooms.find(r=>r.id===id))
  if(fold.includes(g.id)){
   const n={id:g.id,group:g,role:role(g.name),name:shortGroup(g.name),members:rs}
   nodes.push(n);rs.forEach(r=>map.set(r.id,n))
  }else for(const r of rs){
   if(hidden.has(r.id))continue
   const n={id:r.id,group:g,name:v===undefined||v.key==='all'?r.name:v.key.startsWith('tower:')?r.name.replace(r.building||'',''):shortName(r.name),role:role(r.name),room:r,members:[r]}
   n.nested=rs.filter(a=>hidden.get(a.id)===r.id)
   if(n.nested.length)n.members.push(...n.nested)
   nodes.push(n);map.set(r.id,n)
  }
 }
 const seen=new Map(),add=(a,b,l)=>{
  if(!a||!b||a===b)return
  const sep=apart(l),k=[a.id,b.id].sort().join('/')+sep
  const w=sep?-1:/密切|内含|包含|紧邻|直接/.test(l.type)?3:/共享/.test(l.type)?2:1
  let e=seen.get(k)
  if(!e){e={a,b,w,type:l.type,raw:[]};seen.set(k,e)}
  e.raw.push(l)
  if(w>e.w){e.w=w;e.type=l.type}
 }
 const overview=v.key==='all'&&!!p.network&&groups.every(g=>fold.includes(g.id))
 const mat=v.key==='all'&&p.network&&fold.length?matrix(p):null
 if(!overview)for(const l of p.links){
  const a=map.get(l.fromId),b=map.get(l.toId)
  if(mat&&a&&b&&!a.room&&!b.room)continue
  add(a,b,l)
 }
 if(mat)for(const t of mat.cells){
  const a=nodes.find(n=>!n.room&&n.id===mat.groups[t.i].id),b=nodes.find(n=>!n.room&&n.id===mat.groups[t.j].id)
  if(a&&b)add(a,b,{...t,matrix:true})
 }
 const edges=[...seen.values()]
 for(const n of nodes){
  n.degree=edges.filter(e=>e.w>0&&(e.a===n||e.b===n)).reduce((v,e)=>v+(/内含|包含/.test(e.type)?.5:e.w),0)
  n.r=Math.round(Math.min(86,54+Math.min(16,n.name.length*1.55)+Math.sqrt(n.degree)*4))
  if(n.room?.scope==='included')n.r=Math.max(50,n.r-8)
 }
 const hub=nodes.slice().sort((a,b)=>(b.degree+(b.role==='hub'?4:0))-(a.degree+(a.role==='hub'?4:0)))[0]
 if(hub&&hub.degree){hub.main=true;hub.r=Math.max(82,hub.r)}
 return {nodes,edges,groups,hub,v,overview,mat,hidden: nodes.reduce((s,n)=>s+(n.nested?.length||0),0),scope:v.key+(hidden.size?'~leaf':'')+'|'+groups.filter(g=>fold.includes(g.id)).map(g=>g.id).sort().join(',')}
}
export function canvasEdit(p,change){
 const {scope,points,clear}=change
 if(!p.network||!scope||scope.length>1800||!/^(all|(?:tower|floor):[^|]+)(?:~leaf|~(?:summary|rooms)(?:~(?:radial|axis|cluster))?)?\|(?:G\d+(?:,G\d+)*)?$/.test(scope))throw Error('图层无效')
 const states=p.bubbleLayouts??={}
 if(clear){delete states[scope];return}
 if(!Array.isArray(points)||!points.length||points.length>p.rooms.length)throw Error('无效图层坐标')
 const valid=new Set([...p.rooms.map(r=>r.id),...p.network.clusters.map((g,i)=>'G'+i)])
 const prev=states[scope]||[]
 for(const t of points){
  if(!valid.delete(t.id)||![t.x,t.y].every(v=>Number.isFinite(v)&&Math.abs(v)<30000))throw Error('节点或坐标无效')
  const old=prev.find(s=>s.id===t.id)
  if(old?.locked&&(t.x!==old.x||t.y!==old.y))throw Error('请先解锁节点')
 }
 if(prev.some(q=>q.locked&&!points.some(t=>t.id===q.id)))throw Error('锁定项不得省略')
 states[scope]=points
}
