import assert from 'node:assert/strict'
import {sheets,graph,canvasEdit} from './layers.mjs'
import {scene,paint} from './studio-graph.mjs'
import {canonicalOps} from './protocol.mjs'
import {separate} from './free.mjs'
const rooms=['1层门厅','1层宿舍','2层门厅','2层宿舍','电梯'].map((name,i)=>({name,id:'T'+(i+1),line:1,a:35}))
const p={title:'自测',brief:'公寓',rooms,network:{clusters:[{name:'居住',ids:['T2','T4']},{name:'交通',ids:['T1','T3','T5']}],ties:[]},links:[[1,2],[3,4],[1,5],[3,5]].map(([a,b])=>({fromId:'T'+a,toId:'T'+b,type:'密切'}))}
const {main,all}=sheets(p)
assert.equal(main.family.length,2)
assert.equal(graph(p,all,['G0','G1']).nodes.length,2)
const g=scene(p)
assert.equal(g.nodes.length,3)
const svg=paint(g,p)
assert.ok(svg.includes('data-outline')&&!svg.includes('NaN'))
assert.equal(svg,paint(scene(p),p))
const points=g.nodes.map(({id,x,y},i)=>({id,x,y,locked:!i}))
const [{canvas}]=canonicalOps([{canvas:{scope:g.scope,points}}])
canvasEdit(p,canvas)
const bad=structuredClone(canvas);bad.points[0].x++
assert.throws(()=>canvasEdit(p,bad),/解锁/)
const a=scene(p).nodes
assert.equal(a[0].locked,true)
a[1].x=a[0].x;a[1].y=a[0].y
assert.equal(separate(a,new Set([a[0].id,a[1].id])),false)
assert.equal(separate(a,new Set([a[0].id])),true)
assert.equal(a[0].x,points[0].x)
assert.equal(sheets({...p,rooms:rooms.map((r,i)=>i===1?{...r,a:20}:r)}).main.family.length,1)
console.log('图层分合、组团、布局、锁定与冲突检查通过')
