import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {apply} from './index.mjs'
import {positions} from './layout.mjs'
const start=process.cwd(),dir=fs.mkdtempSync(path.join(os.tmpdir(),'b2s-analysis-')),tools={}
try{
 process.chdir(dir)
 apply({tools:{register:t=>tools[t.name]=t}})
 let state={}
 const call=async(name,data,ok=true)=>{
  const req={data,...(name==='build'?{}:state),requestId:name+Math.random().toString().slice(2)}
  const r=JSON.parse(await tools['brief2space_'+name].execute(req))
  assert.equal(r.ok,ok,JSON.stringify(r.error))
  if(r.committed)state={version:r.version,projectId:r.projectId}
  return r.data
 }
 fs.writeFileSync('brief.txt','办公建筑\n设计部\n会议室\n接待\n机房')
 await call('evidence',{section:'network',text:'办公建筑 会议室'})
 const a=await call('build',{basis:'net',rooms:['设计部','会议室','接待','机房'].map((name,i)=>({name,line:i+2,n:1,unitArea:20}))})
 assert.equal(a.network.all.length,4)
 const link={from:'T1',to:'T2',type:'密切',reason:'周会',ref:'K301'}
 const draft=await call('network',{clusters:[{name:'内部',ids:['T1','4']},{name:'共享区',ids:['T2','T3']}],ties:[{...link,from:'内部',to:'共享区'}],roles:[{role:'办公室',ids:['T1'],reason:'设计工作处'}],links:[link,{from:'T1',to:'T4',type:'分离',reason:'噪声'}]})
 assert.deepEqual(draft.network.idCorrections,['4 → T4'])
 assert.equal(draft.knowledge.matched,1)
 assert.equal(draft.network.checks.isolated.length,2)
 await call('review',{note:'遗漏说明'},false)
 await call('review',{note:'补接待，机房单列',links:[{from:'T2',to:'T3',type:'共享',reason:'访客使用'}],independent:[{id:'T4',reason:'无确定服务对象'}]})
 const valid=await call('validate',{})
 assert.deepEqual(valid.stale,[]);assert.equal(valid.used,80);assert.equal(valid.network.stage,'reviewed')
 assert.equal(valid.network.checks.unexplained.length,0)
 const rooms=Array.from({length:14},(_,i)=>({name:String(i)}))
 for(const type of ['分离','密切']){
 const {points}=positions(rooms,[{from:'0',to:'1',type}])
 const a=points.get('0'),b=points.get('1')
 assert.equal(Math.hypot(a.x-b.x,a.y-b.y)>260,type==='分离')
 }
 console.log('真实工具接口：面积分步、角色、审核拦截、版本同步、排斥和吸引通过')
}finally{process.chdir(start);fs.rmSync(dir,{recursive:true,force:true})}
