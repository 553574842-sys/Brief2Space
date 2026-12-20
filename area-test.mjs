import assert from 'node:assert/strict'
import {prepare,modify,check} from './modify.mjs'
import {extract} from './schema.mjs'
const report=p=>check(p).budget
const p=prepare({brief:'总建筑面积不超过5,000㎡\n研究室 2间×35㎡\n接待 40㎡',basis:'net',k:.8,floors:2})
assert.equal(report(p).control.mode,'max')
assert.deepEqual(report(p).range,[null,5000])
assert.equal(report(p).estimate,137.5)
assert.equal(p.rooms[1].n,null)
assert.equal(report(p).estimateStatus,'在数值范围内 · 待核')
assert.equal(report(p).status,'待核实')
const q=prepare({cap:5100,tolerance:.05,k:.8,basis:'net',floors:2,rooms:[{name:'A',a:4264,n:1},{name:'B',scope:'included',a:80,parent:'A'},{name:'C',scope:'outdoor',a:900}]})
assert.equal(report(q).estimate,5330)
const layer={area:3200,source:'测试'}
assert.equal(report(modify(q,[{measurements:[layer,null]}])).outlineTotal,null)
const measured=modify(q,[{measurements:[{area:4500,source:'测试'},{area:1173.5,source:'测试'}]}])
assert.equal(report(measured).status,'轮廓超上限')
assert.equal(report(measured).delta,343.5)
assert.throws(()=>modify(q,[{measurements:[{area:4200}]}]))
const m=prepare({cap:6400,basis:'net',k:1,rooms:[{name:'甲',n:1,a:6050,zone:'整体'},{name:'乙',n:1,a:280,scope:'pending'},{name:'丙',a:null}],groups:[{name:'整体',target:6250}]})
assert.equal(report(m).scenarios.find(s=>s.name.includes('按独立使用面积')).value,6530)
assert.equal(report(m).status,'待核实')
const z=modify(m,[{id:'乙',scope:'gross',total:280},{id:'丙',scope:'net',total:30}])
assert.equal(report(z).used,6080);assert.equal(report(z).gross,280)
assert.throws(()=>modify(z,[{id:'甲',scope:'outdoor'}]))
assert.equal(extract('总建筑面积1.5万平方米\n休息厅30㎡×4间').rooms[0].a,120)
assert.equal(extract('总建筑面积1.5万平方米').cap,15000)
assert.equal(extract('总建筑面积 8000-9000㎡').control.high,9000)
assert.equal(extract('总建筑面积3000㎡\n附楼总建筑面积800㎡').controls.length,2)
assert.equal(extract('名称 数量 总面积\n茶室 3 90').rooms[0].a,90)
assert.equal(extract('名称 数量 单间面积\n茶室 3 90').rooms[0].a,270)
assert.equal(report(prepare({basis:'net',k:.8,rooms:[{name:'甲',a:100,n:2,min:40}]})).adjustable,20)
console.log('面积口径与阅读回归通过')

const splitCount=prepare({brief:'总建筑面积1000㎡\n休息室：40㎡（男、女各一间）',rooms:[{name:'休息室',n:1,a:40,line:2}]})
assert.equal(splitCount.rooms[0].n,2)
assert.equal(splitCount.units[0].a,20)
assert.equal(report(splitCount).used,40)
assert.equal(extract('办公室4×1250㎡').rooms[0].min,1250)
assert.equal(extract('办公室4×1250㎡\n库房3×1545㎡').rooms.length,1)
const loose=extract('总建筑面积12000㎡，使用面积：9000㎡\n每层建筑面积约2000-4000㎡')
assert.equal(loose.netTargets[0].value,9000)
assert.equal(loose.control.mode,'target')
assert.equal(loose.controls.length,1)
assert.equal(extract('总建筑面积控制在 500m2\n内（上下浮动不超过5%）').control.ceiling,500)
assert.equal(extract('总建筑面积7000到8500㎡，允许±5%').control.low,7000)
console.log('数量、分区与总量回归通过')

const cross=prepare({brief:'总建筑面积控制在750m\n2内（按轴线计算，上下浮动不超过5%）',basis:'net',k:.8,rooms:[{name:'教室',a:610,n:1}]})
assert.equal(report(cross).control.ceiling,750)
assert.equal(report(cross).control.high,787.5)
assert.match(report(cross).estimateStatus,/^超原文上限，浮动待核/)
assert.match(report(cross).control.source,/上下浮动/)
assert.equal(extract('建筑面积 750m\n²内').control.mode,'max')
assert.equal(extract('总建筑面积 750m\n20台设备').control,undefined)


for (const line of [9200,1,2]){
 const src='总建筑面积9200M2，总投资另定\n分项要求在5%以内'
 const u=prepare({brief:src,cap:9200,control:{mode:'max',line,high:9200,tolerance:.05},tolerance:.05,rooms:[{name:'厅',a:100,n:1}]})
 const b=report(u)
 assert.equal(b.control.mode,'target')
 assert.equal(b.control.line,1)
 assert.equal(b.control.tolerance,0)
 assert.equal(b.control.high,null)
}
console.log('控制条件来源核对通过')

