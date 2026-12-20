import {studioGraph} from "./studio-graph.mjs"
import {overview} from './overview.mjs'
import {positions,route,weight} from './layout.mjs'
import {apart} from './direction.mjs'
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const ink='#173e39',muted='#526e6b',rust='#ac4c28',colors=['#087c6c','#426bb2','#aa5a2e','#715096','#46783f','#ae4561','#286882','#806521']
const fmt=v=>v==null?'—':Number(v.toFixed(2)).toLocaleString('en-US')
const cut=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s
const text=(x,y,s,size=15,c=ink,weight=500,anchor='start')=>'<text x="'+x+'" y="'+y+'" fill="'+c+'" text-anchor="'+anchor+'" font-size="'+size+'" font-weight="'+weight+'">'+esc(s)+'</text>'
const rect=(x,y,w,h,fill,r=14)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'"/>'
export function numberFor(r){
 if(r.a!=null)return r.a
 // A range without a selected amount stays unset in every diagram.
 return null
}
const scope={included:'内含',outdoor:'室外',pending:'待核',net:'使用',gross:'建面'}
const edgeColor=l=>apart(l)?'#bd472b':l.proof==='brief'?'#132f45':l.proof==='reference'?'#00927c':'#8295af'
import {theme} from './themes.mjs'
export function diagram(p,key){
 const t=theme(p),C=t.colors
 if(key==='bubble'&&p.network)return studioGraph(p)
 const rel=key==='bubble',rows=p.rooms,groups=[...new Set(rows.map(r=>r.zone))]
 const teams=rel?p.network?.clusters:null
 const team=r=>teams?.findIndex(g=>g.ids.includes(r.id))??-1
 const color=r=>!rel?C.accent:colors[(team(r)>=0?team(r):groups.indexOf(r.zone))%colors.length]
 const rooms=new Map(rows.map(r=>[r.name,r])),seen=new Set()
 const edges=[...p.links].sort((a,b)=>['brief','reference','proposal'].indexOf(a.proof)-['brief','reference','proposal'].indexOf(b.proof)).filter(l=>{
  const k=JSON.stringify([[l.from,l.to].sort(),apart(l)])
  if(l.from===l.to||!rooms.has(l.from)||!rooms.has(l.to)||seen.has(k))return false
  seen.add(k);return true
 })
 const citedN=edges.filter(l=>l.proof==="reference").length
 const direct=edges.filter(l=>l.proof==='brief').length
 const max=Math.max(1,...rows.map(r=>numberFor(r)||0)),scale=(rel?43:53)/Math.sqrt(max+Math.sqrt(max)*10)
 const known=rows.filter(r=>numberFor(r)!=null)
 let y=137,body=rect(0,0,1160,117,ink,0)+text(30,34,rel?'02    /    空间关系网络图':'01    /    面积气泡图',19,'#b7e8d6',600)+text(30,73,cut(p.title||'面积策划',31),24,'white',700)
 body+=text(1130,37,rel?direct+' 原文   /   '+citedN+' 图示类比   /   '+(edges.length-direct-citedN)+' 建议':known.length+' 项有面积依据   /   '+(rows.length-known.length)+' 项待定',17,'#ebfff7',600,'end')
 body+=text(1130,73,'V'+p.version+'    ·    '+rows.length+' 项    /    ㎡',15,'#cbe5de',500,'end')
 body+=text(30,y+8,rel?'深蓝实线  任务书明示　　  绿色实线  资料集类比　　  灰蓝虚线  方案建议　　  红色  分离关系　　｜　 节点颜色区分功能区':'圆面积对应整组合计，颜色区分分区。试算值标注来源，空心虚线表示待定，位置不表示相邻。',16,muted)
 y+=30
 const node=(r,x,cy,w=210,compact=false)=>{
  const v=numberFor(r),rad=v==null?17:Math.sqrt(v)*scale,c=color(r)
  const status=r.scope==='included'?'内含':r.scope==='pending'?'待核':r.areaSource==='trial'?'试算':r.a==null&&v!=null?'中值':r.scope==='net'||r.scope==='gross'?scope[r.scope]:scope[r.scope]||''
  const name=r.name,limit=Math.floor(w/15),ty=cy+(compact?55:68)
  const label=v!=null?fmt(v)+' ㎡ · '+status:r.unitArea!=null?fmt(r.unitArea)+' ㎡/间 · 间数待定':r.unitMin!=null?fmt(r.unitMin)+'–'+fmt(r.unitMax)+' ㎡/间':'面积待定 · '+status
  let out='<g tabindex="0" role="button" aria-label="'+esc(name+' '+label)+'" data-room="'+r.id+'" data-cx="'+x+'" data-cy="'+cy+'" data-scale="'+scale+'" data-value="'+(v??'')+'"><title>'+esc(name+' · '+r.zone+' · '+label)+'</title>'
  if(compact)out+=rect(x-w/2,cy-44,w,147,'transparent',8)+rect(x-Math.min(w/2,Math.max(49,name.length*7.7+4,label.length*6.5)),cy+42,2*Math.min(w/2,Math.max(49,name.length*7.7+4,label.length*6.5)),56,'#f6f9f8',8)
  else out+=rect(x-w/2,cy-(compact?47:58),w,compact?151:178,'transparent',8)
  if(compact)out+='<circle fill="'+c+'" opacity=".065" cx="'+x+'" cy="'+cy+'" r="'+(rad+8)+'"/><circle cx="'+x+'" cy="'+cy+'" r="'+rad+'" fill="white"/>'
  out+='<circle class="disc" cx="'+x+'" cy="'+cy+'" r="'+rad+'" fill="'+(v==null?'white':c)+'" fill-opacity="'+(v==null?1:.22)+'" stroke="'+c+'" stroke-width="2" '+(v==null?'stroke-dasharray="4 4"':'')+'/>'
  if(v==null)out+=text(x,cy+5,'?',16,c,600,'middle')
  if(rad>20&&v!=null)out+=text(x,cy+5,r.id,13,c,700,'middle')
  if(compact&&team(r)>=0)out+=text(x-w/2+18,cy-22,String(team(r)+1).padStart(2,'0'),12,c,650,'middle')
  if(!r.mixed)out+='<circle class="grip" data-handle="'+r.id+'" cx="'+(x+rad)+'" cy="'+cy+'" r="8" stroke="white" stroke-width="2" fill="'+c+'"/>'
  if(name.length<=limit)out+=text(x,ty+7,name,15,ink,650,'middle')
  else out+=text(x,ty-1,name.slice(0,limit),14,ink,650,'middle')+text(x,ty+16,cut(name.slice(limit),limit),14,ink,650,'middle')
  out+=text(x,ty+37,label,label.length>18?12:14,v==null?muted:c,600,'middle')
  return out+'</g>'
 }
 const grid=(list,title,fill='#edf3f1')=>{
  if(!list.length)return
  const count=Math.ceil(list.length/5)
  body+=rect(20,y,1120,48+count*185,fill)+text(42,y+30,cut(title,36),18,ink,650)+text(1110,y+30,list.length+' 项',15,muted,600,'end')
  list.forEach((r,i)=>body+=node(r,136+i%5*222,y+108+Math.floor(i/5)*185))
  y+=62+count*185
 }
 if(!rel){
  let col=0
  for(const zone of groups){
   const list=rows.filter(r=>r.zone===zone)
   if(list.length>=5){if(col){y+=247;col=0}grid(list,zone);continue}
   const slots=list.length
   if(col+slots>5){y+=247;col=0}
   const left=20+col*226,w=slots*226-10
   body+=rect(left,y,w,232,'#edf3f1')+text(left+14,y+29,cut(zone,Math.floor((w-24)/16)),16,ink,650)
   list.forEach((r,i)=>body+=node(r,left+108+i*226,y+108,208))
   col+=slots
  }
  if(col)y+=247
 }else{
  const panel=overview(p,colors,text,rect)
  const {cols,points,height}=positions(rows.map(r=>({...r,zone:teams?.[team(r)]?.name||r.zone})),edges)
  for(const r of rows)points.get(r.name).label=Math.min(1110/cols/2,Math.max(59,r.name.length*7.7+6))
  const y0=169+panel.h
  body+=panel.svg+rect(12,y0,1136,height+8,'#f6f9f8')
  const world=new Map([...points].map(([k,v])=>[k,{...v,y:v.y+y0}]))
  const prior=[]
  for(const l of [...edges].sort((a,b)=>weight(b)-weight(a))){
   const a=world.get(l.from),b=world.get(l.to),c=edgeColor(l)
   const ref=l.proof==='brief'?'原文 L'+l.citation:l.proof==='reference'?'图示类比 '+l.figure:'方案建议'
   const label=esc([l.from+' — '+l.to,l.type,ref,l.reason,l.mappingReason||''].join(' · '))
   const d=route(a,b,world,false,prior)
   body+='<g data-kind="'+esc(l.type)+'" data-edge="'+esc(rooms.get(l.from).id+' '+rooms.get(l.to).id)+'" data-proof="'+(l.proof==='brief'?'brief':l.proof==='reference'?'reference':'proposal')+'" data-figure="'+esc(l.figure||'')+'"><title>'+label+'</title><path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="'+(weight(l)>2?3.8:weight(l)<0?1.7:weight(l)===1?1.65:2.5)+'" '+(apart(l)?'stroke-dasharray="3 7" opacity=".65"':l.proof==='proposal'?'stroke-dasharray="6 5"':'')+'/></g>'
  }
  for(const r of rows){
   const {x,y:cy}=world.get(r.name)
   body+=node(r,x,cy,Math.floor(1110/cols)-10,true)
  }
  y=y0+height+34
  const used=new Set(edges.flatMap(l=>[l.from,l.to]))
  const cited=[...new Set(edges.map(l=>l.figure).filter(Boolean))]
  body+=text(30,y,'独立节点 '+(rows.length-used.size)+' 项，表示暂无联系依据。'+(p.kb?'　画法参考 '+p.kb.style.id+'　功能类比 '+(cited.join(' / ')||'无'):'')+'　悬停连线查看详情。',15,muted)
  y+=22
  const skipped=p.links.length-edges.length
  if(skipped){body+=text(30,y+20,skipped+' 条端点未匹配或重复的联系未绘制，请检查原文与依据。',15,rust);y+=44}
 }
 body+=text(30,y+16,rel?'节点面积对应整组面积，空心为待定。图示类比仅供设计推敲，节点间距不代表实际距离。':'虚线空心节点不计量。内含、待核及室外项不计入已分配总额。',15,muted)
 y+=40
 const svg='<svg xmlns="http://www.w3.org/2000/svg" data-version="'+p.version+'" viewBox="0 0 1160 '+y+'" width="1160" height="'+y+'" font-family="Microsoft YaHei, sans-serif"><style>g[data-edge]:hover path{stroke-width:5}g[data-edge].selectedEdge path{stroke-width:4}g[data-room].selected .disc{stroke-width:4} .grip{visibility:hidden}g[data-room].selected .grip,g[data-room]:focus .grip,g[data-room]:hover .grip{visibility:visible}</style>'+rect(0,0,1160,y,'white',0)+body+'</svg>'
 if(rel)return svg
 return svg.replace('<svg ','<svg data-preset="'+t.id+'" ').replace(/font-family="[^"]*"/g,'font-family="'+esc(t.type.family)+'"').replaceAll('#edf3f1',C.paper).replaceAll('fill="#173e39"','fill="'+C.ink+'"').replaceAll('fill="#526e6b"','fill="'+C.ink+'"').replaceAll('fill="white" stroke="'+C.accent+'"','fill="'+C.paper+'" stroke="'+C.accent+'"').replaceAll('fill-opacity="0.22"','fill-opacity="0.17"')
}

