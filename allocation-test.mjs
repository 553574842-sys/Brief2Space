import assert from 'node:assert/strict'
import {areaMatch,solve,eligible,proposalSummary} from './allocation.mjs'
import {autoPlan} from './area-agent.mjs'
import {account} from './account.mjs'
import {guardDraft} from './desktop-wire.mjs'
const early={rooms:[{n:1,unitArea:110,areaSource:'trial',necessity:'suggested'},{n:3,unitArea:50,areaSource:'trial',line:2},{n:5,unitArea:80,areaSource:'confirmed'}]}
guardDraft(early,'任务要求\n房间3间，单间50㎡')
assert.equal(early.rooms[0].n,null)
assert.equal(early.rooms[0].unitArea,undefined)
assert.equal(early.rooms[1].n,3)
assert.equal(early.rooms[1].unitArea,50)
assert.equal(early.rooms[2].n,5)
const r=(id,scope='pending')=>({id,name:id,scope,areaSource:'unknown',a:null,n:null,unitArea:null,original:{n:null}})
const sample={planning:true,basis:'unknown',links:[],units:[],warnings:[],groups:[],floors:1,k:.8,control:{low:1500,high:2500,mode:'range'},rooms:[r('a'),r('b'),r('c'),r('d','outdoor'),{...r('e','net'),n:1,areaSource:'brief',a:100,unitArea:100}],zoning:[{name:'Z',ids:['a','b','c','d','e']}]}
const e={pages:[{id:'E1',weights:[['A',60],['B',40]],chapter:'样例',page:24,k:.6,excerpt:'每间100m2'}]}
const input={reference:'E1',reason:'参考分区',rooms:['a','b','c'].map((id,i)=>({id,n:i+1,category:i?'B':'A',pool:i===2?'indirect':'net',unit:i?200:550,min:50,max:760,evidence:'E1',quote:i?'不存在42':'每间100m2',why:'按并发活动'}))}
const p=solve(sample,e,input),b=account(p)
assert.equal(b.estimate,1750);assert.equal(b.used,1050);assert.equal(b.allocation.shared,600)
assert.equal(p.rooms[1].n,2);assert.equal(p.rooms[1].a,p.rooms[1].unitArea*2)
assert.equal(p.rooms[1].quantityStatus,'suggested')
assert.equal(p.rooms[1].proposal.evidence,null)
assert.equal(p.rooms[0].proposal.evidence,null)
assert.deepEqual(p.rooms.slice(3).map(t=>t.a),[null,100])
assert.equal(p.rooms[0].original.n,null);assert.equal(eligible(p).length,0)
assert.equal(eligible({...sample,control:{}}).length,0)
assert.throws(()=>solve(sample,e,{...input,rooms:input.rooms.slice(1)}))
assert.throws(()=>solve(sample,e,{...input,rooms:input.rooms.map(r=>({...r,n:0}))}))
assert.equal((await autoPlan(sample,null,async()=>e,async()=>input)).areaPlan.applied,true)
assert(areaMatch('房间 50～80㎡',60))
assert(!areaMatch('10m2/人',10))
assert(!areaMatch('300、500m2',600))
assert(!p.rooms[0].proposal.matched)
const retry=await autoPlan(sample,null,async()=>e,async d=>d.correct?input:{...input,rooms:input.rooms.map(t=>({...t,unit:100,max:315}))})
assert.equal(retry.areaPlan.attempts,2)
assert.equal(retry.areaPlan.unallocated,150)
const unavailable=await autoPlan(sample,null,async()=>({pages:[]}))
assert(!unavailable.areaPlan.applied);assert.deepEqual(sample.rooms,unavailable.rooms)
assert.equal(proposalSummary(p,{estimate:3000,used:1800,gross:0}).within,false)
console.log('0.27 面积试算、来源降级、固定项、室外排除、间数乘法、预算差额、重复调用与失败回退通过')
