import assert from 'node:assert/strict'
import {themes} from './themes.mjs'
import {areaSheet} from './paper.mjs'
import {studioGraph} from './studio-graph.mjs'
import {modify} from './modify.mjs'
import {canonicalOps} from './protocol.mjs'
const rooms=[530,75,null].map((a,i)=>({name:'空间'+i,id:'T'+i,a,scope:'net'}))
const clusters=rooms.map(r=>({name:r.name,ids:[r.id]}))
const ties=['一般','分离','密切'].map((type,i)=>({from:rooms[i].name,to:rooms[(i+1)%3].name,type,reason:'&'}))
const p={version:1,rooms,network:{clusters,ties},links:[],title:'样例'}
assert.equal(themes.length,9)
for(const t of themes){
 const q=modify(p,canonicalOps([{preset:t.id}]))
 const svg=studioGraph(q),area=areaSheet(q,'T0',true).svg
 assert.equal(svg.match(/data-edge=/g).length,3)
 assert.equal(svg.match(/data-node=/g).length,3)
 assert.ok(svg.includes('stroke-dasharray="'+t.lines.dash.join(' ')+'"'))
 assert.ok(svg.includes('class="disc" r="'+t.circle.diameter/2+'"'))
 assert.ok(area.includes('530 ㎡')&&area.includes('面积待定'))
 for(const v of [area,svg])assert.ok(!/NaN|undefined/.test(v)&&v.includes(t.colors.paper))
 assert.deepEqual({...p,preset:t.id},q)
}
assert.throws(()=>modify(p,[{preset:'invalid'}]))
console.log('九套制图样式与面积口径测试通过')
