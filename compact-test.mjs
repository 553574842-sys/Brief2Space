import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {deliver} from './delivery.mjs'
import {prepare} from './modify.mjs'
import {repair} from './fix-input.mjs'
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'b2s-compact-'))
const file=k=>JSON.parse(fs.readFileSync(path.join(tmp,k+'.json'),'utf8'))
const build=(requestId,rooms,extra={})=>deliver('build',{requestId,data:{rooms,...extra}},tmp)
try{
 const seed=[{name:'教室',unitArea:'15㎡',unitMin:15,unitMax:18},{name:'报告厅',n:'待定',groupArea:120},{name:'设备',n:1,note:'暂记1项',groupArea:null},{name:'办公室',n:'3间',unitArea:20}]
 const first=build('start',seed,{control:{target:1000,tolerance:'5%'}})
 assert.ok(first.ok,JSON.stringify(first.error))
 assert.equal(seed[0].unitArea,'15㎡')
 assert.ok(first.data.adjusted.some(x=>x.reason?.includes('占位')))
 let p=file('project')
 assert.deepEqual(p.rooms.map(x=>[x.n,x.unitArea,x.groupArea,x.quantityStatus]),[[null,15,null,'unknown'],[null,null,120,'unknown'],[null,null,null,'unknown'],[3,20,60,'known']])
 assert.equal(p.units.length,3)
 assert.equal(file('budget').used,180)
 assert.deepEqual([p.control.low,p.control.high],[950,1050])
 const change=(requestId,ops,version=1)=>deliver('modify',{requestId,projectId:first.projectId,version,data:{ops}},tmp)
 assert.equal(change('negative',[{id:'T1',unitArea:-2}]).ok,false)
 assert.equal(change('bad',[{id:'T1',n:4,unitArea:15,groupArea:120}]).ok,false)
 assert.equal(file('project').version,1)
 const edit=change('qty',[{id:'T1',n:4},{id:'T2',n:3}])
 assert.ok(edit.ok,JSON.stringify(edit.error))
 p=file('project')
 assert.equal(file('budget').used,240)
 assert.equal(p.units.length,10)
 assert.deepEqual(p.rooms.slice(0,2).map(x=>[x.n,x.unitArea,x.groupArea,x.groupMin,x.groupMax]),[[4,15,60,60,72],[3,40,120,null,null]])
 assert.equal(deliver('validate',{},tmp).ok,true)
 const rename=deliver('modify',{requestId:'pending',version:2,projectId:first.projectId,message:'更新待定项',data:{ops:[{id:'T3',rename:'机房',note:'待定'}]}},tmp)
 assert.ok(rename.ok,JSON.stringify(rename.error))
 assert.equal(file('project').rooms[2].name,'机房')
 assert.equal(prepare({brief:'多功能厅120㎡'}).rooms[0].n,null)
 const trial=prepare({rooms:[{name:'值班室',n:null,trialN:7,unitArea:20}]})
 assert.deepEqual([trial.rooms[0].n,trial.rooms[0].trialGroupArea,trial.rooms[0].groupArea,trial.units.length],[null,140,null,0])
 const c=brief=>prepare({rooms:[{name:'会议室',n:1,a:30}],brief}).control
 const four=t=>[t.target,t.minimum,t.maximum,t.tolerance]
 assert.deepEqual(four(c('总建筑面积 3500--4000m2')),[null,3500,4000,0])
 assert.deepEqual(four(c('总建筑面积 6000㎡，允许±5%')),[6000,null,null,.05])
 assert.deepEqual(four(c('总建筑面积控制在1800㎡以内（允许±5%）')),[null,null,1800,.05])
 assert.deepEqual(four(c('总建筑面积不低于3000㎡')),[null,3000,null,0])
 assert.throws(()=>prepare({rooms:seed,control:{minimum:500,maximum:400}}),/下限/)
 const fixed=repair({action:'build',data:{rooms:[{name:'门厅（含值班室）',groupArea:100},{name:'值班室',scope:'included',parent:'门厅',n:null}]}})
 assert.equal(fixed.req.data.rooms[1].parent,'门厅（含值班室）')
 assert.equal(fixed.req.data.rooms[1].groupArea,null)
 console.log('间数待定、单间与整组独立保存、补填数量重算、控制条件及自动修复通过')
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
