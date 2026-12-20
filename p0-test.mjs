import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,readdirSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {create,update,load,history} from './project.mjs'
import {prepare,modify,check} from './modify.mjs'
import {extract} from './schema.mjs'
import {solve,stamp} from './joint.mjs'
import {normalize} from './core.mjs'
const root=mkdtempSync(join(tmpdir(),'brief-p0-'))
const x={title:'测试',cap:5100,tolerance:.05,k:.8,floors:2,rooms:[
 {name:'教室',zone:'教学',a:600,n:10,w:6},{name:'制作室',a:90,n:1,w:10,floor:2},
 {name:'门厅',a:120,n:1},{name:'门卫',scope:'included',parent:'门厅',a:10,n:1},
 {name:'室外',a:200,n:1,scope:'outdoor'},{name:'设备',n:1,a:null},{name:'交通',scope:'gross',a:50,n:1},
 {name:'其他',scope:'pending',a:8,n:1}],links:[{from:'教室',to:'门厅',reason:'假设'}],groups:[{name:'教学',target:800}]}
const a=create(x,root)
assert.equal(a.blocks,12);assert.equal(a.budget.used,810);assert.equal(a.budget.reserve,200);assert.equal(a.budget.estimate,1062.5)
assert.equal(a.budget.outside,200);assert.equal(a.budget.included,10);assert.equal(a.budget.pendingAmount,8)
assert.deepEqual(a.budget.range,[4845,5355]);assert.equal(a.budget.outlineTotal,null)
assert.throws(()=>create(x,root),/冲突/)
const run=(version,ops,extra)=>update({version,ops,...extra},root)
const lock={area:true,floor:true,dimensions:true,position:true}
run(1,[{id:'教室',lock}])
for(const operation of [{x:50},{area:75},{width:3},{floor:2},{count:2}])assert.throws(()=>run(2,[{id:'教室',...operation}]))
assert.throws(()=>run(1,[{k:.71}]),/冲突/)
assert.throws(()=>run(2,[{id:'制作室',floor:1,x:0,y:0}]))
assert.equal(load(root).version,2)
const ops=[{id:'制作室',floor:1},{entrance:{name:'后勤',flow:'物流',target:'制作室',side:'east',avoid:['门厅']}}]
const prev=run(2,ops,{preview:true})
assert.equal(load(root).version,2)
const b=run(2,ops)
assert.deepEqual(prev.changes,b.changes)
assert.deepEqual(b.changes.floorDelta,[90,-90]);assert.equal(b.changes.moved.length,1)
assert.deepEqual(load(root,2).units.slice(0,10),load(root).units.slice(0,10))
assert.equal(b.routes[0].clear,true)
assert.equal(history(root).length,3)
assert.equal(run(3,[],{restore:1}).version,4)
assert.equal(load(root).entrances.length,0)
run(4,[{id:'教室',rename:'专业教室'},{id:'设备',area:15}])
assert.equal(load(root).links[0].from,'专业教室')
for(const n of ['areas','bubble','flow','joint'])assert.match(readFileSync(join(root,n+'.svg'),'utf8'),/data-version="5"/)
assert.ok(!readdirSync(root).some(n=>/\.dxf/i.test(n)))
const old=normalize({rooms:[{name:'旧空间',n:2,a:70,w:5}]})
const {blocks}=solve(old)
old.positions={stamp:stamp(old),xy:blocks.map(({x,y})=>[x+2,y+1])}
assert.deepEqual(prepare(old).units.map(u=>[u.x,u.y]),old.positions.xy)
assert.equal(extract('名称,数量,单间面积\n活动室,3,60').rooms[0].a,180)
assert.equal(extract('会议室 4间×25㎡').rooms[0].a,100)
const t=extract('总建筑面积 3200㎡±5%\n.研修室 3×15~20㎡/间\n多功能厅120㎡（可合设）\n门厅按需自定')
assert.deepEqual(t.rooms.map(r=>r.a),[45,120]);assert.equal(t.tolerance,.05)
assert.equal(check(prepare({...x,bounds:[{w:100,h:50},{w:100,h:50}]})).budget.outlineTotal,10000)
const notes=run(5,[{id:'专业教室',note:'房间组备注',area:65},{id:'U1',note:'单间备注'}])
assert.deepEqual(notes.changes.notes,['T1','U1'])
assert.match(readFileSync(join(root,'rooms.csv'),'utf8'),/房间组备注 . 单间备注/)
assert.equal(load(root,6).rooms[0].note,'房间组备注')
assert.equal(load(root).units[0].note,'单间备注')
console.log('P0 OK',root)
