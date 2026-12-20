import assert from 'node:assert/strict'
import {solve} from './allocation.mjs'
import {reconcile} from './indicators.mjs'
import {verifyIndicator} from './derive.mjs'
import {account} from './account.mjs'
const sheet={id:'E2',imageSHA:'scan',chapter:'示例',ocrText:'核验室50㎡/间为宜'}
const v={page:'E2',name:'核验室',text:'50㎡/间为宜',unit:[50,null]}
const rows=[v,{page:'E2',name:'阅图室',text:'每人2㎡，80–120㎡/间',unit:[80,120],rate:2},{page:'E2',name:'测试台',text:'≥10㎡/间，共50–100㎡',unit:[10,null],total:[50,100]}]
const {accepted}=reconcile([sheet],[{rows},{rows:rows.map(r=>r===v?{...r,unit:[50,50]}:r)}])
assert.equal(accepted.length,3)
assert.deepEqual(accepted[0].unit,[50,50])
assert.equal(reconcile([sheet],[{rows:[{...v,text:'80㎡/间',unit:[80,80]}]}]).accepted.length,0)
const e={pages:[{id:'E1',chapter:'示例',weights:[['I',50],['II',30],['III',20]],k:.5,page:1},sheet],indicators:accepted}
const p={control:{low:600,high:1000},planning:true,basis:'unknown',k:.8,units:[],links:[],warnings:[],groups:[],floors:1,rooms:rows.map(({name},i)=>({name,id:'T'+i,scope:'pending',n:null,areaSource:'unknown'}))}
const plan={reference:'E1',reason:'试算',rooms:p.rooms.map(({id},i)=>({id,n:2,maxN:8,people:50,unit:[130,25,160][i],category:['I','II','III'][i],why:'活动单元',metric:accepted[i].id}))}
const z=solve(p,e,plan)
assert.equal(z.rooms[0].unitArea,50);assert.equal(z.rooms[0].n,4)
assert.equal(z.rooms[1].unitArea,100)
assert(z.rooms[2].a<=100&&z.rooms[2].a>=50)
assert.equal(z.rooms[2].unitArea,100)
assert(!verifyIndicator({metric:accepted[2],value:100,n:2,group:200}))
const reduced=structuredClone(p);reduced.rooms[0].n=2;reduced.rooms[0].unitArea=70
const y=solve(reduced,e,plan)
assert.equal(y.rooms[0].unitArea,70);assert.equal(y.rooms[0].n,2)
assert.equal(y.rooms[0].proposal.metric,null)
assert.equal(account(y).estimate,680)
assert.equal(y.areaPlan.moves.length,0)
const low=structuredClone(p);low.control={low:920,high:1030}
assert(solve(low,e,plan).areaPlan.moves.length>0)
const demand=structuredClone(plan);demand.rooms[1].demand=65;assert.equal(solve(p,e,demand).rooms[1].n,2)
const other=structuredClone(p)
other.rooms[0].name='甲类实验室（应用）'
const conflicting=structuredClone(e)
conflicting.indicators[0].name='乙种实验室'
const tested=solve(other,conflicting,plan).rooms[0].proposal
assert.equal(tested.metric,null)
assert.equal(tested.rejectedMetric,accepted[0].id)
console.log('0.28 读图冲突、定值、整组上限、人均、已知优先、区间余量、整数调节和容量推导通过')
