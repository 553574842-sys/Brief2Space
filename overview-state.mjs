import { scene } from './studio-graph.mjs'
import { sheets } from './layers.mjs'
import { load } from './project.mjs'

function overview(p) {
 const folded=p.network.clusters.map((_,i)=>'G'+i)
 const g=scene(p,sheets(p).all,folded,p.rooms.length>=24,false)
 return {scope:g.scope,points:g.nodes.map(({id,name,x,y,locked})=>({id,name,x,y,locked:!!locked}))}
}

export function currentLayout(root,version){
 const p=load(root,version)
 if(!p.network)return null
 const layout=overview(p)
 if(version<=1)return layout
 const prev=load(root,version-1)
 if(!prev.network)return layout
 const before=overview(prev)
 if(before.scope!==layout.scope||layout.points.some(q=>!before.points.some(t=>t.id===q.id&&t.name===q.name)))return layout
 layout.changedSincePrevious=layout.points.flatMap(q=>{
  const t=before.points.find(v=>v.id===q.id)
  return t.x===q.x&&t.y===q.y&&t.locked===q.locked?[]:[{id:q.id,name:q.name,fromX:t.x,fromY:t.y,wasLocked:t.locked,toX:q.x,toY:q.y,locked:q.locked}]
 })
 return layout
}
