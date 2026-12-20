import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {apply} from './index.mjs'
import {checkNeeds,reviewNeeds} from './needs.mjs'
import {outstanding} from './requirements.mjs'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'b2s-need-')),start=process.cwd(),tools={}
try{
 process.chdir(dir)
 apply({tools:{register:t=>tools[t.name]=t}})
 let state={},i=0
 async function call(name,data,ok=true){
  const r=JSON.parse(await tools['brief2space_'+name].execute({requestId:'id'+ ++i,...state,data}))
  assert.equal(r.ok,ok,JSON.stringify(r.error))
  if(r.committed)state={version:r.version,projectId:r.projectId}
  return r.data
 }
 const rooms=['甲室','乙室','丙室','丁室']
 fs.writeFileSync('brief.txt',rooms.join('\n'))
 await call('evidence',{section:'network',text:'建筑'})
 await call('build',{basis:'net',rooms:rooms.map((name,i)=>({name,line:i+1,n:1,unitArea:20}))})
 const ties=[{from:'东',to:'南',type:'密切',reason:'人员往来'}]
 const clusters=[{name:'东',ids:['T1']},{name:'南',ids:['T2']},{name:'北',ids:['T3','T4']}]
 const links=[['T1','T2'],['T2','T3'],['T3','T4']].map(([from,to])=>({from,to,type:'一般',reason:'使用联系'}))
 const x=await call('network',{clusters,ties,links})
 assert.equal(x.network.matrix[0][2],'一般')
 assert.equal(x.network.judgment.single.length,2)
 const next=[{name:'甲组',ids:['T1','T2']},{name:'乙组',ids:['T3','T4']}]
 const pair={from:'甲组',to:'乙组',type:'密切',reason:'连续交接',anchors:['T2','T3'],dependency:'持续交接',distanceCost:'运送距离增加会中断连续操作'}
 const review={clusters:next,ties:[pair],note:'根据使用接口合并'}
 await call('review',{...review,clusters:next.slice(0,1)},false)
 await call('review',{...review,clusters:[...next,next[0]]},false)
 const v=await call('review',review)
 assert.equal(v.network.groups.length,2)
 assert.equal(v.network.matrix[0][2],'密切')
 const p=JSON.parse(fs.readFileSync('Brief2Space/project.json'))
 assert.equal(p.rooms.length,4)
 assert.equal(p.network.ties[0].evaluation.result,'设计推断')
 const {assess}=await import('./judgment.mjs')
 p.network.ties[0].anchors=['T1','T3']
 assess(p)
 assert.equal(p.network.ties[0].type,'一般')
 p.brief='乙室靠近丙室'
 const l=p.links.find(a=>a.fromId==='T2'&&a.toId==='T3')
 Object.assign(l,{proof:'brief',citation:1})
 p.network.ties=[{...pair,dependency:undefined,distanceCost:undefined,anchors:undefined}]
 assess(p)
 assert.equal(p.network.ties[0].evaluation.result,'原文要求')
 assert.equal(p.network.ties[0].type,'密切')
 console.log('重分事务、端点检查、依赖判断、原文优先与矩阵持久化通过')
}finally{process.chdir(start);fs.rmSync(dir,{recursive:true,force:true})}

