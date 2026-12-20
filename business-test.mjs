import assert from 'node:assert/strict'
import {shapePlanning} from './planning.mjs'
import {businessAudit,businessIssues} from './business.mjs'
const data={brief:'|名称|间（套）数|每间建筑面积|要求|\n|男女厕所|||按规范要求|\n|技术室|若干|30||\n|会议室|2|50||\n|洗手间|||男女各一间|',rooms:['男女厕所','技术室','会议室','洗手间'].map((name,i)=>({name,line:i+2,n:2,groupArea:i===1?60:null}))}
const changes=shapePlanning(data)
assert.deepEqual(data.rooms.map(r=>r.n),[null,null,2,2])
assert.equal(data.rooms[1].unitArea,30)
assert.equal(data.rooms[1].groupArea??null,null)
assert.ok(changes.some(v=>v.field==='rooms[0].n'&&v.submitted===2))
const p={rooms:['产品设计','生产管理','厕所','普通公寓','活动室'].map((name,i)=>({name,id:'T'+i,building:'乙栋',floor:1,line:i+1})),links:[['T0','T2'],['T1','T2']].map(([fromId,toId])=>({fromId,toId,reason:'公共服务',type:'共享'})),network:{clusters:[{name:'甲',ids:['T0','T2']},{name:'乙',ids:['T1','T3','T4']}],ties:[{from:'甲',to:'乙',reason:'急救支援',type:'一般'}],note:'乙栋首层没有居室'}}
const b=businessAudit(p)
assert.equal(b.components.length,4)
assert.equal(b.serviceOnly.length,1)
assert.equal(b.factConflicts.length,1)
assert.equal(businessIssues(b).length,1)
p.network.note='乙栋首层有普通公寓，活动室需考虑动静干扰'
p.network.ties[0].reason='产品图纸交接'
p.links.push({fromId:'T0',toId:'T1',type:'一般',reason:'设计资料交接'})
const z=businessAudit(p)
assert.equal(z.components.length,3)
assert.deepEqual(z.factConflicts,[])
assert.deepEqual(z.serviceOnly,[])
console.log('未知数量保护、公共服务与业务分网、理由错配、楼层矛盾测试通过')

import {buildPlan} from './merge.mjs'
import {trace} from './requirements.mjs'
const school=buildPlan({brief:'|房间名称|间数|使用面积小计|\n|实验室|1|84|\n|仪器准备室|1|42|',planning:true,kb:{figures:[]},rooms:[{name:'实验室',n:1,line:2,groupArea:84},{name:'仪器准备室',n:1,line:3,groupArea:42,relatedRoom:'实验室'}]}).p
assert.equal(trace(school).find(t=>t.name==='仪器准备室').roomId,'T2')
school.network={clusters:[{name:'实验',ids:['T1','T2']}],ties:[]}
assert.equal(businessAudit(school).businessNodes,2)
console.log('独立计量且有服务对象的配套空间仍作为表列项参与业务检查')
