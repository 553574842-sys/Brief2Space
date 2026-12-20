import {graphData} from './graph.mjs'
import {apart} from './direction.mjs'
const sq=(x,y)=>x*x+y*y
const zoneColors=['#167763','#3f75a5','#a45b31','#795e9b','#6b803b','#a24968','#227a95','#766133']
export function collides(a,b,pad=0){
 return a.x<b.x+b.w+pad-1e-6&&a.x+a.w+pad>b.x+1e-6&&a.y<b.y+b.h+pad-1e-6&&a.y+a.h+pad>b.y+1e-6
}
const center=b=>[b.x+b.w/2,b.y+b.h/2]
function bounds(bs){return {x:Math.min(...bs.map(b=>b.x)),y:Math.min(...bs.map(b=>b.y)),r:Math.max(...bs.map(b=>b.x+b.w)),d:Math.max(...bs.map(b=>b.y+b.h))}}
export const stamp=p=>JSON.stringify([p.rooms.map(r=>[r.name,r.zone,r.w,r.a,r.n]),p.links.map(l=>[l.from,l.to,l.type,l.flow])])
export function solve(p){
 const g=graphData(p),rooms=p.rooms,placed=[],groups=[],pairs=[]
 const gap=1.2,zones=[...new Set(rooms.map(r=>r.zone))]
 const anchor=g.nodes.slice(0,rooms.length)
 const net=anchor.map(()=>new Map())
 for(const e of g.edges){
  const a=e.a.id,b=e.b.id
  if(!net[a]||!net[b])continue
  const weight=e.far?-1:e.hold?.18:e.links.some(l=>['相邻','直接连通'].includes(l.relation))?3:e.links.some(l=>l.flow)?1.5:1
  net[a].set(b,weight);net[b].set(a,weight)
  pairs.push({a,b,weight})
 }
 const order=rooms.map((r,i)=>i).sort((i,j)=>net[j].size-net[i].size||rooms[j].a-rooms[i].a)
 const origin=anchor[order[0]]
 const factor=Math.max(.06,Math.sqrt(rooms.reduce((s,r)=>s+r.a,0)/rooms.length)/160)
 for(const i of order){
  const room=rooms[i],w=room.w,h=room.a/room.n/w
  const cols=Math.max(1,Math.min(room.n,Math.round(Math.sqrt(room.n*(h+gap)/(w+gap)))))
  const W=(w+gap)*cols-gap,H=(h+gap)*Math.ceil(room.n/cols)-gap
  const target=anchor[i]
  const tx=(target.x-origin.x)*factor,ty=(target.y-origin.y)*factor
  const aims=[[tx,ty]]
  for(const g of groups){
   const [x,y]=center(g),dx=(W+g.w)/2+gap,dy=(H+g.h)/2+gap
   aims.push([x+dx,y],[x-dx,y],[x,y-dy],[x,y+dy])
   if(net[i].has(g.i))for(const sx of [-1,1])for(const sy of [-1,1])aims.push([x+sx*dx,y+sy*dy])
  }
  let best=null
  for(const [cx,cy] of aims){
   const box={x:cx-W/2,y:cy-H/2,w:W,h:H,i}
   if(groups.some(other=>collides(box,other,gap)))continue
   let cost=.45*sq(cx-tx,cy-ty)+.05*sq(cx,cy)
   for(const other of groups){
    const [x,y]=center(other)
    const d=Math.hypot(Math.max(0,Math.abs(x-cx)-(W+other.w)/2),Math.max(0,Math.abs(y-cy)-(H+other.h)/2))
    const wt=net[i].get(other.i)??(rooms[other.i].zone===room.zone?.25:0)
    if(wt<0)cost+=6*Math.max(0,1.3*Math.sqrt(Math.max(room.a,rooms[other.i].a))-d)**2
    else cost+=wt*(d*d+.08*sq(cx-x,cy-y))
   }
   if(!best||cost<best.cost)best={...box,cost}
  }
  if(!best)throw Error('未找到无重叠布局')
  groups.push(best)
  for(let j=0;j<room.n;j++)placed.push({id:i+'-'+j,i,j,name:room.name,zone:room.zone,color:zoneColors[zones.indexOf(room.zone)%zoneColors.length],x:best.x+(j%cols)*(w+gap),y:best.y+Math.floor(j/cols)*(h+gap),w,h})
 }
 const blocks=placed.sort((a,b)=>a.i-b.i||a.j-b.j)
 const box=bounds(blocks)
 for(const b of blocks){b.x-=box.x;b.y-=box.y}
 if(p.positions?.stamp===stamp(p)&&p.positions.xy?.length===blocks.length){
  const moved=blocks.map((b,i)=>({...b,x:p.positions.xy[i][0],y:p.positions.xy[i][1]}))
  if(moved.every((b,i)=>Number.isFinite(b.x)&&Number.isFinite(b.y)&&!moved.slice(0,i).some(a=>collides(a,b))))return {blocks:moved,pairs,manual:true}
 }
 return {blocks,pairs,manual:false}
}
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
export function planSvg(model){
 const {blocks,pairs}=model
 const {x,y,r,d}=bounds(blocks),k=Math.min(1110/(r-x),1150/(d-y)),H=Math.ceil((d-y)*k+148)
 const pt=b=>[(b.x-x)*k+45,(b.y-y)*k+98]
 let lines='',tiles=''
 const centroid=i=>{
  const bs=blocks.filter(b=>b.i===i)
  return [0,1].map(t=>bs.reduce((s,b)=>s+pt(b)[t]+(t?b.h:b.w)*k/2,0)/bs.length)
 }
 for(const {a,b,weight} of pairs){
  const [x1,y1]=centroid(a),[x2,y2]=centroid(b)
  lines+='<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="'+(weight<0?'#be5133':'#77978c')+'" stroke-width="2" stroke-dasharray="'+(weight<0?'9 6':'none')+'"/>'
 }
 for(const b of blocks){
  const [u,v]=pt(b),w=b.w*k,h=b.h*k
  const label=b.name+(b.j||blocks.some(x=>x.i===b.i&&x.j>0)?' '+(b.j+1):'')
  const fs=Math.min(17,w/(label.length+1),h/3)
  tiles+='<g data-box="'+b.id+'" transform="translate('+u+' '+v+')"><title>'+esc(label)+' · '+b.w.toFixed(2)+' × '+b.h.toFixed(2)+' m</title><rect width="'+w+'" height="'+h+'" fill="white" stroke="'+b.color+'" stroke-width="1.8"/><rect width="'+w+'" height="'+h+'" fill="'+b.color+'" opacity=".16"/><text fill="#173e36" font-size="'+fs+'" x="'+w/2+'" y="'+(h/2-fs*.14)+'">'+esc(label)+'</text><text font-size="'+fs*.84+'" x="'+w/2+'" y="'+(h/2+fs*1.05)+'" fill="'+b.color+'">'+Number((b.w*b.h).toFixed(2))+' ㎡</text></g>'
 }
 return '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="'+H+'" viewBox="0 0 1200 '+H+'" data-scale="'+k+'" font-family="Microsoft YaHei,sans-serif" text-anchor="middle"><rect width="100%" height="100%" fill="#f9fbf8"/><text x="45" y="39" font-size="23" text-anchor="start" font-weight="bold" fill="#143d35">空间图块试排　/　'+blocks.length+' 块</text><text x="45" y="68" text-anchor="start" font-size="15" fill="#44645b">按清单实际长宽绘制　·　连线表示联系，红虚线表示分离　·　未计入墙、走廊、基地及楼层条件</text><g data-net="1">'+lines+'</g>'+tiles+'</svg>'
}
