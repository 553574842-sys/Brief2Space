import assert from 'node:assert/strict'
import {scanNotes,structure} from './completeness.mjs'
import {buildPlan} from './merge.mjs'
import {step} from './functional.mjs'
import {graph,sheets,leaves} from './layers.mjs'
const brief='甲栋：\n首层交通空间\n二层交通空间\n乙栋：\n首层交通空间\n二层交通空间\n备注：以上甲栋、乙栋每栋均设一台电梯。'
const make=()=>({title:'综合楼',brief,planning:true,kb:{figures:[]},basis:'net',rooms:[2,3,5,6].map((line,i)=>({line,name:(i<2?'甲栋':'乙栋')+(i%2?'二层':'首层')+'交通空间',n:1,unitArea:23}))})
const {p,claims}=buildPlan(make())
assert.equal(claims.length,4)
assert.deepEqual(p.rooms.slice(4).map(r=>[r.name,r.n,r.line,r.a]),[['甲栋电梯',1,7,null],['乙栋电梯',1,7,null]])
assert.equal(scanNotes('可选：根据需要设置电梯。不得另设办公室。').rows.length,0)
assert.equal(scanNotes('其他门厅，走道、卫生间等建筑面积自定。').rows.length,3)
const f=make();f.rooms.push({name:'甲栋电梯',n:1,line:7,scope:'pending'})
assert.equal(buildPlan(f).p.rooms.length,6)
const clusters=['甲栋','乙栋','竖向'].map((name,i)=>({name,ids:['T'+(2*i+1),'T'+(2*i+2)]}))
const draft=step(p,{clusters,ties:[{from:'甲栋',to:'竖向',type:'一般',reason:'服务各层'}],links:[]},false)
const s=structure(draft)
assert.equal(s.components.length,6);assert.equal(s.vertical.length,4);assert.equal(s.bridges.length,1)
const final=step(draft,{links:s.vertical.map(([from,to])=>({from,to,type:'一般',reason:'服务同栋公共空间'})),note:'各自使用本栋电梯'},true)
assert.equal(structure(final).components.length,2)
assert.equal(structure(final).vertical.length,0)
assert.equal(structure(final).bridges.length,0)
const t={rooms:[{id:'T1',name:'服务中心',zone:'一'},{id:'T2',name:'服务中心-茶水间',parent:'服务中心',scope:'included',zone:'一'},{id:'T3',name:'值班室',zone:'一'}],links:[{fromId:'T1',toId:'T2',type:'内含'}]}
const v=sheets(t).all
assert.equal(graph(t,v,[],true).nodes.length,2)
t.links.push({fromId:'T2',toId:'T3',type:'共享'})
assert.equal(leaves(t,v).size,0)
console.log('表外明示、可选过滤、同栋核对、跨组复查、内含项安全折叠通过')
