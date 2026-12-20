import {areaFields,distribution} from './room-area.mjs'
import {diagram} from './diagrams.mjs'
import {areas,bubbles,flows} from './maps.mjs'
import {route} from './constraints.mjs'
export const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const f=n=>n==null?'—':Number(n.toFixed(2)).toLocaleString('en-US')
export function plan(p,only){
 const colors=['#237361','#4777af','#b55d33','#96658c','#737d31','#6465a4']
 const zones=[...new Set(p.rooms.map(r=>r.zone))]
 let body='',offset=0
 const text=(x,y,s,c='#1c4943',size=14,anchor='start')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-size="'+size+'" fill="'+c+'">'+esc(s)+'</text>'
 for(let i=1;i<=p.floors;i++){
  if(only&&only!==i)continue
  const units=p.units.filter(u=>u.floor===i)
  const entries=p.entrances.filter(e=>units.some(u=>u.id===e.unit)).map(e=>({...e,...route(units.find(u=>u.id===e.unit),e.side,units)}))
  const x0=Math.min(0,...units.map(u=>u.x),...entries.map(e=>e.x0)),y0=Math.min(0,...units.map(u=>u.y),...entries.map(e=>e.y0))
  const w=Math.max(15,p.bounds?.[i-1]?.w||0,...units.map(u=>u.x+u.w),...entries.map(e=>e.x0))-x0,h=Math.max(10,p.bounds?.[i-1]?.h||0,...units.map(u=>u.y+u.h),...entries.map(e=>e.y0))-y0
  const k=Math.min(32,858/w,820/h),X=x=>550+(x-x0-w/2)*k,Y=y=>offset+100+(y-y0)*k
  body+=text(28,offset+38,i+'F   /   '+units.length+' 间    '+f(units.reduce((s,u)=>s+u.a,0))+' ㎡','#164e43',21)+text(1072,offset+38,'矩形试排   ·   '+(p.bounds?'已给定矩形轮廓':'未定义建筑外轮廓')+'   ·   m','#54706b',15,'end')
  if(p.bounds)body+='<rect x="'+X(0)+'" y="'+Y(0)+'" width="'+p.bounds[i-1].w*k+'" height="'+p.bounds[i-1].h*k+'" fill="none" stroke="#123f33"/>'
  for(const u of units){
   const r=p.rooms.find(r=>r.id===u.type),c=colors[zones.indexOf(r.zone)%colors.length]
   const W=u.w*k,H=u.h*k,name=u.name+(r.n>1?' '+u.id.slice(1):''),sz=Math.min(17,W/(name.length+1),H/3.8)
   body+='<g data-unit="'+u.id+'" data-k="'+k+'" transform="translate('+X(u.x)+' '+Y(u.y)+')"><title>'+esc(name+' · '+u.id+' · '+f(u.w)+' × '+f(u.h)+' m')+'</title><rect width="'+W+'" height="'+H+'" rx="3" fill="'+c+'" fill-opacity=".12" stroke="'+c+'" stroke-width="1.5"/>'+text(W/2,H/2-2,name,c,sz,'middle')+text(W/2,H/2+sz*1.24,f(u.a)+' ㎡'+(Object.values(u.lock).some(Boolean)?' 锁':''),c,sz*.9,'middle')+'</g>'
  }
  for(const e of entries){
   const color=e.side==='west'?'#a5491c':'#345caa'
   body+='<path data-entry="'+esc(e.name)+'" d="M'+X(e.x0)+' '+Y(e.y0)+' L'+X(e.x)+' '+Y(e.y)+'" stroke="'+color+'" stroke-width="3" marker-end="url(#head)"/>'+text(X(e.x0),Y(e.y0)-8,e.name,color,15,'middle')
  }
  offset+=h*k+148
  for(const e of entries){body+=text(28,offset,'室外 → '+e.name+' → '+units.find(u=>u.id===e.unit).name+'   /   '+e.flow+'   ·   试排直线，未核门与走道', '#465b72',15);offset+=28}
  offset+=22
 }
 return '<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="'+offset+'" viewBox="0 0 1100 '+offset+'" font-family="Microsoft Yahei,sans-serif"><defs><marker id="head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L10 5 L0 10Z" fill="#284479"/></marker></defs><rect width="100%" height="100%" fill="white"/>'+body+'</svg>'
}
export function view(p,key,floor){
 if(key==='bubble'||key==='areas')return diagram(p,key)
 const q={...p,rooms:p.rooms.filter(r=>r.scope==='net'&&r.a)}
 if(key==='flow')q.links=p.links.map(l=>({...l,reason:l.reason+' · '+[l.from,l.to].map(name=>[...new Set(p.units.filter(u=>u.name===name).map(u=>u.floor+'F'))].join('/')||'—').join(' → ')}))
 const svg=key==='joint'?plan(p,floor):({bubble:bubbles,flow:flows,areas})[key](q)
 return svg.replace('<svg ','<svg data-version="'+p.version+'" ')
}
export function table(p){
 const rows=[['编号','分区','名称','数量','单间㎡','合计㎡','楼层','宽m','长m','口径','任务书行号','原文','说明','依据','版本']]
 for(const r of p.rooms){
  const us=p.units.filter(u=>u.type===r.id)
  if(p.planning&&r.a&&r.n)for(let i=1;i<=r.n;i++)us.push({id:r.id+'-'+i,a:r.a/r.n,floor:Array.isArray(r.floor)?r.floor[(i-1)%r.floor.length]:r.floor})
  for(const u of us.length?us:[null])rows.push([u?.id||r.id,r.zone,r.name,u?1:r.n,u?.a??(r.n==null?r.unitArea:r.a?r.a/r.n:null),u?.a??r.a,u?.floor,u?.w,u?.h,r.scope,r.line,r.source,[r.note,u?.note].filter(Boolean).join(" / "),r.ref,p.version])
 }
 return '\ufeff'+rows.map(row=>row.map(x=>'"'+String(x??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')
}

// Exactly one line per room type. Never repeat a group amount for every physical unit.
export function groupTable(p){
 const rows=[['类型编号','分区','名称','间数','单间面积㎡','整组面积㎡','单间下限㎡','单间上限㎡','整组下限㎡','整组上限㎡','不同单间面积×间数','口径','原文行','版本','数量状态','试算间数','试算合计㎡（不计入）','数量下限','数量上限','分项系数下限','分项系数取值','面积来源','原始间数','原始单间','原始整组','初稿分类','初稿依据','初稿数量及面积理由','初稿参考页','指标原文','参照房型','读图核验','文字层对照','数量推导','初选单间']]
 for(const r of p.rooms){
  const us=p.units.filter(u=>u.type===r.id),v=areaFields(r,us)
  rows.push([r.id,r.zone,r.name,r.n,v.unitArea,v.groupArea,v.unitMin,v.unitMax,v.groupMin,v.groupMax,v.mixed?distribution(us,String):'',r.scope,r.line,p.version,r.n==null?'待定':r.quantityStatus==='suggested'?'建议':'已知',r.trialN,r.trialGroupArea,r.nMin,r.nMax,r.kMin,r.k,r.areaSource,r.original?.n,r.original?.unitArea,r.original?.groupArea,r.proposal?.bucket,r.proposal?.basis,r.proposal?.why,p.areaPlan?.evidence?.pages.find(s=>s.id===r.proposal?.evidence)?.page,r.proposal?.quote,r.proposal?.metric?.name,r.proposal?.metric?.check,r.proposal?.metric?.ocr,r.proposal?.quantityBasis,r.proposal?.pref])
 }
 return '\ufeff'+rows.map(row=>row.map(x=>'"'+String(x??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')
}
