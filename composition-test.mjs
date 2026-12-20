import assert from 'node:assert/strict'
import {roomScene,roomPaper} from './room-map.mjs'
import {modify} from './modify.mjs'
import {canvasEdit} from './layers.mjs'
import {canonicalOps} from './protocol.mjs'
import {themes} from './themes.mjs'
import {compositions} from './composition.mjs'
const rooms=Array.from({length:12},(_,i)=>({id:'T'+(i+1),name:'空间'+(i+1),scope:'net',a:20+i}))
const links=rooms.slice(1).map((r,i)=>({fromId:i===7?'T2':'T1',toId:r.id,from:i===7?'空间2':'空间1',to:r.name,type:i===5?'密切':'一般',reason:'联系'}))
const network={presentation:'adaptive',clusters:Array.from({length:4},(_,i)=>({name:'组团'+i,ids:rooms.slice(i*3,i*3+3).map(r=>r.id)})),ties:[]}
let p={rooms,links,network,version:1,title:'视图测试'}
const select=composition=>p=modify(p,canonicalOps([{composition}]))
const layouts=new Set()
for(const [i,key] of Object.keys(compositions).entries()){
 select(key)
 const g=roomScene(p)
 layouts.add(JSON.stringify(g.nodes.map(n=>[n.x,n.y])))
 assert.deepEqual(p.rooms,rooms);assert.deepEqual(p.network,network);assert.deepEqual(p.links,links)
 for(const t of themes){
  const q={...p,preset:t.id}
  const sg=roomScene(q),svg=roomPaper(sg,q,true)
  assert(svg.includes('data-composition="'+key+'"'))
  assert(!/NaN|undefined|Infinity/.test(svg))
  assert.equal(sg.edges.length,links.length)
  assert.equal(sg.nodes.length,rooms.length)
  for(const e of sg.edges){
   assert(Math.abs(Math.hypot(e.a.x-e.path.dots[0].x,e.a.y-e.path.dots[0].y)-e.a.r)<1e-4)
  }
 }
 canvasEdit(p,{scope:g.scope,points:g.nodes.map(({id,x,y},k)=>({id,x:k?x:2000+i,y,locked:!k}))})
}
assert.equal(layouts.size,3)
Object.keys(compositions).forEach((key,i)=>{select(key);const g=roomScene(p);assert.equal(g.nodes[0].x,2000+i);assert(g.nodes[0].locked)})
assert.throws(()=>select('bad'))
assert.throws(()=>modify(p,[{composition:'axis',preset:'night'}]))
console.log('composition: 3 layouts x 9 themes, protocol, clipped links and separate position locks passed')
