import assert from 'node:assert/strict'
import {matrix,extent,matrixPanel} from './matrix.mjs'
import {studioGraph,scene} from './studio-graph.mjs'
import {sheets} from './layers.mjs'
const rooms=Array.from({length:6},(_,i)=>({name:'空间'+i,id:'T'+i,a:[320,40,80,20,null,450][i],scope:i===1?'included':'net'}))
const clusters=[[0,1],[2],[3],[4],[5]].map((ids,i)=>({name:'组团'+i,ids:ids.map(j=>'T'+j)}))
const ties=[[0,1,'密切'],[1,2,'共享'],[2,3,'分离']].map(([a,b,type])=>({from:'组团'+a,to:'组团'+b,type,reason:'<示例>',emphasis:'detail'}))
const p={version:4,rooms,network:{clusters,ties},links:[{fromId:'T0',toId:'T5',type:'密切',emphasis:'primary'}],title:'测试'}
const m=matrix(p)
assert.deepEqual(m.rows[1],['密切','—','一般','',''])
assert.equal(m.rows[3][2],'分离')
assert.equal(m.groups[0].area,320)
assert.equal(m.groups[3].area,null)
assert.equal(extent([{scope:'net',a:100},{scope:'gross',a:40}]).area,null)
assert.ok(matrixPanel(m).includes('&lt;示例&gt;'))
const svg=studioGraph(p)
assert.equal(svg.match(/data-fold=/g).length,5)
assert.equal(svg.match(/data-edge=/g).length,3)
assert.ok(!svg.includes('G0 G4')&&svg.includes('showSep')&&svg.includes('stroke-dasharray="7 5"'))
assert.equal(studioGraph({...p,network:{clusters,ties:[]}}).includes('data-edge='),false)
const g=scene(p,sheets(p).all,clusters.map((_,i)=>'G'+i))
assert.ok(g.nodes[0].r===g.nodes[1].r)
assert.equal(g.secondary,0)
assert.throws(()=>matrix({...p,network:{clusters,ties:[...ties,ties[1]]}}),/重复/)
console.log('矩阵对称、面积分列与内含扣除、三类线型、无推断连线、保留独立组团通过')
