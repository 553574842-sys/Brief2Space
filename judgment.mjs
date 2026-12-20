import {apart} from './direction.mjs'
import {kind} from './matrix.mjs'
export const scaleGuide='主图按同一级的功能分区组织。先识别主要活动与独立使用单元，再把其专属配套和同类重复空间放回所属区。若若干子功能的服务人群、开放条件和对外接口相同，优先合并，让房间层保留差异。独立开放、特殊干扰或关键交接需要单列时可分开。一个空间可以是完整分区，不能按房间数量或凑组数决定。原文限定的独立单元不要混。不要因共享交通把不同功能全并。'
export const weightGuide='组团 ties 先判断空间依赖：仅同部门、经同一入口、顺路、上报或偶尔借用且无布局影响就不画。一般表示需要方便往来，分离表示确有干扰。密切须通过拉远检验：原文明确要求靠近，或存在专用接口、持续实物交接，拉开将妨碍核心活动。图例连线、人员出入、常规步行或办公沟通本身不足以据此画粗线。对每条密切给 anchors 两个实际跨组 T 编号，房间 links 也要有对应关系。非原文明示还要填 dependency 和 distanceCost 说明距离代价，只有特例的需求留给房间层。'
const pair=(a,b)=>[a,b].sort().join('/')
function context(p){
 const owners=new Map(p.network.clusters.flatMap(g=>g.ids.map(id=>[id,g.name])))
 const rooms=new Map(p.rooms.map(r=>[r.id,r]))
 const edges=(t)=>p.links.filter(l=>!apart(l)&&!l.derivedParent&&l.proof!=='unmatched'&&
  !/包含|内含/.test(l.type)&&[l.fromId,l.toId].every(i=>rooms.has(i))&&
  ((owners.get(l.fromId)===t.from&&owners.get(l.toId)===t.to)||(owners.get(l.fromId)===t.to&&owners.get(l.toId)===t.from)))
 const hard=l=>l.proof==='brief'&&l.citation&&/靠近|紧邻|相邻|相连|连通|贴邻|就近/.test(p.brief.split(/\r?\n/)[l.citation-1]||'')&&!/不宜相邻|不得相邻|不相邻|无需靠近/.test(p.brief.split(/\r?\n/)[l.citation-1]||'')
 return {owners,rooms,edges,hard}
}
export function assess(p){
 const {rooms,edges,hard}=context(p)
 for(const t of p.network.ties){
  if(kind(t)!=='密切')continue
  const candidates=edges(t)
  const direct=candidates.find(hard)
  const l=t.anchors?.length===2&&candidates.find(a=>pair(a.fromId,a.toId)===pair(...t.anchors))
  let status
  if(direct&&t.scope!=='group'){
   t.evaluation={result:'原文要求',line:direct.citation,ids:[direct.fromId,direct.toId]}
   continue
  }
  if(t.scope==='group'&&!t.wholeImpact)status='未说明为何局部调整不足以解决'
  else if(!l)status='缺少对应的跨组房间联系'
  else if(t.anchors.some(id=>rooms.get(id).necessity==='optional'))status='可选项不能单独决定整组靠近'
  else if(!['专用接口','持续交接'].includes(t.dependency)||!t.distanceCost?.trim())status='未说明固定依赖和拉开距离的后果'
  else if(/^(无|无影响|无明显影响|不影响|无特殊要求|待定|不详|方便联系|一般往来|仅增加步行距离|距离增加)[。.]?$/.test(t.distanceCost.trim()))status='距离代价不足'
  if(!status){
   t.evaluation={result:'设计推断',ids:t.anchors,dependency:t.dependency,cost:t.distanceCost}
   continue
  }
  t.evaluation={result:'降为一般',proposed:t.type,originalReason:t.reason,why:status}
  t.type='一般'
  t.reason='按一般联系表达（'+status+'）。原建议：'+t.reason
 }
}
// Review hints are supplied to the model. No fixed count, program-specific vocabulary or automatic merging.
export function critique(p){
 const n=p.network,{rooms,owners,edges,hard}=context(p)
 const single=[],inside=[],independent=[],scope=[],strength=[],separation=[]
 const grouped=new Map(p.rooms.map(r=>[r.name,owners.get(r.id)]))
 for(const g of n.clusters){
  const rs=g.ids.map(i=>rooms.get(i)).filter(Boolean)
  const main=rs.filter(r=>r.scope!=='included')
  if(main.length===1)single.push([g.name,main[0].name])
  if(g.role!=='distributed'&&!n.ties.some(t=>g.name===t.from||g.name===t.to))independent.push(g.name)
  for(const r of rs)if(r.scope==='included'&&r.parent&&grouped.get(r.parent)!==g.name)inside.push([r.id,r.parent,g.name])
  const labels=[...new Set(main.map(r=>r.zone).filter(Boolean))]
  if(labels.length>1)scope.push([g.name,labels])
 }
 for(const t of n.ties){
  if(t.evaluation?.result==='降为一般')strength.push([t.from,t.to,t.evaluation.why])
  else if(kind(t)==='密切'&&!edges(t).some(hard))strength.push([t.from,t.to,'核实是否影响整个组团',t.distanceCost])
  else if(kind(t)!=='密切'&&edges(t).some(hard))strength.push([t.from,t.to,'存在明确靠近要求，核实是否应提高强度'])
 }
 for(const l of p.links.filter(apart)){
  const a=owners.get(l.fromId),b=owners.get(l.toId)
  if(a&&b&&a!==b&&!n.ties.some(t=>apart(t)&&[t.from,t.to].includes(a)&&[t.from,t.to].includes(b)))separation.push([a,b,l.from,l.to])
 }
 return {single,independent,inside,scope,strength,separation:separation.slice(0,8),guide:'组团异常按 clusterReview.issues 逐项复核。比较相邻层级，能归入上位分区且不改变外部接口的小组可并入。保留有独立意义的组。具体房间干扰只在影响整组时提出分离。不要为消除提示补线。需重分时一次提交 review.clusters 和 ties 两个完整数组，不动房间；否则仅传增量。'}
}
