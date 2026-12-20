import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {deliver} from './delivery.mjs'
const root=fs.mkdtempSync(path.join(os.tmpdir(),'b2s-plan-'))
const read=k=>JSON.parse(fs.readFileSync(path.join(root,k+'.json'),'utf8'))
const exec=(op,req)=>deliver(op,req,root,x=>x,false,true)
try{
 const data={basis:'net',title:'学习中心',selection:'low',k:.8,brief:'总建筑面积 3500～4000㎡\n目录厅靠近书库\n阅览室\n机房',rooms:[
 {name:'目录厅',n:2,unitMin:15,unitMax:20,line:2},
 {name:'书库',n:null,groupMin:900,groupMax:1200,kMin:.9,line:2},
 {name:'阅览室',n:null,nMin:2,nMax:4,groupArea:140,k:.7,line:3},
 {name:'机房',n:null,groupArea:null,line:4,scope:'pending'}
 ],links:[{from:'目录厅',to:'书库',type:'邻近',line:2},{from:'书库',to:'阅览室',type:'邻近',reason:'阅读取书'}]}
 const b=exec('build',{requestId:'start',data})
 assert.ok(b.ok,JSON.stringify(b.error))
 const p=read('project')
 assert.equal(p.units.length,0);assert.equal(read('budget').estimate,1237.5)
 assert.deepEqual(p.links.map(l=>l.proof),['brief','proposal'])
 assert.equal(p.rooms[0].areaSource,'trial')
 const edit=(requestId,ops)=>exec('modify',{projectId:p.id,requestId,version:1,data:{ops}})
 assert.equal(edit('outside',[{id:'T3',n:7}]).ok,false)
 assert.equal(edit('bad-k',[{id:'T2',k:.82}]).ok,false)
 assert.ok(edit('scale',[{id:'T1',unitArea:18},{id:'T3',n:4},{id:'T2',groupArea:1080}]).ok)
 assert.equal(read('budget').estimate,1445)
 assert.equal(read('project').rooms[2].unitArea,35)
 assert.equal(read('project').rooms[0].areaSource,'confirmed')
 for(const key of ['areas','bubble']){
  const svg=fs.readFileSync(path.join(root,key+'.svg'),'utf8')
  assert.ok(svg.includes('data-version="2"')&&svg.includes('data-value="36"')&&svg.includes('data-room="T4"'))
 }
 assert.ok(exec('validate',{}).ok)
 const sub=path.join(root,'nested','Brief2Space')
 const nested=deliver('build',{requestId:'nest',data:{planning:true,selection:'low',brief:'| 房间名称 | 间数 | 使用面积小计 | 备注 |\n| 大厅 | 1 | 50-80 | 含值班 |',rooms:[{name:'大厅',n:1,line:2,groupArea:null},{name:'大厅-值班',parent:'大厅',n:null,line:2,scope:'included',groupArea:null}]}},sub)
 assert.ok(nested.ok,JSON.stringify(nested.error))
 const detail=JSON.parse(fs.readFileSync(path.join(sub,'project.json'))).rooms
 assert.deepEqual(detail.map(r=>r.groupArea),[50,null])
 const hold=path.join(root,'hold','Brief2Space')
 const answer=deliver('build',{requestId:'hold',data:{planning:true,basis:'net',k:.8,brief:'总建筑面积约2000㎡\n|名称|面积（㎡）|数量|\n|办公室|30|5|\n|交通空间|40||',rooms:[{name:'办公室',n:5,unitArea:30,line:3},{name:'交通空间',n:null,groupArea:40,line:4}]}},hold)
 assert.ok(answer.ok,JSON.stringify(answer.error))
 assert.equal(answer.data.heldAmount,190)
 assert.equal(answer.data.estimate,null)
 const typed=deliver('build',{requestId:'basis',data:{planning:true,basis:'gross',k:.8,brief:'总建筑面积约2000㎡\n|名称|使用面积小计|间数|\n|办公室|140|5|',rooms:[{name:'办公室',n:5,groupArea:140,line:3,scope:'net',kMin:.7}]}},path.join(root,'basis','Brief2Space'))
 assert.ok(typed.ok)
 assert.equal(typed.data.estimate,200)
 console.log('面积模式、分项 K、区间、原文关系、气泡更新通过')
}finally{fs.rmSync(root,{recursive:true,force:true})}

