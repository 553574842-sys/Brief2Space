import {strict as assert} from 'node:assert'
import {roomScene} from './room-map.mjs'
import {studioGraph} from './studio-graph.mjs'
import {themes} from './themes.mjs'
import {canvasEdit} from './layers.mjs'
for(const count of [1,9,14,27,48]){
 const rooms=Array.from({length:count},(_,i)=>({name:'空间'+(i+1),id:'T'+(i+1),a:28,scope:'net'}))
 const clusters=Array.from({length:Math.ceil(count/7)},(_,i)=>({name:'单元'+i,ids:rooms.slice(i*7,i*7+7).map(r=>r.id)}))
 const links=count<2?[]:[{fromId:'T1',toId:'T2',from:'空间1',to:'空间2',type:'密切',reason:'直接交接',proof:'brief'}]
 const p={version:1,rooms,network:{clusters,ties:[],presentation:'adaptive'},links,title:'布局'}
 const g=roomScene(p)
 assert.equal(g.nodes.flatMap(n=>n.members).length,count)
 assert.equal(g.nodes.length===count,count<=14)
 assert.equal(roomScene(p,true).nodes.length,count)
 for(const a of g.nodes)for(const b of g.nodes)if(a!==b)assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>=a.r+b.r)
 canvasEdit(p,{scope:g.scope,points:g.nodes.map(({id,x,y})=>({id,x,y}))})
 for(const t of count===9?themes:[themes[0]]){
  const svg=studioGraph({...p,preset:t.id})
  assert(!/NaN|undefined|Infinity/.test(svg))
  if(count>1)assert(svg.includes('data-kind="密切" data-edge="T1 T2"'))
  assert(svg.includes(t.colors.paper))
 }
}
console.log('adaptive room membership, sizing, layout, canvas, and theme checks passed')

import {modify} from './modify.mjs'
import {readFileSync} from 'node:fs'
assert(!readFileSync(new URL('board.html',import.meta.url),'utf8').includes('#sheet .selectedEdge path{stroke-width:4}'))
