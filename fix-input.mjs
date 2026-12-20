// Work on a copy. The unmodified payload stays in requests/. Only lossless
// representation changes and explicit unknown markers may be repaired here.
export function repair(request,defaultPlan=false){
 const req=structuredClone(request),changes=[]
 const set=(obj,key,value,path,reason)=>{
  const prev=obj[key]
  if(prev===value)return
  changes.push({field:path+'.'+key,submitted:prev??null,saved:value??null,reason})
  if(value===undefined)delete obj[key];else obj[key]=value
 }
 const a=req.data
 if(!a||typeof a!=='object')return {req,changes}
 if(req.action==='modify'&&Array.isArray(a.ops)){
  for(const [i,op]of a.ops.entries())if(op?.from&&op?.to&&!op.link&&op.type&&Object.keys(op).every(k=>['from','to','type','line','reason','ref','proposed','flow'].includes(k))){
   a.ops[i]={link:op};changes.push({field:'data.ops['+i+'].link',reason:'补齐关系操作层级'})
  }
 }
 if(req.action==='modify'&&typeof req.message==='string'&&a.message===undefined){
  a.message=req.message;delete req.message
  changes.push({field:'data.message',saved:a.message,reason:'修改说明移入 data'})
 }
 if(req.action==='modify'&&typeof req.preview==='boolean'&&a.preview===undefined){
  a.preview=req.preview;delete req.preview
  changes.push({field:'data.preview',saved:a.preview,reason:'预览参数移入 data'})
 }
 if(req.action==='modify'&&Array.isArray(a.ops)&&typeof a.remarks==='string'&&!a.ops.some(o=>o?.remarks!=null)){
  a.ops.push({remarks:a.remarks});set(a,'remarks',undefined,'data','说明并入操作列表')
 }
 if(req.action!=='build')return {req,changes}
 if(a.planning===undefined&&defaultPlan&&!a.bounds&&!a.entrances?.length&&!a.rooms?.some?.(r=>r?.w||r?.lock))a.planning=true
 const numeric=(obj,k,path,percent=false)=>{
  const val=obj[k]
  if(typeof val!=='string')return
  const s=val.trim().normalize('NFKC').replace(/\s+(?=m2|平方米|间|%)/gi,'')
  if(percent&&/^\d+(?:\.\d+)?%$/.test(s))set(obj,k,parseFloat(s)/100,path,'百分比转小数')
  else if((k==='n'?/^\d+间?$/ : fields.includes(k)?/^\d+(?:\.\d+)?(?:m2|平方米)?$/i:/^\d+(?:\.\d+)?$/).test(s))set(obj,k,parseFloat(s),path,'数字字段规范化')
 }
 const fields=['a','unitArea','groupArea','min','max','unitMin','unitMax','groupMin','groupMax']
 if(a.control&&typeof a.control==='object'){
  for(const k of ['target','minimum','maximum','toleranceArea','low','high','ceiling','cap'])numeric(a.control,k,'data.control')
  numeric(a.control,'tolerance','data.control',true)
 }
 numeric(a,'tolerance','data',true)
 if(Array.isArray(a.rooms)){
  const byName=new Map()
  for(const [i,r]of a.rooms.entries()){
   if(!r||typeof r!=='object')continue
   const path='data.rooms['+i+']'
   for(const k of fields)numeric(r,k,path)
   if(r.n===undefined||typeof r.n==='string'&&/^(?:未知|待定|自定|若干|未明确|未给|—|null)?$/i.test(r.n.trim())){
    set(r,'n',null,path,'未提供实际间数，保留待定')
   }else numeric(r,'n',path)
   const trial=String(r.note||'').match(/(?:试算取|假设按|暂按|按占位)(\d+)(?:间|层)(?:[×*x]\d+(?:\.\d+)?(?:㎡|m²)?)?=(\d+(?:\.\d+)?)\s*(?:㎡|m²)/)
   if(r.n===null&&trial&&+trial[1]>0&&+trial[2]===(r.groupArea??r.a)&&r.trialN==null&&r.trialGroupArea==null&&!(r.groupArea!=null&&r.a!=null&&r.a!==r.groupArea)){
    set(r,'trialN',+trial[1],path,'备注明确试算数量')
    set(r,'trialGroupArea',+trial[2],path,'试算合计单列')
    for(const k of ['a','groupArea'])if(r[k]!=null)set(r,k,null,path,'试算合计不计入已分配')
   }
   if(r.n===1&&/暂记\s*1\s*项|占位.{0,4}1间|数量.{0,6}空白.{0,15}(占位|暂记)|按1间占位/.test(r.note||'')&&r.a==null&&r.groupArea==null){
    if(r.trialN==null)set(r,'trialN',1,path,'原占位间数')
    set(r,'n',null,path,'备注指明占位数量')
   }
   if(!['unitArea','groupArea','a'].some(k=>k in r)&&fields.some(k=>r[k]!=null))set(r,'groupArea',null,path,'仅给上下限，尚未选值')
   if(!['unitArea','groupArea','a'].some(k=>k in r)&&(r.n===null||r.scope==='pending'||/面积.{0,8}(空白|留空|未知|待定|未给)|未给面积/.test(r.note||'')))
    set(r,'groupArea',null,path,'未提供面积，按待定保留')
   if(r.scope==='included'&&typeof r.parent==='string'&&r.parent.trim()&&!a.rooms.some(x=>x?.name===r.parent||x?.id===r.parent)){
    const matches=a.rooms.filter(x=>typeof x?.name==='string'&&x!==r&&x.name.replace(/\s*[（(]含[^()（）]+[）)]$/,'').trim()===r.parent.trim())
    if(matches.length===1)set(r,'parent',matches[0].name,path,'补齐唯一母项的内含说明')
   }
   if(a.planning&&typeof r.n==='string'){
    const m=r.n.match(/^(\d+)\s*[-~～至–]\s*(\d+)间?$/)
    if(m){set(r,'nMin',+m[1],path,'拆出数量下限');set(r,'nMax',+m[2],path,'拆出数量上限');set(r,'n',null,path,'实际数量待定')}
   }
   if(a.planning){
    numeric(r,'k',path,true);numeric(r,'kMin',path,true)
    if(!['unitArea','groupArea','a'].some(k=>k in r))set(r,'groupArea',null,path,'面积未提供')
   }
   if(!a.planning&&r.k!=null&&r.k===a.k)set(r,'k',undefined,path,'与项目系数重复')
   if(r.k===null)set(r,'k',undefined,path,'空的冗余系数')
   if(!a.planning&&(r.n==null||r.a==null&&r.unitArea==null&&r.groupArea==null||r.scope&&r.scope!=='net')&&r.floor!=null){
    const note='原提交楼层 '+JSON.stringify(r.floor)+'，未作为图块约束'
    set(r,'note',[r.note,note].filter(Boolean).join('。'),path,'保留楼层说明')
    set(r,'floor',undefined,path,'未生成图块，楼层保存在备注')
   }
   if(typeof r.name==='string'){
    const list=byName.get(r.name)||[]
    list.push([i,r]);byName.set(r.name,list)
   }
  }
  if(a.planning)for(const [name,list]of byName){
   const labels=list.map(([,r])=>(r.building||'')+(Number.isInteger(r.floor)?r.floor+'层':''))
   if(list.length>1&&labels.every(Boolean)&&new Set(labels).size===labels.length&&!a.rooms.some(r=>r.parent===name||r.relatedRoom===name)&&!a.links?.length){
    list.forEach(([i,r],j)=>set(r,'name',labels[j]+'·'+name,'data.rooms['+i+']','同名房间按楼栋楼层消歧'))
    byName.delete(name)
   }
  }
  for(const [name,list]of byName)if(list.length>1&&list.every(([,r])=>r.zone?.trim?.())&&new Set(list.map(([,r])=>r.zone)).size===list.length&&!a.rooms.some(r=>r?.parent===name)&&(a.planning||!a.links?.length)&&!a.entrances?.length)
   for(const [i,r]of list)set(r,'name',name+'（'+r.zone+'）','data.rooms['+i+']','同名房间按明确分区消歧')
 }
 return {req,changes}
}
