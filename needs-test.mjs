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
 const one={ids:['T1','T2'],actor:'员工',activity:'交接',why:'设计推断',mode:'direct'}
 await call('needs',{items:[{...one,ids:['T1','T9']}]},false)
 const via={...one,activity:'转运',ids:['T1','T3','T2'],mode:'via'}
 const needs=await call('needs',{items:[one,via]})
 assert.equal(needs.network.needs.uncovered.length,2)
 const link=(from,to)=>({from,to,type:'一般',reason:'交接'})
 const nodes=['T1','T2','T3','T4']
 const draft=await call('network',{clusters:[{name:'联合',ids:nodes}],ties:[],links:[link('T1','T3'),link('T3','T2'),link('T4','T3')]})
 assert(draft.verification.issues.some(x=>x.id==='N1'))
 assert(!draft.verification.issues.some(x=>x.id==='N2'))
 const result=await call('review',{sourceReview:'按原文发现丁室服务',addNeeds:[{...one,ids:['T4','T3']}],links:[link('T1','T2')],note:'补交接'})
 assert(!result.verification.issues.some(x=>/^N|^U-/.test(x.id)))
 const load=name=>JSON.parse(fs.readFileSync('Brief2Space/'+name+'.json'))
 const p=load('project')
 assert.equal(load('needs').rows.length,3)
 assert.equal(load('history/2').needs.length,2)
 p.links=p.links.filter(x=>x.fromId!=='T3'||x.toId!=='T2')
 assert(outstanding(p).some(x=>x.id==='N2'))
 reviewNeeds(p,{remap:[{id:'N2',mode:'none',ids:['T1'],why:'不再转运'}]})
 assert.equal(p.needChanges[0].old.mode,'via')
 assert.equal(checkNeeds(p).rows[1].status,'说明不连')
 assert.equal((await call('validate',{})).stale.length,0)
 console.log('建网前快照、漏项反查、其他路径不可替代、分段服务、改判留痕、导出回读通过')
}finally{process.chdir(start);fs.rmSync(dir,{recursive:true,force:true})}

