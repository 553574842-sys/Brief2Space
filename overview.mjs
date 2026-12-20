import {positions,route,weight} from './layout.mjs'
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export function overview(p,colors,text,rect){
 const n=p.network
 if(!n)return {svg:'',h:0}
 const rows=n.clusters,links=n.ties
 const {points,height}=positions(rows,links,true)
 let svg=rect(12,166,1136,height+42,'#eef4f1')+text(34,194,'01    功能组团',17,'#204a43',700)+text(1124,193,rows.length+' 个组团　 /　'+links.length+' 条组团联系　 ·　按方案推演',14,'#4d6a63',500,'end')+'<g transform="translate(0 207)">'
 const prior=[]
 for(const l of links){
  const d=route(points.get(l.from),points.get(l.to),points,true,prior)
  const w=weight(l)
  svg+='<path data-tie="'+esc(l.from+' / '+l.to)+'" d="'+d+'" fill="none" stroke="'+(w<0?'#bd472b':'#688478')+'" stroke-width="'+(w>2?3.8:2.3)+'" '+(w<=1?'stroke-dasharray="6 4"':'')+'><title>'+esc([l.from,l.to,l.type,l.reason].join(' · '))+'</title></path>'
 }
 rows.forEach((g,i)=>{
  const {x,y}=points.get(g.name),c=colors[i%colors.length]
  const label=g.name.length>11?g.name.slice(0,10)+'…':g.name
  svg+='<g data-cluster="'+i+'"><title>'+esc(g.name+'　'+p.rooms.filter(r=>g.ids.includes(r.id)).map(r=>r.name).join('、'))+'</title><rect x="'+(x-89)+'" y="'+(y-25)+'" width="178" height="50" rx="24" fill="white" stroke="'+c+'" stroke-width="1.5"/><circle cx="'+(x-64)+'" cy="'+y+'" r="17" fill="'+c+'"/>'+text(x-64,y+5,String(i+1).padStart(2,'0'),13,'white',700,'middle')+text(x+16,y+5,label,Math.min(15,Math.floor(122/label.length)),c,650,'middle')+'</g>'
 })
 svg+='</g>'+text(34,238+height,'02    房间联系',17,'#204a43',700)+text(1124,237+height,'同色与编号表示组团　 /　 粗线表示密切或内含　 /　 悬停查看依据',14,'#4d6a63',500,'end')
 return {svg,h:height+85}
}
