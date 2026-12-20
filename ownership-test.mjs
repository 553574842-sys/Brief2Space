import assert from 'node:assert/strict'
import {buildPlan} from './merge.mjs'
import {trace} from './requirements.mjs'
import {sheets,graph} from './layers.mjs'
import {locationErrors} from './location.mjs'
import {serviceReview,prioritize} from './support.mjs'
import {modify} from './modify.mjs'
const brief='18#栋A座：\n|一层|门厅|\n|二层|交通|\n18#栋B座：\n|一层|门厅|\n|二层|交通|\n备注：以上A座、B座每栋均设一台电梯。'
const rooms=[2,3,5,6,7,7].map((line,i)=>({name:['甲门厅','甲交通','乙门厅','乙交通','18#A-电梯','18#B-电梯'][i],line,scope:'pending',n:i>=4?1:null,groupArea:null}))
const {p}=buildPlan({brief,rooms,planning:true,kb:{figures:[]}})
assert.deepEqual(locationErrors(p),[])
assert.deepEqual(trace(p).filter(t=>t.kind==='表外').map(t=>t.roomId),['T5','T6'])
const next=modify(p,[{id:'T6',rename:'东侧客梯'}])
assert.equal(trace(next).find(x=>x.name==='B座电梯').roomId,'T6')
assert.deepEqual(sheets(next).views.filter(v=>v.level).map(v=>v.ids.at(-1)),['T5','T5','T6','T6'])
next.rooms[5].building='A座'
assert.ok(locationErrors(next).length)
const x={rooms:['走道','门厅','卫生间','其他房间'].map((name,i)=>({name,id:'T'+i,building:i===1?'B座':'A座',floor:1})),links:[]}
assert.equal(serviceReview(x,new Map()).length,2)
assert.ok(serviceReview(x,new Map()).every(r=>!r.candidates.some(([i])=>i==='T1')))
x.links=[[0,2],[2,3],[0,3]].map(([a,b],i)=>({fromId:'T'+a,toId:'T'+b,type:'一般',proof:i===2?'brief':'proposal'}))
const g=prioritize(graph(x,sheets(x).all))
assert.equal(g.secondary,1)
assert.equal(g.edges.filter(e=>e.secondary&&e.category==='原文').length,0)
console.log('楼栋/层、改名后 ID、共用设施、建议线分层通过')
