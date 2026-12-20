import {derive} from './derive.mjs'
import {refreshAreas} from './room-area.mjs'
const rnd=x=>Math.round(x*1e4)/1e4
const sum=(a,f)=>rnd(a.reduce((s,x)=>s+f(x),0))
const ok=(v,m)=>{if(!v)throw Error(m)}
const finite=n=>Number.isFinite(n)&&n>0
const safe=s=>typeof s==='string'?s.trim().slice(0,220):''
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
export const suggestedCount=r=>r.proposal&&r.proposal.before.n==null&&r.n===r.proposal.n&&r.areaSource==='trial'
export const indirect=r=>r.scope==='pending'&&r.proposal?.pool==='indirect'
export function briefBudget(p){
 const c=p.control||{},low=c.low??c.minimum,high=c.high??c.maximum
 const target=c.target??(low&&high?(low+high)/2:c.mode==='strictMax'?high*.95:high??low??p.cap)
 return {target:target?rnd(target):null,method:c.target?'原文目标':low&&high?'区间中值试算':c.mode==='strictMax'?'严格上限的 95% 假设':'按已知边界试算',low,high}
}
export function eligible(p){
 if(!p.planning||p.areaPlan?.applied||!briefBudget(p).target)return []
 return p.rooms.filter(r=>!['included','outdoor'].includes(r.scope)&&!r.parent&&!r.held&&!r.lock?.area&&r.areaSource!=='confirmed'&&
  !(p.units||[]).some(u=>u.type===r.id)&&r.a==null&&r.groupArea==null&&r.groupMin==null&&r.groupMax==null&&r.trialGroupArea==null)
}
export function proposalSummary(p,b){
 const ap=p.areaPlan
 if(!ap)return null
 if(!ap.applied)return {applied:false,reason:ap.reason}
 const {target,method,low,high}=briefBudget(p)
 const shared=sum(p.rooms.filter(indirect),r=>r.a||0)
 const remaining=b.estimate==null?null:rnd(target-b.estimate)
 const overhead=b.estimate==null?null:rnd(b.estimate-b.used-b.gross)
 const groups=(p.network?.clusters||p.zoning||[]).map(g=>{
  const rows=p.rooms.filter(r=>g.ids.includes(r.id))
  const subtotal=k=>sum(rows.filter(r=>r.scope===k),r=>r.a||0)
  return {name:g.name,net:subtotal('net'),gross:subtotal('gross'),indirect:sum(rows.filter(indirect),r=>r.a||0),ids:g.ids}
 })
 const buckets=ap.buckets.map(t=>{
  const used=sum(p.rooms.filter(r=>t.ids.includes(r.id)&&r.scope==='net'),r=>r.a||0)
  return {...t,used,delta:rnd(used-t.target)}
 })
 const unknown=p.rooms.filter(r=>!['outdoor','included'].includes(r.scope)&&(!r.a||r.scope==='pending'&&!indirect(r))).map(r=>r.id)
 const within=b.estimate==null?null:(!low||b.estimate>=low)&&(!high||(p.control?.mode==='strictMax'?b.estimate<high:b.estimate<=high))&&(!p.control?.ceiling||b.estimate<=p.control.ceiling)
 const edits=p.rooms.filter(r=>r.proposal&&(r.n!==r.proposal.n||r.a!==r.proposal.group||r.scope!==r.proposal.scope)).map(r=>r.id)
 return {applied:true,target,method,low,high,k:p.k,kSource:ap.k===p.k?ap.kBasis:'已调整系数',net:b.used,grossSeparate:b.gross,estimate:b.estimate,overhead,shared,remaining,within,unknown,groups,buckets,edits,trialRooms:p.rooms.filter(r=>r.proposal&&r.areaSource==='trial').length,
 audit:ap.audit,metrics:p.rooms.filter(r=>r.proposal?.metric).length,vision:ap.evidence?.vision?.successful,status:overhead!=null&&shared>overhead?'公摊细分超出折算余量':unknown.length||within==null?'仍有待核项':!within?'超出原文范围':low&&high&&low!==high?'在任务书区间内':remaining===0?'与试算目标一致':remaining>0?'有未分配余量':'超过试算目标'}
}
// A literal OCR match is only a pointer. Never certify semantics from a number.
export function areaMatch(s,value){
 const text=s.replace(/\s+/g,'').replace(/㎡|m²/gi,'m2')
 if(/每人|每座|共计|合计|总面积|\/[人座床位]/.test(text))return false
 return [...text.matchAll(/(?<![\d.])(\d+(?:\.\d+)?)(?:m2)?(?:[至到~～—–\-一](\d+(?:\.\d+)?))?m2/gi)].some(([,a,b])=>+a<=value&&value<=+(b||a))
}
export function solve(old,evidence,plan){
 const p=structuredClone(old),rows=eligible(p),goal=briefBudget(p)
 ok(rows.length,'无可建议项')
 const src=id=>evidence.pages.find(v=>v.id===id)
 const selected=src(plan.reference)
 const ref=selected&&evidence.pages.find(v=>v.chapter===selected.chapter&&v.k&&v.weights?.length)||selected
 ok(ref&&safe(plan.reason),'请选择适用的资料页并说明理由')
 const fallback=p.k&&p.k!==.8||/使用面积系数|使用系数|得房率/i.test(p.brief||'')
 const k=fallback&&p.k?p.k:ref.k||p.k||.8
 ok(finite(k)&&k<=1,'使用系数无效')
 const kBasis=fallback&&p.k?'保留项目系数':ref.k?'资料集类比 '+ref.chapter+' PDF p.'+ref.page:'课堂试算假设，无可用资料系数'
 const fixed=p.rooms.filter(r=>!rows.includes(r)&&r.a!=null)
 const sep=sum(fixed.filter(r=>r.scope==='gross'),r=>r.a)
 const fixedCost=sum(fixed.filter(r=>r.scope==='net'),r=>r.a/(r.k||r.kMin||k))
 const available=rnd((goal.target-sep-fixedCost)*k)
 ok(available>0,'固定面积已用尽预算')
 ok(Array.isArray(plan.rooms)&&plan.rooms.length===rows.length,'建议必须逐一覆盖 '+rows.map(r=>r.id).join(','))
 ok(!rows.some(r=>r.k&&r.k!==k||r.kMin&&r.kMin!==k||r.scope==='gross'),'缺失项有独立建筑口径或不同系数，需分开策划')
 const bound={...goal,high:Math.min(goal.high??(goal.low&&!p.control.target?Infinity:goal.target),p.control.ceiling??Infinity)}
 if(p.control.mode==='strictMax')bound.high-=.01
 const saved={basis:p.basis,k:p.k}
 const result=derive(rows,evidence,plan,ref,p,available,bound,k,fixedCost,sep)
 p.k=k
 if(!p.rooms.some(r=>r.scope==='gross'||!rows.includes(r)&&r.scope==='pending'))p.basis='net'
 else if(p.basis==='gross')p.basis='unknown'
 refreshAreas(p)
 p.areaPlan={applied:true,before:saved,goal,k,kBasis,reference:ref.id,reason:safe(plan.reason),evidence,...result}
 return p
}
