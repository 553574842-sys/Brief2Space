import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {prepare,modify} from './modify.mjs'
import {load} from './project.mjs'
import {deliver} from './delivery.mjs'
import {groupTable} from './views.mjs'
const tmp=mkdtempSync(path.join(os.tmpdir(),'b2s-room-groups-'))
const run=(action,params)=>deliver(action,params,tmp)
const data={basis:'net',rooms:[
 {name:'诊室',n:4,unitArea:15,unitMin:15,unitMax:20},
 {name:'阅览室',n:6,groupArea:300,groupMin:300,groupMax:360},
 {name:'附属',n:1,scope:'included',parent:'诊室',groupArea:9},
 {name:'楼梯',n:1,groupArea:null}]}
const a=run('build',{requestId:'new',data})
assert.equal(a.data?.used,360,JSON.stringify(a.error))
const fields=r=>[r.unitArea,r.groupArea,r.unitMin,r.unitMax,r.groupMin,r.groupMax]
assert.deepEqual(fields(a.data.rows[0]),[15,60,15,20,60,80])
assert.deepEqual(fields(a.data.rows[1]),[50,300,50,60,300,360])
assert.deepEqual(fields(a.data.rows[3]),[null,null,null,null,null,null])
const edit=(requestId,version,op)=>run('modify',{projectId:a.projectId,requestId,version,data:{ops:[op]}})
assert.equal(edit('bad',1,{id:'T1',unitArea:15,groupArea:75}).error.code,'AREA_CONFLICT')
assert.equal(load(tmp).version,1)
assert.equal(edit('u',1,{id:'T1',unitArea:17}).data.used,368)
assert.deepEqual(fields(load(tmp).rooms[0]),[17,68,15,20,60,80])
assert.equal(edit('g',2,{id:'T1',groupArea:72}).data.used,372)
assert.deepEqual(fields(load(tmp).rooms[0]),[18,72,15,20,60,80])
assert.equal(edit('m',3,{id:'U1',area:16}).data.used,370)
const p=load(tmp)
assert.equal(p.rooms[0].mixed,true)
assert.equal(p.rooms[0].unitArea,null)
assert.match(groupTable(p),/16 × 1 \/ 18 × 3/)
assert.equal(groupTable(p),readFileSync(path.join(tmp,'room-groups.csv'),'utf8'))
assert.equal(groupTable(p).split('\r\n').length,5)
assert.equal(run('validate',{}).ok,true)
const q=modify(p,[{id:'T1',count:5},{id:'T2',count:5}])
assert.equal(q.rooms[0].groupMin,75)
assert.equal(q.rooms[1].groupMin,300)
assert.equal(q.rooms[1].unitMin,60)
assert.throws(()=>prepare({rooms:[{name:'错',n:3,unitArea:10,groupArea:60}]}))
assert.throws(()=>prepare({rooms:[{name:'错',n:3,a:45,unitMin:15,groupMin:60}]}))
assert.throws(()=>prepare({rooms:[{name:'错',n:4,a:60,min:60,max:80}]}))
assert.equal(prepare({brief:'诊室 (15-20)*4',rooms:[{name:'诊室',line:1,n:4,a:60,min:60,max:80}]}).rooms[0].unitMin,15)
assert.equal(prepare({brief:'活动室 50–60X6=300–360',rooms:[{name:'活动室',line:1,n:6,a:300,min:300,max:360}]}).rooms[0].groupMax,360)
const onlyRange=deliver('build',{requestId:'r1',data:{basis:'net',k:.8,rooms:[
 {name:'A',n:4,unitMin:15,unitMax:20,unitArea:null},
 {name:'B',n:1,groupArea:40},
 {name:'C',n:1,groupArea:null,scope:'pending'}
]}},path.join(tmp,'range'))
assert.equal(onlyRange.data.used,40)
assert.deepEqual(onlyRange.data.roomRange,{low:100,high:120,priced:2,unselected:1,estimateLow:125,estimateHigh:150})
rmSync(tmp,{recursive:true,force:true})
console.log('单间/整组换算、异面积、待定、区间与回执回归通过')
