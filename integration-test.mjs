import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import {join} from 'node:path'
import {extract} from './schema.mjs'
import {extractRequirements} from './requirements.mjs'
import {apply} from './index.mjs'
import {desktopWire,parameters} from './desktop-wire.mjs'
import {load} from './project.mjs'
import {extent} from './matrix.mjs'
import {deliver} from './delivery.mjs'
for(const [s,lo,hi] of [['8000±400㎡',7600,8400],['8000平方米（可调整±400平方米）',7600,8400],['8000㎡\n允许浮动5%',7600,8400],['约8000㎡',null,null],['不少于6000㎡',6000,null],['不超过6000㎡',null,6000],['6000–7000㎡',6000,7000]]){
 const c=extract('总建筑面积'+s).control
 assert.deepEqual([c.low,c.high],[lo,hi],s)
}
extractRequirements('供师生\n共同使用',[{name:'供师生共同使用',kind:'说明',line:1}])
assert.throws(()=>extractRequirements('供师生\n共同使用',[{name:'学生宿舍',kind:'说明',line:1}]))
const dir=fs.mkdtempSync(join(os.tmpdir(),'b2s-full-')),root=join(dir,'project')
try{
 fs.writeFileSync(join(dir,'brief.txt'),'建筑设计\n总建筑面积 8000 平方米（允许±400平方米）\n阅览室 20–30㎡ 3间\n附属用房 60㎡\n委托方\n另行确认')
 const tools={},run=desktopWire()
 apply({tools:{register:t=>tools[t.name]=t}},undefined,root)
 const call=(k,data={})=>run(root,tools['brief2space_'+k],{data},{signal:new AbortController().signal})
 assert.deepEqual(Object.keys(parameters(tools.brief2space_modify).properties),['data'])
 const a=await call('evidence',{section:'network',buildingType:'图书馆',text:'图书馆 阅览室',functions:['阅览室']})
 assert.ok(a.ok)
 if(process.env.BRIEF2SPACE_KB)assert.ok(a.data.semantic.primary.length,a.data.semantic.error)
 const b=await call('build',{basis:'gross',rooms:[{name:'阅览室',zone:'阅览',n:3,unitMin:20,unitMax:30,line:3},{name:'附属用房',zone:'阅览',unitArea:60,n:1,line:4}],requirements:[{line:5,name:'委托方另行确认',kind:'说明',force:'说明'}]})
 assert.ok(b.ok,JSON.stringify(b.error))
 let p=load(root)
 assert.deepEqual([p.rooms[0].a,p.rooms[0].areaSource,p.control.toleranceArea],[75,'trial',400])
 assert.equal(extent(p.rooms).area,135)
 assert.equal(b.data.gross,135)
 const q=await call('evidence',{section:'network',text:'中小学校 图书馆',buildingType:'中小学校',functions:['图书馆']})
 p=load(root)
 assert.ok(q.ok)
 assert.equal(p.kb.topic,'中小学校')
 assert.equal(p.kb.history[0].topic,'图书馆')
 assert.ok(p.kb.layers.primary.length&&p.kb.layers.local.length)
 const c=await call('modify',{ops:[{id:'T1',unitArea:28}]})
 assert.ok(c.ok,JSON.stringify(c.error))
 p=load(root)
 assert.deepEqual([p.rooms[0].a,p.rooms[0].areaSource,p.rooms[0].groupMin,p.rooms[0].groupMax],[84,'confirmed',60,90])
 const board=deliver('modify',{projectId:p.id,version:p.version,requestId:'browser',data:{ops:[{id:'T1',unitArea:27}]}},root)
 assert.ok(board.ok,JSON.stringify(board.error))
 await assert.rejects(()=>call('modify',{ops:[{id:'T1',unitArea:29}]}),/已更新/)
 assert.equal((await call('open')).version,board.version)
 assert.ok((await call('modify',{ops:[{id:'T1',unitArea:29}]})).ok)
 console.log('0.24 controls, spans, trials, archive, current KB, optimistic locking and resync passed')
}finally{fs.rmSync(dir,{recursive:true,force:true})}
