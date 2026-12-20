import {roomScene,roomPaper} from './room-map.mjs'
import {theme} from './themes.mjs'
import {paperGraph} from './paper.mjs'
import {initialFold,focus} from './focus.mjs'
import {graph,sheets,shortGroup,leaves} from './layers.mjs'
import {place,halo,lines} from './free.mjs'
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const palettes=[['#d7eae2','#235f50'],['#eadff1','#654576'],['#ffe7c0','#895018'],['#dce7f6','#345984'],['#f9deda','#914840'],['#e3ecd0','#526634'],['#d4edef','#27626a'],['#e5e4f6','#504785'],['#faeacc','#7b5529'],['#e4eaed','#405669']]
const ink='#193e3b',muted='#506961'
const txt=(x,y,t,size=17,c=ink,w=500,align='middle')=>'<text text-anchor="'+align+'" x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+w+'" fill="'+c+'">'+esc(t)+'</text>'
const cut=(s,n)=>s.length<=n?s:s.slice(0,n-1)+'…'
const line=(x,y,w,c,style='')=>'<path d="M'+x+' '+y+'h38" fill="none" stroke="'+c+'" stroke-width="'+w+'" '+style+'/>'
const roleColors={quiet:0,manage:1,service:2,lift:9,active:2}
const amt=n=>n.overview?n.measure.label:n.room?n.room.a==null?n.room.placement==='outside'?(n.room.scope==='included'?'外设 · 不另计':'外设 · 面积待核'):n.room.necessity==='optional'?'可选 · 待定':n.room.scope==='included'?'内含 · 不另计':n.room.unitArea?'单间 '+n.room.unitArea+' ㎡':'面积待定':(n.room.n>1?n.room.n+' 间 · ':'')+Number(n.room.a.toFixed(2)).toLocaleString('en-US')+' ㎡':'组团 · '+n.members.length+' 项'
function node(n,compact,t){
 const {id,name,x,y,r}=n
 const palette=palettes[(compact?roleColors[n.role]??n.group.color:n.group.color)%palettes.length]
 const bg=n.main?t.colors.accent:n.room?t.colors.linked:t.colors.other,fg=n.main?t.colors.selectedText:t.colors.ink,border=n.main?bg:t.colors.border
 const v=amt(n),lines=[],parent=n.room?.relatedRoom||n.room?.parent
 const short=parent?name.replace(parent,'').replace(/[（(][）)]/g,'').replace(/[（(][^）)]*内含[）)]/g,'').replace(/^[·：:—_ -]+/,''):name.replace(/[（(](?:原文)?(?:未给面积|自定|面积自定)[）)]/g,'')
 const lab=cut(short||name,22),size=Math.round(t.type.size*(n.main?1.45:1.25))
 const count=Math.min(3,Math.max(1,Math.ceil(lab.length/Math.floor(1.67*r/size))))
 const length=Math.ceil(lab.length/count);let fs=Math.min(size,Math.floor(1.67*r/length))
 const words=lab.split(/、/)
 if(count===2&&words.length===2&&words.every(t=>t&&t.length<=length+1)&&Math.max(...words.map(t=>t.length))*fs<1.64*r){
  lines.push(words[0],words[1])
 }else for(let i=0;i<lab.length;i+=length)lines.push(lab.slice(i,i+length))
 if(lines.length===2&&/^.{1,5}及.{1,5}$/.test(lab)){lines[0]=lab.split('及')[0];lines[1]=lab.split('及')[1]}
 if(lines.length===2){
  const cuts=[...lab.matchAll(/套|[-·（(]|办公室|阅览室|交通|档案|接待|工作/g)].map(m=>m.index+(/办公室|阅览室/.test(m[0])?m[0].length:0)).filter(i=>Math.min(i,lab.length-i)>=2&&Math.max(i,lab.length-i)<=length+1)
  if(cuts.length&&!lab.includes('及')&&!lab.includes('、')){
   const i=cuts.sort((a,b)=>Math.abs(a-lab.length/2)-Math.abs(b-lab.length/2))[0]
   lines.splice(0,2,lab.slice(0,i),lab.slice(i))
  }
 }
 fs=Math.min(fs,Math.floor(1.57*r/Math.max(...lines.map(t=>t.length))))
 const y0=-(lines.length-1)*(fs+3)/2-4
 const tag=n.room?'data-room="'+id+'"':'data-fold="'+id+'"'
 let str='<g '+tag+' data-node="'+id+'" data-cx="'+x+'" data-cy="'+y+'" data-value="'+(n.measure?.area??n.room?.a??'')+'" data-locked="'+!!n.locked+'" role="button" tabindex="0" aria-label="'+esc((n.room?.name||name)+' '+v)+'" transform="translate('+x+' '+y+')"><title>'+esc((n.room?.name||n.group.name)+' · '+(n.measure?.note||v)+' · '+(n.room?n.group.name:n.members.map(a=>a.name).join('、'))+(n.nested?.length?' · 内含 '+n.nested.map(t=>t.name).join('、'):'')+(n.locked?' · 已锁定':''))+'</title>'
 if(!n.room&&!n.overview)str+='<circle r="'+(r+6)+'" stroke="'+border+'" stroke-width="1.6" stroke-opacity=".7" fill="none"/>'
 str+='<circle class="disc" r="'+r+'" stroke="'+border+'" stroke-width="2" fill="'+bg+'"/>'
 lines.forEach((t,i)=>str+=txt(0,y0+i*(fs+3),t,fs,fg,700))
 str+=txt(0,y0+(lines.length-1)*(fs+3)+21,v,Math.min(16,Math.floor(2.28*r/v.length)),fg)
 if(n.nested?.length)str+='<g data-children="'+n.nested.length+'" transform="translate('+(-r*.7)+' '+(-r*.7)+')"><circle r="15" fill="#204e4b" stroke="white" stroke-width="2"/>'+txt(0,5,'+'+n.nested.length,13,'white',650)+'</g>'
 if(n.locked)str+='<g transform="translate('+(r*.69)+' '+(-r*.69)+')"><circle r="14" fill="#193e3b" stroke="white" stroke-width="2"/><rect x="-6" y="-1" width="12" height="9" rx="2" fill="white"/><path d="M-4 0v-4a4 4 0 0 1 8 0v4" stroke="white" fill="none" stroke-width="2"/></g>'
 return str+'</g>'
}
export function frame(g){
 const n=g.nodes,pts=n.flatMap(v=>[{x:v.x-v.r,y:v.y-v.r},{x:v.x+v.r,y:v.y+v.r}])
 const left=Math.min(...pts.map(x=>x.x))-65,right=Math.max(...pts.map(x=>x.x))+65
 const width=Math.ceil(Math.max(970,right-left))
 const x=Math.floor((right+left-width)/2)
 const top=Math.floor(Math.min(...pts.map(x=>x.y))-90),bottom=Math.ceil(Math.max(...pts.map(x=>x.y))+81)
 return {x,top,width,bottom}
}
function groupShapes(g,compact){
 const paths=[],labels=[],occupied=[]
 const title=(group,ns,c)=>{
  const full=shortGroup(group.name),name=cut(full,14),w=name.length*16+24
  const cx=ns.reduce((s,n)=>s+n.x,0)/ns.length
  const options=ns.flatMap(n=>[-1,1].flatMap(k=>[0,-1,1].map(d=>({x:n.x+d*w*.54,y:n.y+k*(n.r+33),k}))))
  const hits=(pt,other)=>Math.abs(pt.x-other.x)<w/2+other.w/2+7&&Math.abs(pt.y-other.y)<32
  const cost=pt=>g.nodes.reduce((s,n)=>s+(Math.hypot(Math.max(0,Math.abs(n.x-pt.x)-w/2),Math.max(0,Math.abs(n.y-pt.y)-15))<n.r+5?1e6:0),0)+occupied.filter(t=>hits(pt,t)).length*1e5+g.edges.filter(e=>e.w>0&&e.path.dots.some(t=>hits(pt,{...t,w:0}))).length*520+Math.abs(cx-pt.x)+(pt.k<0?0:15)
  const good=options.filter(o=>o.x-w/2>=g.box.x+2&&o.x+w/2<g.box.x+g.box.width-2).map(t=>({...t,score:cost(t)})).sort((a,b)=>a.score-b.score)[0]
  if(!good||good.score>=1e5)return
  const {x,y}=good
  occupied.push({x,y,w})
  labels.push('<g data-band="'+group.id+'" tabindex="0" role="button" aria-label="'+esc(full)+'"><title>'+esc(full+' · 点击折叠或拖动组团')+'</title><rect x="'+(x-w/2)+'" y="'+(y-15)+'" width="'+w+'" height="30" rx="9" fill="white" stroke="'+c+'" stroke-opacity=".26"/>'+txt(x,y+5,name,15,c,650)+'</g>')
 }
 for(const group of g.groups){
  const ns=g.nodes.filter(n=>n.group===group&&n.room)
  if(ns.length<2)continue
  const [bg,stroke]=palettes[(compact?roleColors[ns[0].role]??group.color:group.color)%palettes.length]
  const outline=halo(ns,g.nodes)
  if(outline)paths.push('<path data-outline="'+group.id+'" d="'+outline+'" fill="'+bg+'" fill-opacity=".27" stroke="'+stroke+'" stroke-opacity=".53" stroke-width="1.3" stroke-dasharray="6 5"><title>'+esc(group.name)+'</title></path>')
  title(group,ns,stroke)
 }
 return [paths.join(''),labels.join('')]
}
export function paint(g,p,show=false,box,expanded=show,focusId){
 if(g.roomMap)return roomPaper(g,p,show,focusId)
 lines(g)
 if(g.overview&&g.nodes.length)return paperGraph(g,p,show,focusId)
 const t=theme(p),C=t.colors,L=t.lines
 const compact=g.nodes.length<=10&&g.v.key!=='all'
 const {x,top,width,bottom}=g.box=box||frame(g)
 const [under,over]=groupShapes(g,compact)
 const edges=g.edges.map(e=>{
  if(!e.raw.some(t=>t.matrix)&&e.raw.every(t=>/内含|包含/.test(t.type))){
   const d=halo([e.a,e.b],g.nodes)
   return '<g data-kind="内含" data-edge="'+e.a.id+' '+e.b.id+'" data-proof="'+esc(e.raw[0].proof)+'"><title>'+esc(e.a.name+' · '+e.b.name+' 内含')+'</title><path d="'+d+'" fill="none" stroke="#537c70" stroke-opacity=".72" stroke-width="1.5" stroke-dasharray="5 4"/></g>'
  }
  const c=e.w<0?C.split:C.line,sw=(e.w<0?L.apart:e.w===3?L.strong:L.normal)*1.45
  const style=e.w<0?'stroke-dasharray="'+L.dash.join(' ')+'"':''
  return '<g data-category="'+esc(e.category)+'" data-kind="'+esc(e.type)+'" data-edge="'+e.a.id+' '+e.b.id+'" data-proof="'+esc(e.raw[0].proof)+'" '+(e.w<0?'class="separation"':e.secondary?'class="secondary"':'')+'><title>'+esc(e.category+' · '+e.raw.map(t=>t.from+' — '+t.to+' · '+t.type+' · '+t.reason).join('\n'))+'</title><path d="'+e.path.d+'" fill="none" stroke="'+c+'" stroke-width="'+sw+'" stroke-linecap="'+L.cap+'" '+style+'/></g>'
 }).join('')
 const h=bottom-top+160,y=top-90,base=bottom+17,sep=g.edges.filter(e=>e.w<0).length
 const folded=g.nodes.filter(n=>!n.room).length
 const title=folded===g.nodes.length?'功能组团':g.v.key==='all'?(folded?'组团与房间':expanded?'全部空间':'主要功能'):g.v.title
 const count=g.edges.length-sep-(expanded?0:g.secondary)
 const sub=g.overview?(g.mat.excluded.length?'分散配置另计 '+g.mat.excluded.length+' 组，见面积表。':'空白表示未提出联系。'):folded?'双圈为折叠组团。':''
 const stats=g.nodes.length+' 个气泡　'+count+' 条正向联系'+(show?'　'+sep+' 条分离提示':'')
 const style='[data-node],[data-band]{cursor:grab;touch-action:none;user-select:none} [data-node] text{pointer-events:none} [data-node]:focus .disc,[data-node]:hover .disc,[data-node].selected .disc{stroke-width:4;stroke:#183732} .secondary{display:none} .expanded .secondary{display:inline} .separation{display:none} .showSep .separation{display:inline} .muted{opacity:.17} [data-edge]:hover path{stroke-width:6}'
 let s='<svg xmlns="http://www.w3.org/2000/svg" data-studio="1" class="'+((show?'showSep':'')+(expanded?' expanded':''))+'" data-version="'+p.version+'" viewBox="'+[x,y,width,h].join(' ')+'" width="'+width+'" height="'+h+'" font-family="'+esc(t.type.family)+'" data-preset="'+t.id+'"><style>'+style+'</style><rect x="'+x+'" y="'+y+'" width="'+width+'" height="'+h+'" fill="'+C.paper+'"/>'
 s+=txt(x+22,y+30,cut(p.title,34),15,muted,550,'start')+txt(x+22,y+66,title+'   /   空间联系',24,ink,700,'start')+txt(x+width-22,y+64,stats,16,muted,500,'end')
 s+='<path d="M'+(x+22)+' '+(y+84)+'h'+(width-44)+'" stroke="#d6e1da"/>'
 s+=under+edges+over+g.nodes.map(n=>node(n,compact,t)).join('')
 const defs=[['密切',1.45*L.strong,C.line,''],['一般',1.45*L.normal,C.line,''],['分离建议',1.45*L.apart,C.split,'stroke-dasharray="'+L.dash.join(' ')+'"']]
 defs.forEach(([text,w,c,d],i)=>{const a=x+24+[0,164,289,414][i];s+=line(a,base,w,c,d)+txt(a+46,base+5,text,15,ink,500,'start')})
 s+=txt(x+width-24,base+5,g.overview?'圆面积示相对规模 · 小圆保留可读下限':'浅色为组团 · 细虚线包络内含项',15,muted,500,'end')
 s+=txt(x+23,base+35,'V'+p.version+'　·　'+(g.overview?'≥ 为已知部分，口径分列与面积待定项不参与缩放。'+g.basis+'　':'联系不等于相邻。')+sub+(g.hidden?' + 数字为内含项。':'')+(g.secondary&&!expanded?'另有 '+g.secondary+' 条次要联系。':'')+(!show&&sep?sep+' 条分离提示见完整图。':'')+'',14,muted,500,'start')
 return (s+'</svg>').replaceAll('fill="#193e3b"','fill="'+C.ink+'"').replaceAll('fill="#506961"','fill="'+C.ink+'"')
}
export function scene(p,v=sheets(p).main,fold,collapse=v.ids.length>=24,detail=false){
 const g=graph(p,v,fold??initialFold(p,v,collapse),collapse)
 if(g.overview){
  const scales=new Set(g.mat.groups.map(n=>n.scope).filter(Boolean))
  g.basis=scales.size===1?({net:'使用面积',gross:'建筑面积',pending:'表列面积，口径待核',outdoor:'室外面积'}[[...scales][0]]||''):(scales.size?'不同口径分别缩放':'')
  for(const n of g.nodes){
   n.main=false;n.overview=true
   n.measure=g.mat.groups.find(m=>m.id===n.id)
   const peak=Math.max(1,...g.mat.groups.filter(r=>r.scope===n.measure.scope).map(r=>r.area))
   n.r=49
  }
  for(const e of g.edges){e.secondary=false;e.category='组团建议'}
  g.secondary=0
 }else{
  focus(g)
  for(const e of g.edges)if(e.raw.some(t=>t.matrix)){e.secondary=false;e.category='组团建议'}
  g.secondary=g.edges.filter(e=>e.secondary).length
 }
 const all=g.edges
 g.edges=detail?all:all.filter(e=>!e.secondary)
 place(g,p)
 g.edges=all
 return g
}
export function studioGraph(p,v,fold,show){
 if(p.network?.presentation==='adaptive'&&(!v||v.key==='all'&&show&&fold?.length===0))return roomPaper(roomScene(p,!!v),p,true)
 if(!v&&p.network){
  const all=sheets(p).all
  return paint(scene(p,all,p.network.clusters.map((_,i)=>'G'+i),false),p,true,undefined,false)
 }
 return paint(scene(p,v,fold??(show?[]:undefined),show?false:undefined,!!show),p,show)}


