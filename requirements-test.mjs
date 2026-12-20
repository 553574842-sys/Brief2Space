import {strict as assert} from 'node:assert'
import {extractRequirements,trace,progress} from './requirements.mjs'
import {buildPlan} from './merge.mjs'
import {step} from './functional.mjs'
import {modify} from './modify.mjs'
import {account} from './account.mjs'
const brief='|房间名称|间数|使用面积小计|备注|\n|甲阅览室|1|100|内分隔小工作间|\n|乙阅览室|1|120|同上，再外设报刊厢|\n|报告厅|1|200|设储藏、小休息室、机房|\n|会议室|1|40|兼作接待室|\n|阅读区|1|80|可设研究间|'
const rooms=['甲阅览室','乙阅览室','报告厅','会议室','阅读区'].map((name,i)=>({name,line:i+2,n:1,groupArea:[100,120,200,40,80][i]}))
const make=()=>buildPlan({planning:true,brief,kb:{figures:[]},basis:'net',rooms:[...structuredClone(rooms),{name:'报刊厢',line:3,scope:'included',parent:'乙阅览室',n:null}]}).p
const p=make()
assert.equal(p.rooms.length,11)
assert.equal(p.rooms.filter(r=>r.name.endsWith('小工作间')).length,2)
assert.equal(p.rooms.find(r=>r.name==='报刊厢').scope,'pending')
assert.equal(p.rooms.find(r=>r.name==='报刊厢').parent,'')
assert.equal(p.links.find(l=>l.to==='报刊厢').type,'外设')
assert.equal(trace(p).find(t=>t.inherited).inherited,2)
assert.equal(trace(p).find(t=>t.kind==='兼用').status,'已记录')
assert.equal(trace(p).find(t=>t.force==='可选').status,'可选未设')
assert.equal(account(p).used,540)
assert.throws(()=>modify(p,[{id:'T6',placement:'inside'}]),/冲突/)
assert.equal(modify(p,[{id:'T6',scope:'included',areaSource:'confirmed',parent:'乙阅览室'}]).links.find(l=>l.to==='报刊厢').type,'外设')
assert.throws(()=>extractRequirements(brief,[{line:4,subject:'报告厅',name:'游泳池',kind:'空间'}]),/原文/)
assert.equal(extractRequirements('|房间名称|备注|\n|甲|同上|').at(-1).kind,'复核')
const x=buildPlan({planning:true,brief:'办公室\n文印室',rooms:[{name:'办公室',n:1,groupArea:20},{name:'文印室',n:1,groupArea:10}],kb:{figures:[]}}).p
const draft=step(x,{clusters:[{name:'办公',ids:['T1']},{name:'辅助',ids:['T2']}],ties:[{from:'办公',to:'辅助',type:'共享',reason:'文印共享'}],links:[]},false)
const first=step(draft,{note:'已补齐',independent:[{id:'T1',reason:'核查中'},{id:'T2',reason:'核查中'}]},true)
assert.ok(progress(first).retry)
assert.equal(first.network.reviews[0].resolved.length,0)
const fixed=step(first,{local:true,links:[{from:'T1',to:'T2',type:'共享',reason:'使用文印'}],note:'由办公人员使用文印室'},true)
assert.equal(progress(fixed).issues.length,0)
assert.deepEqual(fixed.network.reviews[1].resolved,['G1-2'])
const pending=step(first,{local:true,defer:[{id:'G1-2',reason:'服务对象不明'}],note:'暂缓'},true)
assert.equal(progress(pending).retry,false)
assert.equal(progress(pending).issues.length,1)
const second=step(first,{local:true,note:'仍需核查'},true)
const stop=step(second,{local:true,note:'待核'},true)
assert.ok(!progress(stop).retry&&progress(stop).issues.length===1)
assert.throws(()=>step(stop,{local:true,note:'再次自动重试'},true),/两次/)
console.log('同上、内外设、兼用、可选、独立计量、落盘比对、延后与两次局部补修上限通过')
assert.throws(()=>modify(p,[{id:'T6',scope:'outdoor'}]),/不等同室外/)
assert.throws(()=>modify(p,[{id:'T6',scope:'included',parent:'乙阅览室'}]),/未给出面积/)
const z=buildPlan({planning:true,kb:{figures:[]},basis:'net',brief:'|名称|间数|备注|\n|办公室套小会议室|1||\n|小会议室|2||',rooms:[{name:'办公室套小会议室',line:2,n:1,unitArea:70},{name:'小会议室',line:3,n:2,unitArea:35}]}).p
assert.equal(z.rooms.length,3);assert.equal(z.rooms[1].relatedRoom,undefined)
assert.equal(z.rooms[2].relatedRoom,z.rooms[0].name)
assert.equal(account(z).used,140)
assert.equal(trace(z).filter(x=>x.kind==='表列'&&x.status==='已落实').length,2)
console.log('独立会议室与套间同名消歧、修改后外设口径拦截通过')
const repeat=extractRequirements('|名称|备注|\n|卫生间||',[{line:2,name:'卫生间',subject:'卫生间',kind:'空间',position:'内部',force:'明确'}])
assert.equal(repeat.length,1);assert.equal(repeat[0].kind,'表列')
console.log('阻止同一表列主项再次成为自身的子空间')
