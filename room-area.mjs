// Areas are in m². Only the group amount is added to the project budget.
const rounded=x=>Math.round(x*1e6)/1e6
const same=(x,y)=>Math.abs(x-y)<1.1e-6
const mul=(x,n)=>x==null||n==null?null:rounded(x*n)
const div=(x,n)=>x==null||n==null?null:rounded(x/n)
const own=(o,k)=>Object.hasOwn(o,k)
function invalid(row,msg,key){
 throw Object.assign(Error((row.name||row.id||'房间')+'：'+msg),{code:'AREA_CONFLICT',field:key})
}
function evidence(row,source){
 // Require an unambiguous per-unit expression on the cited line. Never infer from size alone.
 const s=String(source||'').normalize('NFKC').replace(/\s+/g,'').replace(/[～~—–至]/g,'-')
 const hits=[...s.matchAll(/\(?(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)\)?(?:m2|㎡|平方米)?[xX*×](\d+)(?!\d)/g)]
 if(hits.length!==1||+hits[0][3]!==row.n)return null
 const [,a,b]=hits[0]
 return +a>0&&+b>=+a?[+a,+b]:null
}
export function normalizeRow(raw,source='',adjusted=[],idx=0){
 const r={...raw},n=r.n
 if(r.trialN!=null){
  if(!Number.isInteger(r.trialN)||r.trialN<1||n!=null)invalid(r,'试算数量需为正整数，实际间数留空','trialN')
  if(r.unitArea!=null){
   const t=mul(r.unitArea,r.trialN)
   if(r.trialGroupArea!=null&&!same(t,r.trialGroupArea))invalid(r,'试算合计与单间面积乘试算数量不一致','trialGroupArea')
   r.trialGroupArea=t
  }
 }
 if(r.trialGroupArea!=null&&(!(r.trialGroupArea>0)||!r.trialN))invalid(r,'请核实试算间数及面积','trialGroupArea')
 if(n===null){
  if(r.groupArea!=null&&r.a!=null&&r.a!==r.groupArea)invalid(r,'整组面积与旧合计矛盾','groupArea')
  r.a=r.groupArea??r.a??null
  r.min=r.unitMin??r.min??null;r.max=r.unitMax??r.max??null
  for(const k of ['unitArea','a','min','max','groupMin','groupMax'])if(r[k]!=null&&(!(r[k]>0)||!Number.isFinite(r[k])))invalid(r,'面积须为正数',k)
  if(r.groupMin!=null&&r.groupMax!=null&&r.groupMax<r.groupMin)invalid(r,'整组范围倒置','groupMin')
  r.rangeBasis=r.groupMin!=null||r.groupMax!=null?'group':'unit'
  return r
 }
 if(!Number.isInteger(n)||n<1)return r
 const fail=(m,k)=>invalid(r,m,'data.rooms['+idx+'].'+k)
 if(r.groupArea!=null&&r.a!=null&&r.a!==r.groupArea)fail('groupArea 与旧合计 a 不一致','groupArea')
 if(own(r,'groupArea'))r.a=r.groupArea??r.a??null
 if(r.unitArea!=null){
  const total=mul(r.unitArea,n)
  if(r.a!=null&&!same(r.a,total)&&!same(div(r.a,n),r.unitArea))fail('单间面积 × 间数应等于整组面积，计算值 '+total+'㎡','unitArea')
  if(r.a==null)r.a=total
  if(own(r,'groupArea'))r.groupArea=r.a
 }
 if(!own(r,'a')&&own(r,'unitArea'))r.a=null
 const proof=evidence(r,source)
 let fromGroup=r.rangeBasis==='group'||(r.rangeBasis!=='unit'&&r.unitMin==null&&r.unitMax==null&&r.min==null&&r.max==null&&(r.groupMin!=null||r.groupMax!=null))
 for(const [legacy,unit,group,j]of [['min','unitMin','groupMin',0],['max','unitMax','groupMax',1]]){
  let v=r[unit]??r[legacy]??null
  if(r[unit]!=null&&r[legacy]!=null&&!same(r[unit],r[legacy]))fail('新旧单间范围相互矛盾',unit)
  if(proof&&v!=null&&!same(v,proof[j])){
   if(n>1&&same(v,proof[j]*n)){
    adjusted.push({field:'rooms['+idx+'].'+unit,submitted:v,saved:proof[j],line:r.line,reason:'原文明确给出单间范围×间数，提交值为整组范围'})
    v=proof[j]
   }else fail('单间范围与原文的乘法表达式不一致，请按原文核对',unit)
  }
  if(r[group]!=null&&v!=null&&!same(v,div(r[group],n))&&!same(mul(v,n),r[group]))fail('整组范围与单间范围 × 间数不一致',group)
  v=v??div(r[group],n)??proof?.[j]??null
  if(proof&&v!=null&&!same(v,proof[j]))fail('面积范围与原文不符',group)
  if(v!=null&&(!(v>0)||!Number.isFinite(v)))fail('面积上下限须为正数',unit)
  r[legacy]=v;r[unit]=v;r[group]=r[group]??mul(v,n)
 }
 if(r.min!=null&&r.max!=null&&r.min>r.max)fail('单间面积上下限倒置','unitMin')
 if(!proof&&n>1&&r.a!=null&&r.min!=null&&r.a/n<r.min-1e-6&&r.a>=r.min&&(r.max==null||r.a<=r.max)&&r.unitMin!=null&&raw.groupMin==null)
  fail('合计落在单间范围内，但单间面积低于下限。若给的是整组范围，请用 groupMin 和 groupMax','unitMin')
 r.rangeBasis=fromGroup?'group':'unit'
 return r
}
export function areaFields(r,units=[]){
 const n=r.n
 if(n==null)return {unitArea:r.unitArea??null,groupArea:r.a??null,unitMin:r.min??null,unitMax:r.max??null,groupMin:r.groupMin??null,groupMax:r.groupMax??null,rangeBasis:r.rangeBasis||'unit',mixed:false}
 const mixed=units.length>1&&units.some(u=>!same(u.a,units[0].a))
 const group=r.rangeBasis==='group'
 const unitMin=group?div(r.groupMin,n):r.min??null
 const unitMax=group?div(r.groupMax,n):r.max??null
 return {unitArea:mixed?null:div(r.a,n),groupArea:r.a??null,
  unitMin,unitMax,groupMin:group?r.groupMin??null:mul(unitMin,n),groupMax:group?r.groupMax??null:mul(unitMax,n),
  rangeBasis:group?'group':'unit',mixed}
}
export function refreshAreas(p){
 for(const r of p.rooms){
  const us=p.units.filter(u=>u.type===r.id)
  if(r.n!=null){r.trialN=null;r.trialGroupArea=null}
  else if(r.trialN&&r.unitArea!=null)r.trialGroupArea=mul(r.unitArea,r.trialN)
  r.quantityStatus=r.n==null?'unknown':r.proposal&&r.proposal.before.n==null&&r.areaSource==='trial'?'suggested':'known'
  Object.assign(r,areaFields(r,us))
  r.min=r.unitMin;r.max=r.unitMax
 }
 return p
}
export function areaEdit(op,p){
 if(!own(op,'unitArea')&&!own(op,'groupArea'))return op
 const r=p.rooms.find(x=>x.id===op.id||x.name===op.id)
 if(!r)invalid(op,'请按房间类型 ID 修改单间或整组面积','id')
 const n=op.count??r.n
 if(own(op,'area')||own(op,'total'))invalid(op,'请勿混传新旧面积字段','groupArea')
 const {unitArea,groupArea,...other}=op
 for(const key of ['unitArea','groupArea'])if(op[key]!=null&&(!Number.isFinite(op[key])||op[key]<=0))invalid(op,'面积须为正数',key)
 if(n==null){
  if(own(op,'unitArea'))r.unitArea=unitArea
  return {...other,total:own(op,'groupArea')?groupArea:r.a}
 }
 if(unitArea!=null&&groupArea!=null&&!same(unitArea*n,groupArea)&&!same(div(groupArea,n),unitArea))invalid(op,'单间面积 × 间数与整组面积不符','unitArea')
 return {...other,total:groupArea??mul(unitArea,n)}
}
export const rangeText=(lo,hi,fmt)=>lo==null&&hi==null?'—':lo==null?'≤ '+fmt(hi):hi==null?'≥ '+fmt(lo):lo===hi?fmt(lo):fmt(lo)+'–'+fmt(hi)
export function distribution(us,fmt){
 const counts=new Map()
 for(const u of us){const k=rounded(u.a);counts.set(k,(counts.get(k)||0)+1)}
 return [...counts].map(([a,n])=>fmt(a)+' × '+n).join(' / ')
}
