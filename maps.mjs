export {bubbles} from './graph.mjs'
const safe=s=>String(s??'').replace(/[\x00-\x1f]/g,' ').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
const colors=['#267a69','#426aaa','#bc6937','#975e85','#648245','#7760ac','#27788e','#985844']
const txt=(x,y,s,sz=16,c='#203d37',weight=400,anchor='start')=>'<text x="'+x+'" y="'+y+'" fill="'+c+'" font-size="'+sz+'" font-weight="'+weight+'" text-anchor="'+anchor+'">'+safe(s)+'</text>'
const rect=(x,y,w,h,c='#fff')=>'<rect x="'+x+'" y="'+y+'" rx="12" width="'+w+'" height="'+h+'" fill="'+c+'"/>'
function svg(title,info,b,h){
 return '<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="'+h+'" viewBox="0 0 1120 '+h+'" font-family="Microsoft Yahei, PingFang SC, sans-serif">'+rect(0,0,1120,h,'#f1f5f2')+rect(16,16,1088,98,'#173f39')+txt(40,54,title,25,'white',700)+txt(40,88,info,15,'#c3dfd5')+b+'</svg>'
}
const wrap=(s,k)=>String(s||'').match(new RegExp('.{1,'+k+'}','gu'))||['']
const block=(x,y,s,k,size,color,anchor='start')=>wrap(s,k).map((t,i)=>txt(x,y+i*(size+4),t,size,color,500,anchor)).join('')
function collect(rows,key){const m=new Map();for(const x of rows){let k=key(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x)}return m}
const format=n=>Number(n.toFixed(3)).toLocaleString('en-US')
export function areas(p){
 const max=Math.max(...p.rooms.map(r=>r.a));let b='',y=136,i=0
 for(const [zone,rows] of collect(p.rooms,r=>r.zone)){
  const c=colors[i++%colors.length]
  const names=Math.max(...rows.map(r=>wrap(r.name,12).length))
  const step=166+19*names,h=Math.ceil(rows.length/5)*step+56
  b+=rect(16,y,1088,h)+txt(38,y+34,zone,19,c,700)+txt(1076,y+34,rows.length+' 项   /   '+format(rows.reduce((n,r)=>n+r.a,0))+' ㎡',15,c,500,'end')
  rows.forEach((r,j)=>{
   const x=132+214*(j%5),cy=y+111+step*Math.floor(j/5),rad=59*Math.sqrt(r.a/max)
   b+='<g><title>'+safe(r.name+' · '+r.note+' '+r.ref)+'</title><circle cx="'+x+'" cy="'+cy+'" r="'+rad.toFixed(5)+'" fill="'+c+'" fill-opacity=".79"/>'+block(x,cy+80,r.name,12,15,'#183d35','middle')+txt(x,cy+85+19*names,format(r.a)+' ㎡  ·  '+r.n+' 块',14,'#54716a',400,'middle')+'</g>'
  });y+=h+15
 }
 return svg('01   面积气泡图   /   '+p.title.slice(0,28),'各圆面积与对应清单项的合计面积成比例。按分区排列，位置不表示相邻或实际平面。各项是否计入建筑面积请核对任务书。',b,y+6)
}
export function flows(p){
 let b='',y=136,i=0,j=0
 const routes=p.links.filter(e=>e.flow)
 for(const [key,rows] of collect(routes,e=>e.flow)){
  let c=colors[i++%colors.length]
  b+=rect(16,y,1088,49,c)+txt(36,y+31,key,18,'#fff',600)+txt(1078,y+31,rows.length+' 段',15,'#fff',500,'end');y+=55
  for(const e of rows){
   const ids=(e.status||'方案假设')+' · '+(e.ref||'未引证'),h=Math.max(89,46+19*Math.max(wrap(e.from,12).length,wrap(e.to,12).length),32+18*wrap(e.reason,30).length+17*wrap(ids,43).length)
   const cy=y+h/2
   b+=rect(16,y,1088,h)+txt(32,cy+5,'F'+String(++j).padStart(2,'0'),14,c,700)
   b+=block(180,cy+5-(wrap(e.from,12).length-1)*10,e.from,12,16,c,'middle')+block(464,cy+5-(wrap(e.to,12).length-1)*10,e.to,12,16,c,'middle')
   b+='<path d="M296 '+cy+'h51m-9 -6 9 6-9 6" fill="none" stroke="'+c+'" stroke-width="2.7"/>'
   b+=block(590,y+25,e.reason,30,14,'#293e3a')+block(590,y+30+18*wrap(e.reason,30).length,ids,43,13,c)
   y+=h+5
  }y+=14
 }
 if(!routes.length){b+=txt(40,y+30,'项目尚未标注方向。请为明确的单向连接填写流线类别。',18);y+=91}
 return svg('02   流线图   /   '+p.title.slice(0,28),'按人群或物品分组，每行是一段有方向的连接。其余 '+(p.links.length-routes.length)+' 条关系保留在功能关系页。来源编号对应项目依据，试排须复核。',b,y+8)
}
