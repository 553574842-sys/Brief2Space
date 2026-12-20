import {collides} from './joint.mjs'
import {round,positive} from './schema.mjs'
export const tags=['position','area','dimensions','floor']
export const match=(r,id)=>r.type===id||r.id===id||r.name===id
export function unit(p,r,a,w,floor){
 w=positive(w||round(Math.sqrt(a)),'宽度')
 const u={id:'U'+(++p.serial),type:r.id,name:r.name,floor:positive(floor,'楼层',true),w,h:a/w,a,x:0,y:0,lock:{}}
 if(u.floor>p.floors)throw Error('楼层超过方案层数 '+r.name)
 return u
}
export function initial(p,legacy){
 for(let i=1;i<=p.floors;i++){
  const rows=p.units.filter(u=>u.floor===i)
  const target=Math.max(18,Math.sqrt(rows.reduce((a,u)=>a+u.a,0)*1.8))
  let x=0,y=0,h=0
  for(const u of rows){
   if(x&&x+u.w>target){y+=h+1.5;x=h=0}
   u.x=x;u.y=y;x+=u.w+1.5;h=Math.max(h,u.h)
  }
  const w=Math.max(20,...rows.map(u=>u.x+u.w)),d=Math.max(20,...rows.map(u=>u.y+u.h))
  p.extents.push({w:w+14,h:d+14})
 }
 if(legacy?.length===p.units.length)p.units.forEach((u,i)=>{[u.x,u.y]=legacy[i]})
}
function fits(p,u,placed){
 const b=p.bounds?.[u.floor-1],e=b||p.extents[u.floor-1]
 return u.x>=(b?0:-12)&&u.y>=(b?0:-12)&&u.x+u.w<=e.w+1e-6&&u.y+u.h<=e.h+1e-6&&!placed.some(v=>u.floor===v.floor&&collides(u,v))
}
function find(p,u,placed,side){
 const rows=placed.filter(v=>v.floor===u.floor)
 const b=p.bounds?.[u.floor-1]||p.extents[u.floor-1]
 let best,cost=Infinity
 for(const [w,h] of [[u.w,u.h],...(!u.lock.dimensions&&!u.exactSize?[[u.h,u.w]]:[])]){
  const X=new Set([0,u.x,b.w-w]),Y=new Set([0,u.y,b.h-h])
  for(const v of rows){X.add(v.x);X.add(v.x+v.w+1);X.add(v.x-w-1);Y.add(v.y);Y.add(v.y+v.h+1);Y.add(v.y-h-1)}
  let tries=0
  for(const x of X)for(const y of Y){
   if(++tries>50000)return best
   const d=Math.hypot(x-u.x,y-u.y)+(w!==u.w?0.6:0)
   if(d>=cost)continue
   const cand={...u,x,y,w,h}
   if(!fits(p,cand,rows))continue
   if(side&&!route(cand,side,rows).clear)continue
   best=cand;cost=d
  }
 }
 return best
}
export function settle(p,changed,exact,sides,allowOthers=false){
 const fixed=p.units.filter(u=>!changed.has(u.id))
 const moving=p.units.filter(u=>changed.has(u.id)).sort((a,b)=>Number(b.lock.position||exact.has(b.id))-Number(a.lock.position||exact.has(a.id)))
 const placed=[...fixed]
 for(const u of moving){
  const side=sides.get(u.id)
  const ok=fits(p,u,placed)&&(!side||route(u,side,placed).clear)
  if(!ok){
   const strict=exact.has(u.id)||u.lock.position
   let result=!strict&&find(p,u,placed,side)
   if(!result&&allowOthers&&!strict){
    const neighbors=placed.filter(v=>v.floor===u.floor&&!v.lock.position&&!changed.has(v.id)).sort((a,b)=>Math.hypot(u.x-a.x,u.y-a.y)-Math.hypot(u.x-b.x,u.y-b.y))
    for(const v of neighbors.slice(0,8)){
     const keep=placed.filter(x=>x!==v),a=find(p,u,keep,side)
     if(!a)continue
     const b=find(p,v,[...keep,a])
     if(b){Object.assign(v,b);result=a;break}
    }
   }
   if(!result)throw Error(u.name+' 无可用位置或被锁定，原稿未改。请调整坐标、换入口方向或允许局部移动。')
   Object.assign(u,result)
  }
  delete u.exactSize
  placed.push(u)
 }
}
export function route(u,side,units){
 const [dx,dy]=({east:[1,0],west:[-1,0],north:[0,-1],south:[0,1]})[side]||[]
 if(dx==null)throw Error('入口方位使用 east/west/north/south')
 const x=u.x+(1+dx)*u.w/2,y=u.y+(1+dy)*u.h/2
 const rows=units.filter(v=>u.floor===v.floor&&u.id!==v.id)
 const length=Math.max(0,...rows.map(v=>dx===1?v.x+v.w-x:dx===-1?x-v.x:dy===1?v.y+v.h-y:y-v.y))+3
 const x0=x+dx*length,y0=y+dy*length
 const box={x:Math.min(x,x0)-(dx?0:.3),y:Math.min(y,y0)-(dy?0:.3),w:dx?length:.6,h:dy?length:.6}
 const conflicts=rows.filter(v=>collides(box,v)).map(v=>v.id)
 return {x,y,x0,y0,clear:!conflicts.length,conflicts}
}
export function verify(p){
 const errors=[]
 const floors=new Map()
 for(const u of p.units){
  if(!Number.isInteger(u.floor)||u.floor<1||u.floor>p.floors||![u.w,u.h,u.a].every(v=>Number.isFinite(v)&&v>0)||![u.x,u.y].every(Number.isFinite)||Math.abs(u.w*u.h-u.a)>.00001)errors.push(u.id+' 无效几何')
  const layer=floors.get(u.floor)||[]
  if(!fits(p,u,layer))errors.push(u.id+' 重叠或越界')
  layer.push(u);floors.set(u.floor,layer)
 }
 for(const e of p.entrances){
  const u=p.units.find(v=>v.id===e.unit)
  if(!u||u.floor!==1||!route(u,e.side,p.units).clear)errors.push(e.name+' 入口直线被遮挡或目标不在首层')
 }
 return errors
}
