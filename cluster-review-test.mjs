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

 const clusters=['甲','乙','丙','丁'].map((name,i)=>({name,ids:['T'+(i+1)],role:i===1?'support':'primary',basis:'独立业务'}))
 const tie={from:'甲',to:'丙',type:'一般',reason:'协作'}
 const links=[['T1','T3'],['T1','T4'],['T2','T4']].map(([from,to])=>({from,to,type:'一般',reason:'协作'}))
 const x=await call('network',{clusters,ties:[tie,{...tie,from:'乙',to:'丁',type:'分离'}],links})
 assert.ok(x.network.clusterReview.issues.some(z=>z.group==='乙'&&z.issue.includes('分离')))
 const reason='分散配置于各单元'
 const note='根据空间作用调整'
 await call('review',{note,decisions:[{group:'乙',action:'distribute',reason}]},false)
 await call('review',{note,decisions:[{group:'甲',action:'merge',target:'丁',reason}]},false)
 await call('review',{note,decisions:[{group:'丁',action:'connect',target:'甲',reason}]},false)
 const resp=await call('review',{note,decisions:[{group:'乙',action:'distribute',reason},{group:'丁',action:'connect',target:'甲',reason:'交接'}],removeTies:[{from:'乙',to:'丁'}],ties:[{...tie,from:'丁',to:'甲',type:'密切'}]})
 const read=f=>fs.readFileSync('Brief2Space/'+f,'utf8')
 const m=JSON.parse(read('matrix.json'))
 assert.deepEqual(m.groups.map(g=>g.id),['G0','G2','G3'])
 assert.equal(m.excluded[0].area,20)
 assert.equal(resp.network.clusterReview.savedTies[0].saved,'一般')
 assert.ok(resp.network.clusterReview.issues.some(t=>t.id.startsWith('C-weight')))
 assert.ok(!read('bubble.svg').includes('data-node="G1"'))
 for(const name of ['bubble-all.svg','areas.svg'])assert.ok(read(name).includes('data-room="T2"'))
 const p=JSON.parse(read('project.json'))
 const {clusterReview}=await import('./cluster-review.mjs')
 p.network.clusters=clusters
 p.network.ties=[tie,{...tie,from:'乙',to:'丁'}]
 assert.equal(clusterReview(p).components.length,2)
 assert.ok(clusterReview(p).issues.some(t=>t.issue.includes('子网')))
 console.log('分散配置、孤立处置、断开子网、拒绝未落实决策及主图保存核验通过')
}finally{process.chdir(start);fs.rmSync(dir,{recursive:true,force:true})}

