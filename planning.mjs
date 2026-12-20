import {assignLocations} from './location.mjs'
import {connect,trace} from './requirements.mjs'
import {diagnose} from './audit.mjs'
import {reference} from './match.mjs'
import {apart} from './direction.mjs'
const round=x=>Math.round(x*1e6)/1e6
const numeric=x=>/^\d+(\.\d+)?$/.test(x||'')?Number(x):null
const cells=s=>s.includes('|')?s.trim().replace(/^\||\|$/g,'').split('|').map(t=>t.replace(/\s/g,'')):[]
const interval=s=>/^(\d+(?:\.\d+)?)\s*[-–~至～]\s*(\d+(?:\.\d+)?)$/.exec(s||'')
const same=(a,b)=>Math.abs(a-b)<.00001
const netOrGross=s=>s==='net'||s==='gross'
export function shapePlanning(data){
 const lines=String(data.brief||'').split(/\r?\n/),changes=[]
 const put=(r,k,v,field,reason)=>{
  if(r[k]===v)return
  changes.push({field:field+'.'+k,submitted:r[k]??null,saved:v??null,reason})
  if(v===undefined)delete r[k];else r[k]=v
 }
 if(lines.length>1&&!lines.some(s=>/(?:总建筑面积|建筑总面积|总建面|建筑面积)\s*(?:[：:为约]|控制在|不超过|约为|不小于|\s)*\d/.test(s.replace(/\s/g,'')))&&!/(总建筑面积|建筑总面积|总建面)[^\d。；，]{0,18}\d/.test(lines.join(' '))){
  for(const k of ['control','cap','tolerance'])if(data[k]!=null)put(data,k,undefined,'data','未找到建筑总量依据，表内浮动单独保留')
 }
 const ids=new Map()
 let header=[]
 const headers=lines.map(s=>{
  const a=cells(s)
  if(a.length&&a.some(t=>/面积/.test(t))&&a.some(t=>/名称|名目/.test(t)))header=a
  return a.length?header:[]
 })
 // A bare "area" column with shared circulation does not establish net usable area.
 const explicit=new Set(headers.flatMap(h=>h.map(col=>/使用面积|净面积/.test(col)?'net':/建筑面积/.test(col)?'gross':'').filter(Boolean)))
 if(explicit.size===1){
  const basis=[...explicit][0]
  put(data,'basis',basis,'data','清单口径按唯一明确表头，建筑总量要求独立保存')
 }
 const uncertain=headers.map((h,i)=>h.some(t=>/^面积/.test(t))&&!h.some(t=>/建筑面积|使用面积|净面积/.test(t))&&cells(lines[i]).length===h.length)
 const unclear=!lines.some(s=>/使用面积|净面积/.test(s))&&lines.some((s,i)=>uncertain[i]&&/交通空间|公共走道|楼梯间|公摊/.test(s))
 if(unclear){
  data.unverifiedBasis=true
  put(data,'basis','unknown','data','面积列含公共交通，未明示计量口径')
  if(data.k!=null)put(data,'k',null,'data','未证实为使用面积，暂停系数折算')
 }
 for(const [i,r]of data.rooms.entries()){
  const field='rooms['+i+']',set=(k,v,n)=>put(r,k,v,field,n)
  ids.set(r.id||'T'+(i+1),r.name);ids.set(r.name,r.name)
  const s=lines[r.line-1]||'',cols=cells(s),head=headers[r.line-1]||[]
  const get=re=>cols[head.findIndex(h=>re.test(h))]
  const name=get(/名称/)
  // Only the row owner may inherit table values. Same-line subrooms are independent.
  const matched=!!name&&r.scope!=='included'&&!r.parent&&head.length===cols.length&&
   (r.name.replace(/\s/g,'')===name||r.name.replace(/\s/g,'').endsWith(name)&&!data.rooms.some(x=>x!==r&&x.line===r.line&&x.name.replace(/\s/g,'')===name))
  const sourceBasis=matched?(head.some(x=>/建筑面积/.test(x))?'gross':head.some(x=>/使用面积/.test(x))?'net':null):null
  if(r.parent&&['pending','outdoor'].includes(r.scope)){
   set('note',[r.note,'关联空间：'+r.parent].filter(Boolean).join('。'),'非内含项只保留关联说明')
   set('parent',undefined,'不作为内含面积')
  }
  if(unclear&&uncertain[r.line-1]&&(!r.scope||netOrGross(r.scope)||r.scope==='pending')){
   r.held=true
   set('scope','pending','表列合计，原文未明确净使用或建筑面积')
  }
  if(!r.scope||netOrGross(r.scope)){
   const basis=sourceBasis||(data.basis==='gross'?'gross':r.scope||'net')
   if(r.scope!==basis)set('scope',basis,sourceBasis?'原表表头口径':'沿用项目口径')
  }
  if(matched){
   const count=get(/间数|数量|间[（(]套[）)]数|^间$|^套数/),bounds=interval(count)
   const unspecified=count!==undefined&&/^(?:[-—–/]+|若干(?:间|套)?|待定|自定|自主设置|另定|按需(?:设置)?|未定|不限|按规范要求|根据.*是否设置.*)?$/.test(count)
   const sourceQuantity=/(?:男[、和]?女各(?:一|1)间)/.test(cols.join(''))?2:null
   if(unspecified&&sourceQuantity===null){
    const why='L'+r.line+' 原文数量未明确，名称不能作为计数依据'
    if(r.n!=null){
     const guess=r.n
     set('n',null,why)
     if(!r.note?.includes(why))set('note',[r.note,why+'，提交的 '+guess+' 未采纳'].filter(Boolean).join('。'),why)
    }
    for(const k of ['nMin','nMax'])if(r[k]!=null)set(k,null,why)
    // Never capitalize a guessed count into a subtotal. Preserve an explicit total or a bare whole item.
    const per=get(/每间|单间|每套/),total=get(/总使用面积|使用面积小计|合计面积|整组|总面积/)
    if(per!==undefined&&!numeric(total)&&!interval(total)&&!r.held){
     for(const k of ['a','groupArea','groupMin','groupMax'])if(r[k]!=null)set(k,null,'单间表无明确小计且间数未知')
    }
   }else if(unspecified&&sourceQuantity!==null)set('n',sourceQuantity,'按原文明确的分别计数')

   if(count===''&&r.held&&numeric(get(/^面积/))){
    set('n',null,'原表数量列为空，整项面积不能反推间数')
    if(r.unitArea!=null)set('unitArea',null,'未标每间的整项面积')
    const area=+get(/^面积/)
    set('groupArea',area,'保留原表整项面积，口径待核')
    if(r.a!=null)set('a',area,'保留原表整项面积')
   }
   if(bounds){
    set('nMin',+bounds[1],'数量列下限');set('nMax',+bounds[2],'数量列上限')
    if(r.n!=null&&+bounds[1]!==+bounds[2]){
     if(r.trialN==null)set('trialN',r.n,'表内仅给数量范围')
     set('n',null,'原文数量未定')
    }
   }
   const unit=get(/每间|单间/),sum=get(/总使用面积|使用面积小计|合计面积/)
   if(numeric(unit)&&r.unitArea==null)set('unitArea',+unit,'表格单间列')
   if(numeric(sum)){
    const expected=numeric(unit)&&r.n?round(+unit*r.n):+sum
    if(expected!==+sum){
     const conflict='原表合计 '+sum+'㎡，按单间乘数量为 '+expected+'㎡，待核'
     if(!r.note?.includes(conflict))set('note',[r.note,conflict].filter(Boolean).join('。'),'原文算术不一致')
    }
    if(r.a!=null)set('a',expected,'按表格核算')
    set('groupArea',expected,'按表格核算')
   }
   for(const [v,prefix]of [[unit,'unit'],[sum,'group']]){
    const pair=interval(v);if(!pair)continue
    for(const [j,key]of [[1,'Min'],[2,'Max']])set(prefix+key,+pair[j],'按表头保存原始区间')
   }
  }
  const keyed=r.unitMin!=null&&r.unitMax!=null?'unit':r.groupMin!=null&&r.groupMax!=null?'group':null
  if(keyed&&r.a==null&&r.unitArea==null&&r.groupArea==null&&['low','mid'].includes(data.selection)){
   const v=r[keyed+'Min'],h=r[keyed+'Max']
   set(keyed+'Area',data.selection==='low'?v:round((v+h)/2),'区间试算')
   r.areaSource='trial'
  }
  if(keyed&&r[keyed+'Min']!==r[keyed+'Max']&&!r.areaSource&&(r.unitArea!=null||r.groupArea!=null||r.a!=null))r.areaSource='trial'
  if(r.trialN!=null&&r.n==null&&r.groupArea==null&&r.a==null)r.areaSource='trial'
  if(r.groupArea===null&&(r.unitArea!=null||r.a!=null))delete r.groupArea
  if(r.a===null&&(r.groupArea!=null||r.unitArea!=null))delete r.a
  r.original={line:r.line??null,n:r.n,unitArea:r.areaSource==='trial'?null:r.unitArea??null,groupArea:r.areaSource==='trial'?null:r.groupArea??r.a??null}
 }
 for(const l of data.links||[])for(const k of ['from','to'])l[k]=ids.get(l[k])||l[k]
 return changes
}
export function planEdit(p,op){
 if(!op.id)return false
 const r=p.rooms.find(v=>v.id===op.id||v.name===op.id)
 if(!r)throw Error('请指定清单类型 ID：'+op.id)
 const own=k=>Object.hasOwn(op,k)
 for(const k of Object.keys(op))if(!['id','placement','necessity','relatedRoom','rename','count','area','total','unitArea','groupArea','scope','parent','k','kMin','nMin','nMax','areaSource','note','allowOthers','floor','building'].includes(k))throw Error('面积策划不支持 '+k+'，请只编辑面积表')
 const spec=p.requirements?.find(t=>t.id===r.requirementId)
 if(spec?.position==='外部'&&op.scope==='outdoor'&&!/室外|户外/.test(spec.source))throw Error(spec.id+' 外设仅指在关联房间外，不等同室外。计量未知请保留 pending，不要改成 outdoor。')
 if(spec&&['外部','未指定'].includes(spec.position)&&r.scope==='pending'&&op.scope==='included'&&op.areaSource!=='confirmed'&&!/计入|面积包含/.test(spec.source))throw Error(spec.id+' 未给出面积包含依据，保持 pending。仅当已确认面积归属才可随修改提交 areaSource=confirmed。')
 if(own('rename')){
  const name=op.rename.trim()
  if(!name||p.rooms.some(x=>x!==r&&x.name===name))throw Error('房名不能为空或重复')
  for(const x of p.rooms){if(x.parent===r.name)x.parent=name;if(x.relatedRoom===r.name)x.relatedRoom=name}
  for(const l of p.links){if(l.from===r.name)l.from=name;if(l.to===r.name)l.to=name}
  r.name=name
 }
 for(const k of ['placement','necessity','relatedRoom','scope','parent','k','kMin','nMin','nMax','note','floor','building'])if(own(k))r[k]=op[k]
 if(r.scope!=='included')r.parent=''
 if(p.basis==='gross'&&r.scope==='net')throw Error('当前按建筑面积汇总，请先将清单口径改为混合再单列使用面积')
 if(own('count')){
  if(op.count!=null&&(!Number.isInteger(op.count)||op.count<1))throw Error('实际间数须为正整数')
  if(op.count==null&&r.n!=null)throw Error('已确认间数不能直接清空，请核对原始清单')
  if(r.n==null&&r.unitArea!=null&&r.a!=null&&op.count!=null&&!same(r.unitArea*op.count,r.a)&&!own('groupArea')&&!own('unitArea')&&!own('total'))throw Error('实际间数与已知单间、合计冲突，请指定新面积')
  if(r.n!==op.count&&r.unitArea!=null&&op.count!=null&&r.a==null)r.a=round(r.unitArea*op.count)
  else if(r.n!=null&&r.n!==op.count&&r.unitArea!=null&&r.rangeBasis!=='group')r.a=round(r.unitArea*op.count)
  r.n=op.count
 }
 if(own('unitArea')&&own('area')||own('groupArea')&&own('total'))throw Error('请勿混用面积别名')
 const hasU=own('unitArea')||own('area'),hasG=own('groupArea')||own('total')
 const u=own('unitArea')?op.unitArea:op.area,g=own('groupArea')?op.groupArea:op.total
 for(const v of [u,g])if(v!=null&&(!Number.isFinite(v)||v<=0))throw Error('面积须为正数')
 if(r.n!=null){
  if(g!=null&&u!=null&&!same(g/r.n,u))throw Error('单间乘数量与合计不符')
  if(hasU||hasG)r.a=g??(u==null?null:round(u*r.n))
 }else{
  if(hasU)r.unitArea=u
  if(hasG)r.a=g
 }
 if(hasU||hasG||own('areaSource'))r.areaSource=op.areaSource||((r.a==null&&r.unitArea==null)?'unknown':'confirmed')
 return true
}
export function planCheck(p){
 assignLocations(p)
 for(const r of p.rooms){
  if(r.scope==='included'&&!p.rooms.some(x=>x!==r&&x.name===r.parent&&(netOrGross(x.scope)||x.scope==='pending')))throw Error('内含项须指定清单母项：'+r.name)
  if(!['net','gross','pending','included','outdoor'].includes(r.scope))throw Error('未知面积口径')
  for(const k of ['nMin','nMax'])if(r[k]!=null&&(!Number.isInteger(r[k])||r[k]<1))throw Error(r.name+' 数量边界须为正整数')
  if((r.nMin??0)>(r.nMax??Infinity)||r.n!=null&&(r.n<(r.nMin??1)||r.n>(r.nMax??Infinity)))throw Error(r.name+' 数量超出给定范围')
  for(const k of ['kMin','k'])if(r[k]!=null&&!(r[k]>0&&r[k]<=1))throw Error(r.name+' 使用系数范围 (0,1]')
  if(r.k!=null&&r.kMin!=null&&r.k<r.kMin)throw Error(r.name+' 的 K 低于下限')
 }
 p.links=p.links.filter(l=>!l.derivedParent)
 connect(p)
 for(const r of p.rooms.filter(r=>r.scope==='included'&&!r.placement&&!r.relatedRoom)){
  const parent=p.rooms.find(x=>x.name===r.parent)
  if(parent&&!p.links.some(l=>[l.from,l.to].includes(r.name)&&[l.from,l.to].includes(parent.name)&&/内含|包含/.test(l.type))){
   p.links.push({from:parent.name,to:r.name,fromId:parent.id,toId:r.id,type:'内含',line:r.line??parent.line,reason:'来自面积清单的内含归属，不重复计量',derivedParent:true,ref:'',flow:''})
  }
 }
 const lines=p.brief.split(/\r?\n/)
 for(const l of p.links){
  delete l.figure;delete l.citation
  const a=p.rooms.find(x=>x.name===l.from),b=p.rooms.find(x=>x.name===l.to)
  if(!a||!b||a===b){l.proof='unmatched';continue}
  const i=l.line??Number(String(l.ref||'').match(/^(?:L|第)?(\d+)行?$/)?.[1])
  const text=lines[i-1]||''
  const parent=a.parent===b.name?b:b.parent===a.name?a:null
  const child=parent===a?b:a
  const suffix=parent?child.name.replace(parent.name,'').replace(/^[（(\-·]+|[）)]$/g,''):''
  const nested=parent&&!apart(l)&&/内含|包含/.test(l.type)&&suffix&&text.includes(parent.name)&&text.includes(suffix)&&/含|内设|内分|内隔|内有/.test(text)
  const anchor=p.requirements?.find(t=>t.id===l.requirementId)
  const explicit=!apart(l)&&text.split(/[，,；;。！？]/).find(part=>part.includes(a.name)&&part.includes(b.name)&&/(密切联系|紧密联系|直接联系|直接相通)/.test(part)&&!/(无需|不必|不应|不宜|避免|不得|无须|不需|不要|不能|禁止)/.test(part))
  if(explicit&&/密切联系|紧密联系/.test(explicit))l.type='密切'
  const direct=explicit||!!(l.derivedParent&&anchor&&anchor.force==='明确'&&anchor.line===i&&text.replace(/\s/g,'').includes(anchor.source))||nested||text.includes(a.name)&&text.includes(b.name)&&
   (apart(l)?/隔离|分离|不相邻|分开|远离/:/靠近|紧邻|相邻|相连|连通|内设|含|内分|内隔/).test(text)
  delete l.mappingReason
  const f=reference(l,p.kb,p.network)
  if(f)l.figure=f.id
  l.proof=direct?'brief':f?'reference':'proposal'
  l.citation=direct?i:null
 }
 if(p.requirements){
  const wrong=trace(p).find(t=>t.status==='冲突')
  if(wrong)throw Error(wrong.id+' 与原文空间位置冲突，请核对 '+wrong.name)
 }
 if(p.network)p.network.audit=diagnose(p)
}

