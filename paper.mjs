import {themes,theme} from './themes.mjs'
import {matrix} from './matrix.mjs'
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const line=(t,kind,d)=>{
 const l=t.lines,sep=kind==='分离'
 return '<path d="'+d+'" stroke="'+(sep?t.colors.split:t.colors.line)+'" stroke-width="'+(sep?l.apart:kind==='密切'?l.strong:l.normal)+'" fill="none" stroke-linecap="'+l.cap+'"'+(sep?' stroke-dasharray="'+l.dash.join(' ')+'"':'')+'/>'
}
const txt=(x,y,s,F,fill,size=F.size,w=F.weight,font=F.family,anchor='middle')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" fill="'+fill+'" font-family="'+esc(font)+'" font-size="'+size+'" font-weight="'+w+'" letter-spacing="'+F.tracking+'">'+esc(s)+'</text>'
function disc(t,r,active,near,dashed){
 const N=t.circle,C=t.colors,solid=active&&N.selection!=='outline'
 const fill=solid?C.accent:dashed||active?C.paper:near?C.linked:C.other
 const stroke=active||near?C.accent:C.border
 const sw=active?(solid?N.stroke+.6:3):N.stroke
 return (active&&N.selection==='ring'?'<circle r="'+(r+N.ringGap)+'" fill="none" stroke="'+stroke+'" stroke-width="'+N.ringWidth+'"/>':'')+
 '<circle class="disc" r="'+r+'" stroke="'+stroke+'" fill="'+fill+'" stroke-width="'+sw+'"'+(dashed?' stroke-dasharray="'+N.optionalDash.join(' ')+'"':'')+'/>'
}
const fg=(t,on)=>on&&t.circle.selection!=='outline'?t.colors.selectedText:t.colors.ink
export {disc,txt,esc,line}
export function nameLabel(t,raw,r,on,exact=false){
 const F=t.type,s=!exact&&raw.length>3?raw.replace(/区$/,''):raw
 const text=s.length>18?s.slice(0,17)+'…':s
 const rows=Math.max(1,Math.ceil(text.length/(exact?5:6))),len=Math.ceil(text.length/rows)
 const size=Math.min(F.size,((rows===1?2*r-t.circle.padding*2:1.56*r)/len-F.tracking))
 let res=''
 for(let i=0;i<rows;i++)res+=txt(0,size*(.35+(i-(rows-1)/2)*1.21),text.slice(i*len,(i+1)*len),F,fg(t,on),size,on?F.selectedWeight:F.weight)
 return res
}
export function thumbnail(t){
 const N=t.circle,C=t.colors
 return '<svg width="98" height="62" viewBox="0 0 188 112" aria-hidden="true"><rect width="188" height="112" rx="8" fill="'+C.paper+'"/>'+
 line(t,'密切','M32 65L94 35')+line(t,'一般','M94 35L156 65')+line(t,'分离','M32 65Q94 127 156 65')+
 [[32,65],[94,35],[156,65]].map(([x,y],i)=>'<g transform="translate('+x+' '+y+')">'+disc(t,N.diameter*.218,i===1,i===0,false)+'</g>').join('')+'</svg>'
}
export function palette(p,save){
 const t=theme(p),C=t.colors
 document.body.style.setProperty('--paper',C.paper)
 document.body.style.setProperty('--tone',C.accent)
 document.body.style.setProperty('--pen',C.ink)
 document.body.style.setProperty('--tint',C.linked)
 document.body.style.setProperty('--accent',t.id==='night'?'#2E4C68':C.accent)
 document.body.dataset.theme=t.id
 const list=document.getElementById('styles')
 list.innerHTML=themes.map(v=>'<button aria-pressed="'+(v===t)+'" title="'+v.type.display+' '+v.type.size+' px · Ø '+v.circle.diameter+'">'+thumbnail(v)+v.name+'</button>').join('')
 Array.from(list.children).forEach((b,i)=>b.onclick=()=>{document.getElementById('styleMenu').open=false;if(themes[i]!==t)save([{preset:themes[i].id}],'样式 · '+themes[i].name)})
}
export function paperGraph(g,p,show,focus){
 const t=theme(p),C=t.colors,F=t.type,ns=g.nodes
 const active=ns.find(n=>n.members.some(r=>r.id===focus))||g.hub||ns[0]
 const near=new Set(g.edges.filter(e=>e.w>0&&[e.a,e.b].includes(active)).flatMap(e=>[e.a,e.b]))
 const points=ns.flatMap(n=>[{x:n.x-50,y:n.y-50},{x:n.x+50,y:n.y+50}]).concat(g.edges.flatMap(e=>e.path.dots))
 const vals=k=>points.map(q=>q[k])
 const left=Math.floor(Math.min(...vals('x')))-18,top=Math.floor(Math.min(...vals('y')))-18
 const W=Math.max(215,Math.ceil(Math.max(...vals('x'))-left+18)),H=Math.ceil(Math.max(...vals('y'))-top+18)
 const kinds=['密切','一般','分离'].filter(k=>g.edges.some(e=>e.type===k)&&(k!=='分离'||show))
 const header=44,foot=36
 let svg='<svg xmlns="http://www.w3.org/2000/svg" data-studio="1" data-paper="true" data-preset="'+t.id+'" class="'+(show?'showSep':'')+'" data-version="'+p.version+'" viewBox="'+[left,top-header,W,H+header+foot].join(' ')+'" width="'+W+'" height="'+(H+header+foot)+'"><style>[data-node]{cursor:grab;touch-action:none;outline:none} [data-node] text{user-select:none;pointer-events:none} [data-node]:hover .disc,[data-node]:focus-visible .disc{stroke-width:2.8} [data-edge]:hover path{stroke-width:4.6} .separation{display:none} .showSep .separation{display:inline}</style>'
 svg+='<rect x="'+left+'" y="'+(top-header)+'" width="'+W+'" height="'+(H+header+foot)+'" fill="'+C.paper+'"/>'+txt(left+14,top-15,p.title,F,C.ink,Math.min(F.title,(W-30)/Math.max(1,p.title.length)),600,F.family,'start')
 for(const e of g.edges){
  svg+='<g data-category="'+esc(e.category)+'" data-kind="'+esc(e.type)+'" data-edge="'+e.a.id+' '+e.b.id+'" data-proof="'+esc(e.raw[0].proof)+'"'+(e.w<0?' class="separation"':'')+'><title>'+esc(e.raw.map(r=>[r.from,r.to,r.type,r.reason].join(' · ')).join('\n'))+'</title>'+line(t,e.type,e.path.d)+'</g>'
 }
 for(const n of ns){
  const a=n===active,m=n.measure,r=t.circle.diameter/2
  svg+='<g data-fold="'+n.id+'" data-node="'+n.id+'" data-cx="'+n.x+'" data-cy="'+n.y+'" data-value="'+(m.area??'')+'" data-locked="'+!!n.locked+'" role="button" tabindex="0" aria-pressed="'+a+'" aria-label="'+esc(m.name)+'" transform="translate('+n.x+' '+n.y+')"><title>'+esc([m.name,m.label,n.members.map(r=>r.name).join('、'),'双击展开'].join(' · '))+'</title>'+disc(t,r,a,near.has(n),m.role==='pending')+nameLabel(t,m.name,r,a)
  if(n.locked)svg+='<g transform="translate(33 -33)"><circle r="11" fill="'+C.ink+'"/><path stroke="'+C.paper+'" fill="none" d="M-4 0h8v5h-8z M-3 0v-3a3 3 0 0 1 6 0v3"/></g>'
  svg+='</g>'
 }
 kinds.forEach((k,i)=>{let x=left+14+i*69;svg+=line(t,k,'M'+x+' '+(top+H+12)+'h23')+txt(x+29,top+H+16,k,F,C.ink,F.legend,500,F.family,'start')})
 return svg+'</svg>'
}
export function areaSheet(p,focus,print=false){
 const t=theme(p),C=t.colors,F=t.type,A=t.area,groups=matrix(p).groups
 const peak=Math.max(1,...groups.map(g=>g.area||0)),cols=Math.min(3,groups.length),rows=Math.ceil(groups.length/cols)
 const scopes=new Set(groups.filter(g=>g.area).map(g=>g.scope))
 const msg=(scopes.size>1?'不同口径分列 · ':'')+(groups.some(g=>g.label.includes('试算'))?'≈ 试算　':'')+(groups.some(g=>g.unknown&&g.area)?'* 仅含已知部分　':'')+(groups.some(g=>!g.area)?'虚线圆待核':'')
 const height=rows*171+14,selected=groups.find(g=>g.ids.includes(focus))||groups[0]
 let s='<svg xmlns="http://www.w3.org/2000/svg" data-areas="groups" data-preset="'+t.id+'" data-version="'+p.version+'" width="480" height="'+(height+(print?82:0))+'" viewBox="0 '+(print?-40:0)+' 480 '+(height+(print?82:0))+'"><rect x="0" y="-40" width="480" height="'+(height+82)+'" fill="'+C.paper+'"/>'
 if(print)s+=txt(14,-10,p.title,F,C.ink,Math.min(F.title,440/Math.max(p.title.length,1)),600,F.family,'start')+txt(14,height+20,msg,F,C.ink,12,500,F.family,'start')
 groups.forEach((g,i)=>{
  const row=Math.floor(i/cols),len=Math.min(cols,groups.length-row*cols)
  const x=480*(i%cols+1)/(len+1)+(len===3?(i%cols-1)*36:0),y=85+row*171
  const on=selected===g,r=g.area?Math.sqrt(g.area/peak)*A.largestRadius:A.unknownRadius
  const title=g.name.replace(/区$/,''),name=title.length>9?title.slice(0,8)+'…':title
  const inside=r>=45&&name.length*F.size<1.68*r&&scopes.size<=1,dy=inside?-5:r+18
  const label=g.area?(g.label.includes('试算')?'≈ ':'')+g.area.toLocaleString('en-US')+' ㎡'+(g.unknown?' *':'')+(scopes.size>1?' '+({net:'使用',gross:'建筑',outdoor:'室外',pending:'待核'}[g.scope]||''):''):g.label
  const color=inside?fg(t,on):C.ink
  s+='<g data-area-group="'+g.id+'" role="button" tabindex="0" aria-pressed="'+on+'" aria-label="'+esc(g.name)+'" transform="translate('+x+' '+y+')"><title>'+esc(g.name+' · '+g.note)+'</title><rect x="-74" y="-71" width="148" height="169" fill="transparent"/>'+disc(t,r,on,true,!g.area)+txt(0,dy,name,F,color,Math.min(F.size,140/name.length),on?F.selectedWeight:F.weight)+txt(0,dy+F.value*F.leading,label,F,color,Math.min(F.value,154/label.length),500,F.number)+'</g>'
 })
 return {svg:s+'</svg>',groups,msg}
}
