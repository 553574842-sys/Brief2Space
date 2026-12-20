// All constraints and calculations here are independent of the building type.
const good=x=>Number.isFinite(x)&&x>0
const integer=x=>Number.isInteger(x)&&x>0&&x<=1500
const round=x=>Math.round(x*10000)/10000
const sum=(a,f)=>round(a.reduce((s,v)=>s+f(v),0))
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const requireThat=(ok,msg)=>{if(!ok)throw Error(msg)}
const clean=x=>String(x??'').trim().slice(0,120)
const shared=(a,b)=>[...a].slice(1).some((c,i)=>b.includes(a[i]+c)&&!['用房','区域','空间','公共','综合','多种'].includes(a[i]+c))
function compatible(name,m){
 // Matching a generic head alone is unsafe when both names have distinct qualifiers.
 let end=0
 while(end<Math.min(name.length,m.name.length)&&name.at(-1-end)===m.name.at(-1-end))end++
 const a=name.slice(0,name.length-end),b=m.name.slice(0,m.name.length-end)
 if(end>=2&&a.length>=2&&b.length>=2&&![...a].some(c=>b.includes(c)))return false
 const common=[...new Set(m.name)].filter(c=>name.includes(c)&&!('区用空间综合公共'.includes(c))).length
 if(!name.includes(m.name)&&!m.name.includes(name)&&name.at(-1)!==m.name.at(-1)&&common<3)return false
 return common>=Math.max(2,Math.ceil(Math.min(name.length,m.name.length)*.6))||shared(name,m.name)||name.includes(m.name)||m.name.includes(name)
}
function choose(r,a,indicators){
 const name=r.name.replace(/[（(【].*$/,'').trim()||r.name
 const matches=indicators.filter(m=>compatible(name,m))
 const exact=matches.find(m=>m.name===name)
 const requested=matches.find(m=>m.id===a.metric)
 // A single related string is not enough to infer a specialised subtype.
 const direct=matches.find(m=>name.includes(m.name))
 const near=matches.filter(m=>m.name.length>=3&&m.name.at(-1)===name.at(-1)&&[...m.name].filter(c=>name.includes(c)).length>=m.name.length-1)
 const selected=exact||direct||requested||(near.length===1&&near[0].name.length>=4?near[0]:null)
 return {selected,discarded:a.metric&&selected?.id!==a.metric?clean(a.metric):null}
}
export function verifyIndicator(item){
 const {n,value,metric:m,capacity,group}=item
 if(!integer(n)||!good(value)||round(n*value)!==group)return false
 if(!m)return true
 if(m.unit&&(value<m.unit[0]||m.unit[1]!=null&&value>m.unit[1]))return false
 if(m.total&&(group<m.total[0]||m.total[1]!=null&&group>m.total[1]))return false
 if(m.rate&&(!integer(capacity)||round(capacity*m.rate)>value))return false
 return true
}
export function derive(rows,evidence,plan,ref,p,available,bound,k,fixedCost,sep){
 const audit=[],catalog=evidence.indicators||[]
 const weights=new Map(ref.weights||[])
 const matches=catalog.filter(m=>evidence.pages.find(v=>v.id===m.page)?.chapter===ref.chapter)
 const list=rows.map(r=>{
  const a=plan.rooms.find(q=>q.id===r.id)
  requireThat(a&&clean(a.why)&&good(a.unit)&&integer(a.n),r.id+' 缺少单间、数量或理由')
  const pool=a.pool==='indirect'?'indirect':'net'
  const {selected,discarded}=choose(r,a,matches)
  if(discarded)audit.push(r.id+' 未采用指标 '+discarded+'，请核对房型或同名优先级')
  let metric=pool==='net'?selected:null
  const unit=r.unitArea,known=r.n
  let lo=unit??(r.unitMin||r.min||1),hi=unit??(r.unitMax||r.max||Infinity)
  const provided=lo>1||hi<Infinity
  if(metric?.unit&&(metric.unit[0]>hi||metric.unit[1]!=null&&metric.unit[1]<lo)){
   audit.push(r.id+' 资料与已知面积冲突，优先采用已知值');metric=null
  }
  if(metric?.unit){lo=Math.max(lo,metric.unit[0]);hi=Math.min(hi,metric.unit[1]??Infinity)}
  let capacity=integer(a.people)?a.people:null
  if(metric?.rate){
   if(hi<metric.rate&&provided){audit.push(r.id+' 固定面积优先，人均指标无法满足');metric=null}
   else{
    const cap=Math.floor((hi===Infinity?Math.max(a.unit,lo):hi)/metric.rate+1e-8)
    if(!capacity||capacity>cap){
     capacity=Math.max(1,cap);audit.push(r.id+' 参考人均指标，试算每间最多 '+capacity+' 人')
    }
    lo=Math.max(lo,round(capacity*metric.rate))
   }
  }
  let lower=known??Math.max(1,r.nMin||1)
  let upper=known??Math.min(r.nMax||1500,Math.max(lower,a.n,integer(a.maxN)?a.maxN:a.n))
  requireThat(upper>=lower&&lo<=hi,r.id+' 已知约束冲突')
  if(metric?.total){
   const [low,high]=metric.total
   const nl=Math.max(lower,Math.ceil(low/hi)),nu=Math.min(upper,Math.floor((high??Infinity)/lo))
   if(nl>nu)throw Error(r.id+' 组面积条件与数量或单间不相容，请检查容量及可并行数量')
   lower=nl;upper=nu
  }
  const pref=clamp(a.unit,lo,hi)
  const unitAt=n=>{
   if(!metric?.total)return pref
   const left=Math.max(lo,Math.ceil(metric.total[0]/n*100)/100)
   const right=Math.min(hi,Math.floor((metric.total[1]??Infinity)/n*100)/100)
   return left<=right?clamp(pref,left,right):null
  }
  const category=weights.has(a.category)?a.category:null
  const name=category||p.zoning?.find(g=>g.ids.includes(r.id))?.name||r.zone||'未分组'
  const demand=integer(a.demand)&&capacity?Math.ceil(a.demand/capacity):null
  const base=clamp(demand||a.n,lower,upper)
  return {r,a,pool,name,category,metric,discarded,capacity,lo,hi,base,lower,upper,unitAt,pref,weight:weights.get(category),demand}
 })
 const net=list.filter(t=>t.pool==='net'),extra=list.filter(t=>t.pool==='indirect')
 requireThat(net.length,'无可分配的独立使用面积')
 const buckets=[]
 for(const name of new Set(net.map(t=>t.name))){
  const items=net.filter(t=>t.name===name),weight=items[0].weight
  const wanted=sum(items,t=>t.base*t.pref)
  const target=weight?round(weight*available/100):wanted
  for(const t of items){
   t.share=round(target*t.base*t.pref/wanted)
   t.fromBudget=!!weight&&!t.demand
   // Integer module nearest this category share. A group cap is applied to the group, never per room.
   const quota=t.fromBudget?Math.max(1,Math.round(t.share/t.pref)):t.base
   t.n=clamp(quota,t.lower,t.upper);t.initialN=t.n
   t.value=t.unitAt(t.n)
   requireThat(good(t.value),t.r.id+' 组面积无法整除')
  }
  buckets.push({name,target,referencePercent:weight??null,ids:items.map(t=>t.r.id)})
 }
 const lowerNet=Math.max(0,round(((bound.low||0)-fixedCost-sep)*k))
 const upperNet=round(((bound.high||bound.target)-fixedCost-sep)*k)
 const used=()=>sum(net,t=>t.n*t.value)
 const moves=[]
 for(let i=0;i<1500;i++){
  const total=used()
  if(total>=lowerNet&&total<=upperNet)break
  const dir=total<lowerNet?1:-1
  const options=[]
  for(const t of net){
   const n=t.n+dir
   if(n<t.lower||n>t.upper||t.demand)continue
   const unit=t.unitAt(n)
   if(!good(unit))continue
   const delta=round(n*unit-t.n*t.value),newTotal=round(total+delta)
   if(delta*dir<=0||dir>0&&newTotal>upperNet||dir<0&&newTotal<lowerNet)continue
   const priority=(t.share-t.n*t.value)*dir/t.pref
   options.push({n,unit,t,priority})
  }
  const top=options.sort((x,y)=>y.priority-x.priority)[0]
  if(!top)break
  moves.push({id:top.t.r.id,from:top.t.n,to:top.n})
  top.t.n=top.n;top.t.value=top.unit
 }
 requireThat(used()<=upperNet+.0001,'试算 '+used()+' 超过可分上限 '+upperNet+'，减少可变并发量及无指标假设，不调整资料指标')
 for(const t of extra){t.n=t.base;t.value=t.unitAt(t.n)}
 requireThat(sum(extra,t=>t.n*t.value)<=round((used()/k+fixedCost)*(1-k)),'内含分项超出折算差额')
 requireThat(sum(list,t=>t.n)+sum(p.rooms.filter(r=>!rows.includes(r)),r=>r.n||0)<=1500,'建议数量过多')
 // Validate every accepted number again before returning any proposal.
 for(const t of list){
  const {r,a,n,value,capacity,metric:m}=t,group=round(n*value)
  requireThat(verifyIndicator({...t,group})&&n>=t.lower&&n<=t.upper&&value>=t.lo&&value<=t.hi,r.id+' 试算违反数量或资料指标')
  const count=r.n!=null?'原文或已知间数':t.demand?'假设 '+a.demand+' 人 ÷ '+capacity+' 人/间向上取整':
   t.fromBudget?'类别 '+t.weight+'%，本项 '+t.share+' ㎡ ÷ '+t.pref+' ㎡ 就近取整，限 '+t.lower+'–'+t.upper+' 间':'假设并行 '+t.base+' 个单元'
  const basis=r.unitArea!=null?'已知单间':m?.unit&&m.unit[0]===m.unit[1]?'资料单间定值':m?.unit?.[1]?'资料区间内选值':m?.total?'资料整组约束，单间试算':m?.rate?'人均下限，单间试算':m?'资料下限，单间试算':'单间设计假设'
  const origin=t.discarded&&!m?'房型匹配未通过。单间仅保留为待核假设。':clean(a.why)
  const reason=[count,(t.initialN&&n!==t.initialN?'按总量边界调整数量':''),
   m?.rate?capacity+' 人 × '+m.rate+' ㎡/人，单间至少 '+round(capacity*m.rate)+' ㎡':'',
   n+' × '+value+' = '+group+' ㎡','模型初选说明 · '+origin].filter(Boolean).join('。')
  const before={n:r.n,unitArea:r.unitArea,groupArea:r.a,scope:r.scope,areaSource:r.areaSource}
  const scope=t.pool==='net'?'net':'pending'
  const proposal={before,scope,n,unit:value,group,pool:t.pool,evidence:m?.page||null,quote:m?.text||'',basis,matched:!!m,why:reason,lo:t.lo,hi:Number.isFinite(t.hi)?t.hi:null,pref:a.unit,bucket:t.name,metric:m||null,capacity,
   quantityBasis:count,quantityInput:{proposed:a.n,min:t.lower,max:t.upper,weight:t.weight??null,share:t.share??null,module:t.pref,demand:a.demand||null,initial:t.initialN||t.base},rejectedMetric:t.discarded,sourceAssumption:clean(a.why)}
  Object.assign(r,{n,unitArea:value,groupArea:group,a:group,scope,areaSource:'trial',proposal})
 }
 if(used()<lowerNet)audit.push('低于任务书下限，仍缺 '+round(lowerNet-used())+' ㎡ 使用面积，保留已核指标')
 return {buckets,available,unallocated:round(available-used()),lowerNet,upperNet,moves,audit,algorithm:'bounded-count-v1',verified:list.length}
}

