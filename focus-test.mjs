import assert from 'node:assert/strict'
import {graph,sheets} from './layers.mjs'
import {initialFold,focus} from './focus.mjs'
import {studioGraph} from './studio-graph.mjs'
const rooms=Array.from({length:22},(_,i)=>({id:'T'+i,name:'空间'+i,a:10+i,zone:'区'+(i%5)}))
const clusters=Array.from({length:5},(_,i)=>({name:'区'+i,ids:rooms.filter(r=>r.zone==='区'+i).map(r=>r.id)}))
const links=[[0,1,'detail','brief'],[1,2,'primary','proposal'],[0,2,'primary','proposal'],[2,4,'detail','proposal'],[3,8,'primary','reference']].map(([a,b,emphasis,proof])=>({fromId:'T'+a,toId:'T'+b,from:rooms[a].name,to:rooms[b].name,type:'一般',emphasis,proof,reason:'演示'}))
const p={rooms,links,title:'示例',network:{clusters,ties:[]}}
const v=sheets(p).main,fold=initialFold(p,v,false)
assert(fold.length&&!fold.includes('G0')&&!fold.includes('G1'))
const g=focus(graph(p,v))
assert.equal(g.secondary,1)
assert.deepEqual(g.edges.map(e=>!!e.secondary),[false,false,false,true,false])
const copy=JSON.stringify(p)
const main=studioGraph(p),all=studioGraph(p,v,[],true)
assert.match(main,/data-fold=/);assert.doesNotMatch(all,/data-fold=/)
assert.equal(all.match(/data-edge=/g).length,links.length)
assert.equal(all.match(/data-room=/g).length,rooms.length)
assert.equal(JSON.stringify(p),copy)
console.log('原文优先、弱线不强连、重要环路、自动折叠、完整图与数据无损通过')
