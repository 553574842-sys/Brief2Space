import {clusterReview} from './cluster-review.mjs'
import {checkNeeds} from './needs.mjs'
import {businessIssues} from './business.mjs'
import {sameNote,towers} from './location.mjs'
import {scanNotes} from './completeness.mjs'
import {apart} from './direction.mjs'
const clean=s=>String(s??'').replace(/\s+/g,'')
const optional=/可安|可以|可设|可选|酌情|是否|按需|根据.*考虑|宜设|建议/
const physical=/(室|房|厅|间|廊|厢|库|场地|车库|餐厅|门厅|卫生间|区|花园|阳台|书吧|站|机房|储藏|走道)$/
const equipment=/(柜台|窗口|设备|设施|工作梯|出纳台|桌|台|开架|机柜|座位)$/
const rel=/^(?:应|须|需|宜)?(?:与|和)?(.{1,22}?)(靠近|相邻|邻近|紧邻|远离|分开|分离|互不干扰|相连)$/
const split=s=>s.replace(/等$/,'').split(/[、及和]/).filter(Boolean)
const types=/(?:内要内隔出|内分隔出|内分隔|内隔出|内设有|内设|内含|含有|含|内部设置|外设|外置|另设|增设|兼作|兼用|设有|设置|可安|分设|设|分)/
const kindOf=(s,v)=>/兼/.test(v)?'兼用':equipment.test(s)?'设施':physical.test(s)&&!(v==='分'&&s==='储藏')?'空间':'功能'
export function extractRequirements(text,more=[]){
 const result=[],lines=String(text||'').split(/\r?\n/),count=new Map()
 const push=(line,subject,name,kind,position='未指定',force='明确',source='',inherited=null,relation='')=>{
  if(!name||result.some(t=>t.line===line&&t.subject===subject&&t.name===name&&t.kind===kind&&t.position===position))return
  count.set(line,(count.get(line)||0)+1)
  result.push({id:'L'+line+'-'+count.get(line),line,subject,name,kind,position,force,source,inherited,relation})
 }
 const outside=scanNotes(text)
 let head,prev
 for(const [i,raw] of lines.entries()){
  const line=i+1,s=clean(raw)
  if(!s.includes('|')){
   if(s){head=null;prev=null}
   const rows=outside.rows.filter(x=>x.line===line)
   for(const r of rows)push(line,'',r.name,'表外','未指定','明确',s)
   if(!rows.length&&outside.prompts.some(x=>x[0]===line))push(line,'',s.slice(0,45),'复核','未指定',optional.test(s)?'可选':'待核',s)
   const prose=s.match(/^(?:备注[：:]?)?([\u4e00-\u9fa5]{1,15}(?:室|厅|区|楼|库|间))(内设|外设|内含|外置|内分隔|兼作|另设)([^，。；]{1,25})[。；]?$/)
   if(prose&&!/不得|可不|严禁|不应|禁止/.test(s)){
    const [,subject,v,tail]=prose
    for(const name of split(tail))push(line,subject,name,kindOf(name,v),v.startsWith('外')?'外部':v.startsWith('内')?'内部':'未指定','明确',s)
    continue
   }
   if(!rows.length&&s.length<=90&&!outside.prompts.some(x=>x[0]===line)&&/内设|另设|外设|外置|兼作|相邻|远离|内分隔|分开设置|互不干扰/.test(s))push(line,'',s.slice(0,45),'复核','未指定','待核',s)
   continue
  }
  const a=s.replace(/^\||\|$/g,'').split('|')
  const col=a.findIndex(c=>/^(?:房间|用房|配置|空间|功能)?名称$/.test(c))
  if(col>=0){head={name:col,note:a.findIndex(c=>/备注|要求|说明/.test(c))};prev=null;continue}
  if(!head||a.some(x=>/^(?:合计|小计|总计)/.test(x))||!a[head.name]||/^[-:]+$|合计|小计/.test(a[head.name]))continue
  const subject=a[head.name],note=head.note>=0?a[head.note]||'':''
  if(a.some(t=>t!==subject)&&head.name>=0)push(line,'',subject,'表列','未指定',/是否设置/.test(s)?'可选':'明确',s)
  const suite=subject.match(/^(.{1,18})套(.{1,12}(?:室|间|厅))$/)
  if(suite)push(line,subject,suite[2],'空间','内部','明确',subject)
  const begin=result.length
  if(/^(?:同上|同前)/.test(note)){
   if(!prev?.items.length)push(line,subject,'同上指代不明','复核','未指定','待核',note)
   else for(const x of prev.items)push(line,subject,x.name,x.kind,x.position,x.force,note,x.inherited||prev.line,x.relation)
  }
  let verb='',mode='明确'
  for(let part of note.replace(/^(?:同上|同前)/,'').split(/[，,；;。]/).filter(Boolean)){
   if(/^(按规范要求|自主设置|应分大、中型多间)$/.test(part)){push(line,subject,part,'说明','未指定','待核',note);continue}
   if(/不设|不得|无需|不应|禁止|不宜|禁止设置|不相邻|不靠近/.test(part)){push(line,subject,part,'复核','未指定','待核',note);continue}
   if(optional.test(part)){mode='可选';if(/是否/.test(part)){push(line,subject,subject,'条件','未指定','可选',note);continue}}
   const fragments=part.split(/、(?=再?与|再?外设|再?内设|另设|兼作)/)
   for(let phrase of fragments){
    const m=phrase.match(rel)||phrase.match(/^(靠近|紧邻|邻近|远离|相邻)(.{1,20})$/)
    if(m&&m[1]&&m[2]){
     const front=/^(靠近|紧邻|邻近|远离|相邻)/.test(phrase)
     const term=front?phrase.slice(2):m[1],type=front?phrase.slice(0,2):m[2]
     push(line,subject,term,'关系','未指定',mode,note,null,/远离|分离|分开|干扰/.test(type)?'分离':'邻近');continue
    }
    const v=phrase.match(new RegExp('^(?:再|可|可另|应|须|需|宜)?('+types.source+')'))
    if(v){verb=v[1];phrase=phrase.slice(v[0].length);mode=optional.test(v[0])?'可选':'明确'}
    if(!verb||!phrase||phrase.length>55||/^载人/.test(phrase)){push(line,subject,phrase||part,'说明','未指定',mode,note);continue}
    const position=/外设|外置/.test(verb)?'外部':/内|含/.test(verb)?'内部':'未指定'
    for(const name of split(phrase))push(line,subject,name,kindOf(name,verb),position,mode,note)
   }
  }
  prev={line,items:result.slice(begin).filter(x=>!['复核','说明'].includes(x.kind))}
 }
 for(const item of more){
  const {line,subject='',name,kind,position='未指定',force='待核',relation=''}=item
  let row=clean(lines[line-1])
  // A quotation can continue on adjacent lines, but must start on the cited line.
  if(row&&name.trim()&&!row.includes(clean(name))){
   const start=row
   for(let end=line;end<Math.min(lines.length,line+2);end++){
    const joined=clean(lines.slice(line-1,end+1).join(''))
    const at=joined.indexOf(clean(name))
    if(at>=0&&at<start.length){row=joined;break}
   }
  }
  if(!row||!name.trim()||!row.includes(clean(name))||subject&&!row.includes(clean(subject)))throw Error('补充要求须逐字对应原文及行号 L'+line+' '+name)
  // A row repeated as its own child is a description of the existing row.
  if(clean(subject)===clean(name)){
   if(result.some(t=>t.line===line&&t.kind==='表列'&&clean(t.name)===clean(name)))continue
   push(line,'',name,'说明','未指定',force,row)
   continue
  }
  if(kind==='空间'&&(!subject||!/(内设|内含|内隔|内分|外设|外置|设有|另设|增设|套|含|分隔|设置)/.test(row))){
   push(line,subject,name,'复核','未指定','待核',row)
   continue
  }
  const old=result.find(t=>t.line===line&&t.name===name&&t.subject===subject)
  if(old&&old.position!=='未指定'&&position!=='未指定'&&old.position!==position)throw Error('补充要求与原文明示位置冲突 '+old.id)
  if(!old)push(line,subject,name,kind,position,force,row,null,relation)
 }
 return result
}
const unique=a=>a.length===1?a[0]:null
const match=(r,s)=>clean(r.name)===clean(s)
const owner=(rooms,t)=>unique(rooms.filter(x=>x.line===t.line&&match(x,t.subject)))||unique(rooms.filter(x=>match(x,t.subject)))
const target=(rooms,t,mom)=>{
 const valid=r=>r!==mom&&(!r.requirementId||r.requirementId===t.id)&&(r.line===t.line||mom&&(r.parent===mom.name||r.relatedRoom===mom.name||!!mom.id&&r.relatedRoom===mom.id))
 const list=rooms.filter(valid).filter(r=>match(r,t.name)||clean(r.name).includes(clean(t.name))&&(!mom||r.name.includes(mom.name)||r.parent===mom.name||r.line===t.line))
 return unique(list)||unique(list.filter(r=>r.name.includes(mom?.name+'-')))
}
export function attach(input){
 const items=extractRequirements(input.brief,input.requirements||[]),changes=[]
 const change=(r,k,value,id)=>{
  if(r[k]===value)return
  changes.push({field:r.name+'.'+k,submitted:r[k]??null,saved:value,reason:id+' 原文空间要求'})
  r[k]=value
 }
 for(const t of items){
  if(t.kind==='表列'&&/是否设置/.test(t.source)&&!input.rooms.some(r=>r.line===t.line||match(r,t.name))&&input.rooms.length<200){input.rooms.push({name:t.name,line:t.line,scope:'pending',zone:'待定',necessity:'optional',n:null,groupArea:null,note:'原文可选，不计入面积'});changes.push({field:'rooms['+(input.rooms.length-1)+']',submitted:null,saved:t.name,reason:t.id+' 保留可选条件'})}
  if(t.kind==='表列'&&/^(?:其他|其它)(?:房间|用房|空间)$/.test(t.name)&&/自定|自主设置/.test(t.source)&&!input.rooms.some(r=>r.line===t.line||match(r,t.name))&&input.rooms.length<200){
   input.rooms.push({name:t.name,line:t.line,scope:'pending',zone:'待定',n:null,groupArea:null,note:'原表自定项，未指定用途'})
   changes.push({field:'rooms['+(input.rooms.length-1)+']',submitted:null,saved:t.name,reason:t.id+' 保留自定项'})
  }
  if(t.kind==='表列'&&t.force==='可选'){
   const v=unique(input.rooms.filter(r=>r.line===t.line&&!r.parent))
   if(v)change(v,'necessity','optional',t.id)
  }
  const mom=owner(input.rooms,t)
  if(!mom)continue
  if(t.kind==='条件'&&t.force==='可选'){mom.necessity='optional';continue}
  if(t.kind!=='空间'||clean(t.name)===clean(mom.name))continue
  let r=target(input.rooms,t,mom)
  if(!r&&t.force==='明确'&&t.name.length<=18&&input.rooms.length<200){
   const name=mom.name+'-'+t.name
   if(input.rooms.some(v=>v.name===name||v.line===t.line&&v!==mom&&v.name.includes(t.name)))continue
   const inc=t.position==='内部'&&['net','gross','pending',undefined].includes(mom.scope)
   r={name,n:null,groupArea:null,line:t.line,scope:inc?'included':'pending',zone:mom.zone||'附属空间',note:'来源 '+t.id+(t.inherited?' 继承 L'+t.inherited:'')+' · '+t.source,...inc?{parent:mom.name}:{}}
   input.rooms.push(r);changes.push({field:'rooms['+(input.rooms.length-1)+']',submitted:null,saved:name,reason:t.id+' 明确空间'})
  }
  if(!r)continue
  if(r.requirementId&&r.requirementId!==t.id)continue
  if(t.position==='外部'&&r.scope==='included'&&!/计入|面积包含/.test(t.source)){
   if(r.a!=null||r.groupArea!=null||r.unitArea!=null)throw Error(t.id+' 外设空间有面积，需核对计量方式 '+r.name)
   change(r,'scope','pending',t.id);change(r,'parent',undefined,t.id)
  }
  if(t.position==='外部'&&r.scope==='outdoor'&&!/室外|户外/.test(t.source))change(r,'scope','pending',t.id)
  if(t.position!=='未指定')change(r,'placement',t.position==='外部'?'outside':'inside',t.id)
  if(t.position==='未指定'&&r.scope==='included'&&r.a==null&&r.groupArea==null&&r.unitArea==null&&!/面积.*含|计入|包含在/.test(t.source)){
   change(r,'scope','pending',t.id);change(r,'parent',undefined,t.id)
  }
  r.relatedRoom=mom.name;r.necessity=t.force==='可选'?'optional':'required';r.requirementId=t.id
 }
 return {items,changes}
}
const pair=(a,b,l)=>[l.fromId,l.toId].includes(a)&&[l.fromId,l.toId].includes(b)
export function trace(p){
 const byId=x=>p.rooms.find(r=>r.id===x)
 return (p.requirements||[]).map(t=>{
  const mom=byId(t.subjectId)||owner(p.rooms,t)
  let r=byId(t.roomId)||(t.kind==='表外'?unique(p.rooms.filter(x=>sameNote(x,t))):t.kind==='关系'?unique(p.rooms.filter(x=>match(x,t.name))):t.kind==='空间'?target(p.rooms,t,mom):null)
  if(!r&&t.kind==='表外'&&!towers(t.name).length)r=unique(p.rooms.filter(x=>x.line===t.line&&x.name.includes(t.name)))
  if(!r&&t.kind==='表列')r=unique(p.rooms.filter(x=>x.line===t.line&&!x.parent&&!x.requirementId&&clean(x.name).replaceAll('其它','其他').includes(clean(t.name).replaceAll('其它','其他'))))
  if(r&&t.kind==='表外'&&towers(t.name).length&&r.building!==towers(t.name)[0])r=null
  const matches=mom&&r?p.links.filter(l=>pair(mom.id,r.id,l)):[]
  let status='已记录'
  if(t.force==='待核'||t.kind==='复核')status='待核'
  if(t.kind==='空间'||t.kind==='表外'||t.kind==='表列'){
   status=!r?t.force==='可选'?'可选未设':'缺项':t.kind==='空间'&&!mom?'缺母项':'已落实'
   if(r&&t.kind==='空间'){
    const bad=t.position==='外部'&&(r.placement!=='outside'||r.scope==='outdoor'&&!/室外|户外/.test(t.source)||matches.some(l=>/内含|包含/.test(l.type)))||t.position==='内部'&&r.placement!=='inside'
    if(bad||mom&&r.relatedRoom!==mom.name)status='冲突'
    else if(!matches.some(l=>!apart(l)))status='缺联系'
   }
  }else if(t.kind==='关系'){
   status=matches.some(l=>apart(l)===(t.relation==='分离'))?'已落实':t.force==='可选'?'可选未设':'缺联系'
  }else if(t.subject&&!mom)status='缺母项'
  if(t.kind==='条件'&&t.force==='可选'&&mom?.necessity!=='optional')status='待核'
  return {...t,subjectId:mom?.id,roomId:r?.id,status,accounting:r?.scope,placement:r?.placement,edges:matches.map(l=>l.type)}
 })
}
export function connect(p){
 if(!p.requirements)return
 for(const r of p.rooms.filter(x=>x.relatedRoom)){
  const m=p.rooms.find(x=>x.name===r.relatedRoom)
  if(!m||m===r)throw Error('请核对关联空间 '+r.name)
  const x=p.requirements.find(t=>t.id===r.requirementId)
  const type=r.placement==='outside'?'外设':r.placement==='inside'?'内含':'配套'
  for(const l of p.links.filter(l=>pair(m.id,r.id,l))){
   if(type==='外设'&&/内含|包含/.test(l.type)||type==='内含'&&/外设/.test(l.type))throw Error('空间位置与原文冲突 '+(x?.id||r.name)+'。请移除相反的空间关系')
  }
  if(x&&!p.links.some(l=>pair(m.id,r.id,l)&&l.type===type))p.links.push({from:m.name,to:r.name,fromId:m.id,toId:r.id,type,derivedParent:true,requirementId:x.id,ref:'',flow:'',line:x.line,reason:'原文 '+x.id+(x.inherited?' 继承第 '+x.inherited+' 行':'')+' · '+x.source+'。面积口径独立核算'})
 }
}
export function outstanding(p){
 const a=p.network?.audit?.topology
 const items=trace(p).filter(t=>['缺项','缺母项','缺联系','冲突','待核'].includes(t.status)).map(t=>({id:t.id,issue:t.status+' '+t.subject+' / '+t.name,from:t.subjectId,to:t.roomId}))
 if(p.network)items.push(...clusterReview(p).issues)
 if(p.network?.reviewFailure)items.push({id:'review',issue:p.network.reviewFailure})
 for(const [i,issue] of (p.network?.reviews?.at(-1)?.rejected||[]).entries())items.push({id:'review-'+i,issue})
 if(a){
  items.push(...businessIssues(a.business))
  if(p.needs)items.push(...checkNeeds(p).issues)
  for(const [x,y,why]of a.bridges){
   const groups=[x,y].sort().map(s=>p.network.clusters.findIndex(g=>g.name===s)+1)
   items.push({id:'G'+groups.join('-'),issue:x+' — '+y+' '+why})
  }
  for(const s of a.serviceReview||[])items.push({id:'S-'+s.id,issue:s.name+' 未表达服务对象，核对共享/间接联系或说明无法判断',from:s.id,candidates:s.candidates})
  for(const [x,y,v]of a.vertical)items.push({id:'V'+x+'-'+y,issue:v+' 竖向联系',from:x,to:y})
 }
 return items.map(t=>({...t,deferred:p.network?.deferred?.[t.id]}))
}
export function progress(p){
 const issues=outstanding(p),left=issues.filter(t=>!t.deferred)
 const round=p.network?.round||0
 const retry=p.network?.mode!=='groups-first'&&!!p.network&&round>=1&&round<3&&left.length>0
 return {round,issues,retry,remaining:Math.max(0,3-Math.max(1,round)),status:issues.length?'仍有待核':'已覆盖已提取要求',next:retry?'请调用 brief2space_review 局部重试，保留已完成项，补具体房间边；无法确定时用 data.defer:[{id,reason}] 按问题编号逐条说明。禁止凑线。':'按实际未决项报告，核对原文。'}
}



