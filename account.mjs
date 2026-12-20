import {proposalSummary,indirect} from './allocation.mjs'
import {round,positive} from './schema.mjs'
import {budget} from './budget.mjs'
const total=(rows,fn=r=>r.a)=>round(rows.reduce((s,r)=>s+(fn(r)||0),0))
import {areaFields} from './room-area.mjs'
export function account(p){
 const by=scope=>p.rooms.filter(r=>r.scope===scope)
 const net=by('net'),flags=[...p.warnings],pending=[],k=p.k==null?null:positive(p.k,'使用系数')
 if(k>1)throw Error('使用系数不能大于1')
 const basis=p.basis||'unknown'
 if(!['net','gross','unknown'].includes(basis))throw Error('口径应为net、gross或unknown')
 const unanswered=(p.coverage||[]).filter(x=>!x.rooms.length&&x.line!==p.control?.line&&/自定|另计|附设|每层|按需|分层设置|自拟|若干|须设|需设/.test(x.text)).map(x=>x.line)
 if(unanswered.length)flags.push('未关联的分散要求，核对原文行 '+unanswered.join('、'))
 for(const r of p.rooms){
  if(r.n==null)flags.push(r.name+'：间数待定，未生成单间')
  if(!r.a||r.scope==='pending'&&!indirect(r))pending.push(r.name)
  if(r.scope==='included'){
   const parent=(p.planning?p.rooms:net).find(x=>x.name===r.parent)
   if(!parent||!parent.a||total(by('included').filter(x=>x.parent===r.parent))>parent.a)flags.push('内含项缺少有效母项或超额：'+r.name)
  }
  if(r.required&&r.required!==r.n)flags.push(r.name+'数量应为'+r.required)
  const us=p.units.filter(u=>u.type===r.id)
  const values=us.length?us.map(u=>u.a):r.n==null?[]:[r.a/r.n]
  if(r.a&&values.some(a=>a<r.min-1e-6||r.max!=null&&a>r.max+1e-6))flags.push(r.name+'单间面积超出给定范围')
 }
 for(const r of p.rooms){
  if(r.a!=null&&(r.groupMin!=null&&r.a<r.groupMin-.00001||r.groupMax!=null&&r.a>r.groupMax+.00001))flags.push(r.name+' 整组面积超出范围')
 }
 const used=total(net),gross=total(by('gross')),outside=total(by('outdoor')),included=total(by('included'))
 if(new Set(p.groups.map(g=>g.name)).size!==p.groups.length)throw Error('组团预算重复')
 const groups=[...new Set([...net.map(r=>r.zone),...p.groups.map(g=>g.name)])].map(name=>{
  const g=p.groups.find(x=>x.name===name),target=g?positive(g.target,'组团预算'):null
  const rows=net.filter(r=>r.zone===name),used=total(rows),balance=target==null?null:round(target-used)
  if(g&&rows.some(r=>r.name===name&&r.a===target)&&rows.length>1)flags.push(name+' 疑似母项和子项重复计入')
  if(balance<0)flags.push(name+'超组团预算 '+(-balance)+'㎡')
  return {name,used,target,balance}
 })
 const declared=p.netTargets?.[0]?.value||null
 const groupTotal=p.groups.length?total(p.groups,g=>+g.target):null
 if(declared&&groupTotal!=null&&groupTotal!==declared)flags.push('组团目标合计 '+groupTotal+' ㎡，与原文总使用面积 '+declared+' ㎡ 相差 '+round(groupTotal-declared)+' ㎡，确认覆盖范围')
 if(declared&&used!==declared)flags.push('原文使用面积目标 '+declared+' ㎡，清单尚差 '+round(declared-used)+' ㎡')
 if(basis==='gross'&&net.length)flags.push('清单称为建筑面积，仍有条目标记为独立使用面积，须逐项复核')
 const outsideGroups=groupTotal==null?0:total(groups.filter(g=>g.target==null),g=>g.used)
 const scheduleTotal=groupTotal==null?null:round(groupTotal+outsideGroups)
 if(outsideGroups)flags.push('另有 '+outsideGroups+' ㎡ 未设组团目标，按已分配值暂列，仅供比较')
 const ledger=budget({...p,rooms:net.filter(r=>r.a)})
 const reserve=ledger?ledger.reserve:total(groups,g=>Math.max(0,g.balance))
 if(ledger){
  for(const g of ledger.groups)flags.push(...g.warnings)
  if(ledger.pending)pending.push('原文另列待核 '+ledger.pending+'㎡')
  if(ledger.unknown.length)flags.push('原文组团未匹配面积 '+ledger.unmapped+'㎡')
  if(p.groups.length)flags.push('组团余量按原任务书预算树计入，自定指标仅供比较')
 }
 if(reserve)flags.push('另有组团余量 '+reserve+'㎡，需确认是否可释放')
 const c=p.control||{mode:p.tolerance?'range':'target',low:p.tolerance?round(p.cap*(1-p.tolerance)):null,high:p.tolerance?round(p.cap*(1+p.tolerance)):null,cap:p.cap}
 const min=c.low,max=c.high
 const limits=c.mode==='range'?min+' – '+max+(c.ceiling?' / 另有 ≤ '+c.ceiling:''):c.mode==='max'?'≤ '+max:c.mode==='strictMax'?'< '+max:c.mode==='min'?'≥ '+min:p.cap?'目标 '+p.cap:'未给定'
 const grossRows=by('gross')
 const weighted=net.some(r=>r.k!=null||r.kMin!=null)
 const coefficient=r=>r.k??r.kMin??k
 const allocated=net.filter(r=>r.a!=null)
 const converted=allocated.every(r=>coefficient(r))?allocated.reduce((s,r)=>s+r.a/coefficient(r),0):null
 const clash=p.planning&&basis==='gross'&&net.length>0
 const calc=(u,g)=>clash?null:u?weighted?(converted==null||u!==used&&!k?null:round(converted+(u===used?0:(u-used)/k)+g)):k?round(u/k+g):null:g||null
 const estimate=calc(used,gross)
 const trialRows=p.rooms.filter(r=>['net','gross'].includes(r.scope)&&r.a!=null&&r.areaSource==='trial')
 const selected={net:used,gross,trialNet:total(trialRows.filter(x=>x.scope==='net')),trialGross:total(trialRows.filter(x=>x.scope==='gross'))}
 if(weighted&&net.some(r=>r.kMin!=null&&!r.k))flags.push('分项 K 下限按边界试算，未指定项使用项目 K')

 // Current selected area remains independent from the range of the quantified rows.
 const intervalRows=[...net,...(p.planning?grossRows:[])].map(r=>({...areaFields(r),r})).filter(v=>v.groupArea!=null||v.groupMin!=null&&v.groupMax!=null)
 const bounded=v=>v.groupMin!=null&&v.groupMax!=null
 const low=total(intervalRows,v=>bounded(v)?v.groupMin:v.groupArea)
 const high=total(intervalRows,v=>bounded(v)?v.groupMax:v.groupArea)
 const estimateBound=side=>{
  if(!p.planning)return calc(side==='groupMin'?low:high,gross)
  if(clash||intervalRows.some(v=>v.r.scope==='net'&&!coefficient(v.r)))return null
  return round(intervalRows.reduce((s,v)=>s+(bounded(v)?v[side]:v.groupArea)/(v.r.scope==='net'?coefficient(v.r):1),0))
 }
 const roomRange=intervalRows.some(v=>bounded(v)&&v.groupMin!==v.groupMax)?{
  low,high,priced:intervalRows.length,unselected:intervalRows.filter(v=>v.groupArea==null).length,
  estimateLow:estimateBound('groupMin'),estimateHigh:estimateBound('groupMax')
 }:null
 const targetEstimate=declared&&k?round(declared/k):null
 const floorAreas=Array.from({length:p.floors},(_,i)=>total(p.units.filter(u=>u.floor===i+1)))
 const measured=p.measurements||[]
 if(!Array.isArray(measured)||measured.length>p.floors)throw Error('请按楼层顺序录入外轮廓，不能超过层数')
 const floorSources=[]
 const outline=floorAreas.map((a,i)=>{
  const m=measured[i],b=p.bounds?.[i]
  if(m!=null&&!String(m.source||'').trim())throw Error('第'+(i+1)+'层需注明实测出处')
  const v=m!=null?positive(m.area,'实测面积'):b?round(b.w*b.h):null
  if(v!=null&&v<a-1e-6)flags.push('第'+(i+1)+'层轮廓小于已分配使用面积，请核对')
  floorSources.push(m?String(m.source):b?'给定矩形 '+b.w+' × '+b.h+' m':'未录入')
  return v
 })
 const outlineTotal=outline.every(Boolean)?total(outline,x=>x):null
 const compare=a=>a==null?'未验证':c.ceiling&&a>c.ceiling?'超原文上限，浮动待核':min!=null&&a<min?'低于下限':max!=null&&(a>max||c.mode==='strictMax'&&a===max)?'超上限':max==null&&min==null?p.cap?'仅目标值':'无控制值':'在数值范围内'
 if(basis==='unknown')flags.push('清单口径未完全确认，需核对使用面积、建筑面积和另计项')
 if(!k&&used&&converted==null)flags.push('未指定使用系数，无法倒算建筑面积')
 const pendingAmount=total(by('pending').filter(r=>!indirect(r)))
 const heldAmount=total(by('pending').filter(r=>r.held))
 const withReserve=calc(used+reserve,gross)
 const scenarios=[{name:'已分配',value:estimate}]
 if(declared)scenarios.push({name:'按原文使用面积目标单独倒算',value:targetEstimate})
 if(scheduleTotal&&scheduleTotal!==used)scenarios.push({name:'按组团目标加未设目标分项',value:calc(scheduleTotal,gross)})
 if(reserve)scenarios.push({name:'保留全部组团余量',value:withReserve})
 if(pendingAmount&&!heldAmount){
  scenarios.push({name:'再将待核项按独立使用面积另计',value:calc(used+reserve+pendingAmount,gross)})
  scenarios.push({name:'再将待核项按独立建筑面积另计',value:calc(used+reserve,gross+pendingAmount)})
 }
 for(const row of scenarios)row.status=compare(row.value)
 const margin=max!=null&&estimate!=null?round((c.ceiling??max)-estimate):null
 const netLimit=!weighted&&k&&max!=null?round(((c.ceiling??max)-gross)*k):null
 const available=netLimit==null?null:round(netLimit-used-reserve)
 const eligible=net.filter(r=>r.n!=null&&r.min&&r.a&&r.min<=r.a/r.n)
 const adjustable=total(eligible,r=>total(p.units.filter(u=>u.type===r.id&&!u.lock.area&&!u.lock.dimensions),u=>Math.max(0,u.a-r.min)))
 const review=!!(pending.length||flags.length)
 const estimateStatus=compare(estimate)+(review?' · 待核':'')
 const issues=[...flags,...pending.map(s=>s+' 面积或归属待定')]
 const delta=outlineTotal!=null&&estimate!=null?round(outlineTotal-estimate):null
 const status=compare(outlineTotal)==='超上限'?'轮廓超上限':compare(estimate)==='超上限'?'估算超上限':review?'待核实':outlineTotal==null?'未核轮廓':'已对照数值，需复核口径'
 return {allocation:proposalSummary(p,{estimate,used,gross})||undefined,heldAmount,weighted,selected,roomRange,declared,groupTotal,outsideGroups,scheduleTotal,targetEstimate,used,gross,included,outside,pending,pendingAmount,reserve,groups,range:[min,max],control:c,limits,basis,k,estimate,adjustable,available,netLimit,margin,estimateStatus,status,issues,scenarios,
 floorAreas,outline,outlineTotal,outlineStatus:compare(outlineTotal),floorSources,delta,flags,
 notice:heldAmount?'原表未标使用面积或建筑面积，且含交通空间。待核项合计 '+heldAmount+' ㎡，未计入正式预算，不参与系数折算。':weighted?'分类试算 = 各房间使用面积分别除以分项 K，再加单列建面。仅给下限的 K 按下限取值，其他项沿用项目系数。':basis==='gross'?'直接汇总建筑面积，未给面积、内含项和室外不重复计入。':'试算 = 已分配使用面积 ÷ K + 独立建面。未确认口径仅作假设。组团余量和待核项按独立情景列示，未知项不按零结算。外轮廓为录入或给定值，未作规范面积审查。'}
}

