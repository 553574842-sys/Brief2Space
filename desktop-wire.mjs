import {design} from './design-tools.mjs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import fs from 'node:fs'
import {load,commit} from './project.mjs'
import {mergeEvidence} from './hybrid.mjs'

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const writes=new Set(['groups','build','modify','network','needs','review','resume'])
// A model's first-pass values are not evidence. Only apply this at the PDF import
// boundary, never to an existing project or to a student's explicit edits.
export function guardDraft(data,brief){
 if(!brief||!data.rooms?.length)return
 const source=brief.normalize('NFKC').split(/\r?\n/)
 const amount=['unitArea','groupArea','a','unitMin','unitMax','min','max','groupMin','groupMax','trialGroupArea']
 const counts=['n','nMin','nMax','trialN']
 for(const r of data.rooms){
  if(r.areaSource==='confirmed')continue
  const s=source[r.line-1]||''
  const labelled=r.necessity==='suggested'||r.areaSource==='trial'
  if(!labelled)continue
  const linked=s&&r.line!==data.control?.line
  const values=linked?(s.match(/\d+(?:\.\d+)?/g)||[]).map(Number):[]
  const backed=keys=>keys.some(k=>r[k]>0&&values.includes(+r[k]))
  if(!backed(amount)){
   for(const k of amount)delete r[k]
   r.areaSource='unknown'
   if(r.scope==='gross'&&!/建筑面积/.test(s))r.scope='pending'
  }
  if(!backed(counts)&&!(linked&&/[一二两三四五六七八九十]+[间个套处]/.test(s))){
   for(const k of counts)delete r[k]
   r.n=null
  }
  if(r.n==null&&!r.unitArea&&!r.groupArea&&!r.a){delete r.trialGroupArea;delete r.trialN}
 }
}
export function parameters(t){
 const params=structuredClone(t.parameters)
 if(!params.properties?.data)return params
 params.properties={data:params.properties.data}
 params.required=(params.required||[]).filter(k=>k==='data')
 if(t.name==='brief2space_build')delete params.properties.data.properties.selection
 return params
}
export function desktopWire(){
 const observations=new Map()
 return async function run(root,tool,args,exec){
  const op=tool.name.slice('brief2space_'.length)
  const input=structuredClone(args.data??{})
  const persist=writes.has(op)||op==='history'&&input.restore!=null
  const evidence=op==='evidence'&&input.section==='network'
  const p=fs.existsSync(join(root,'project.json'))?load(root):null
  const last=observations.get(root)
  if(p&&(persist||evidence)&&(!last||last.id!==p.id||last.version!==p.version||args.version!=null&&args.version!==p.version||args.projectId!=null&&args.projectId!==p.id))
   throw Error('项目已更新或尚未读取，请先调用 brief2space_open 核对后再提交。')
  if(op==='build'){
   const file=join(root,'..','brief.txt')
   if(!p&&fs.existsSync(file))guardDraft(input,fs.readFileSync(file,'utf8'))
   input.selection='mid'
   input.planning=true
   for(const item of input.requirements||[]){
    const force=({必需:'明确',必设:'明确',必须:'明确',required:'明确',optional:'可选',建议:'待核',待定:'待核',说明:'待核'})[item.force]
    if(typeof force==='string')item.force=force
   }
   for(const r of input.rooms||[]){
    // Never overwrite an explicit, confirmed design value.
    if(r.areaSource==='confirmed')continue
    if(r.unitMin!=null&&r.unitMax!=null&&r.unitMin!==r.unitMax&&r.areaSource==='trial'){
     delete r.unitArea;delete r.groupArea;delete r.a
    }
   }
  }
  const req={data:input}
  if(p&&persist)Object.assign(req,{projectId:p.id,version:p.version})
  if(persist)req.requestId='desk-'+hash([op,req]).slice(0,40)
  const result=['groups','network','review'].includes(op)?await design(root,op,input,exec.signal):JSON.parse(await tool.execute(req,exec))
  if(evidence&&result.ok&&p){
   exec.signal?.throwIfAborted()
   const updated=mergeEvidence(p.kb,result.data)
   if(hash(updated)!==hash(p.kb)){
    p.kb=updated
    commit(root,p,p.version,'更新资料集检索',{query:updated.query,topic:updated.topic})
   }
   result.projectId=p.id;result.version=p.version
   result.data.archived=updated.archived
  }
  if(result.ok&&result.projectId&&result.version&&(persist||op==='open'||evidence))
   observations.set(root,{id:result.projectId,version:result.version})
  if(!result.ok&&result.error){
   const clean=s=>s?.replace(/换(?:新)?\\s*requestId/g,'修正参数').replace(/保留其他房间，内容变化须换新编号/g,'保留其他房间，编号由桌面自动生成')
   for(const k of ['message','hint'])result.error[k]=clean(result.error[k])
  }
  return result
 }
}
