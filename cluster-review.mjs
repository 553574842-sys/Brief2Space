import {matrix,kind} from './matrix.mjs'
export const rolesGuide='每组填写 role 和 basis。primary 为独立活动区，support 为有特定服务对象的配套，targets 填服务组全名。distributed 仅用于实际分散、没有独立布局位置的汇总项，清单与面积保留，主图不画，不传涉及它的 ties。independent 有独立运行依据，pending 暂不确定。不能因为没连线就隐藏。'
export const reviewGuide='先看 clusterReview.issues 和 savedTies。逐组分析使用者、服务对象、空间影响。review.decisions 每项给 group 原组全名、action、reason，按需 target。connect 要同时交 ties 和实际 links；merge 填 target 并交完整 clusters 和 ties；distribute 将分散项退出主图，有线先 removeTies；keep 说明独立使用或保留分离的具体理由；defer 不确定则留在图中待核。不能靠房间 independent 代替组团判断。差异请核实后用 ties 重提或 defer，不为连通凑线。'
const pair=(a,b)=>JSON.stringify([a,b].sort())
const positive=t=>kind(t)!=='分离'
export function decisions(p,old,d,review){
 const n=p.network,lookup=name=>n.clusters.find(g=>g.name===name)
 if(!n.clusters.length)throw Error('需要至少一个组团')
 for(const g of n.clusters){
  if(!d.clusters?.length&&[...(d.ties||[]),...(d.removeTies||[])].some(t=>g.name===t.from||g.name===t.to))delete g.decision
 }
 const used=new Set()
 const actions=[]
 for(const item of d.decisions||[]){
  const {group,action,target}=item,reason=item.reason.trim()
  const g=lookup(group),prev=old.network?.clusters.find(x=>x.name===group)
  if(!reason||used.has(group))throw Error('每组仅提交一个有具体理由的决策 '+group)
  used.add(group)
  if(action==='merge'){
   const dest=lookup(target)
   if(!d.clusters?.length||!prev||!dest||g||!prev.ids.every(id=>dest.ids.includes(id))||dest.ids.length<=prev.ids.length)throw Error('合并未落实，请提交完整分组和关系，目标应包含原组及其他成员 '+group)
  }else{
   if(!g)throw Error('请填写有效组团全名 '+group)
   if(action==='distribute'){g.role='distributed';g.basis=reason;g.targets=[]}
   if(action==='connect'){
    const edge=n.ties.find(t=>pair(t.from,t.to)===pair(group,target)&&positive(t))
    if(!edge||!d.ties?.some(t=>pair(t.from,t.to)===pair(group,target)))throw Error('connect 需 target 和对应正向 ties '+group)
    const other=lookup(target)
    if(!p.links.some(l=>positive(l)&&((g.ids.includes(l.fromId)&&other.ids.includes(l.toId))||(g.ids.includes(l.toId)&&other.ids.includes(l.fromId)))))throw Error('connect 缺对应跨组房间联系 '+group)
    if(g.role==='support')g.targets=[...new Set([...(g.targets||[]),target])]
    if(['independent','pending'].includes(g.role))g.role='primary'
   }
   if(action==='keep'&&g.role==='pending'&&!n.ties.some(t=>positive(t)&&[t.from,t.to].includes(group)))g.role='independent'
   g.decision={action,reason,target}
  }
  actions.push({group,action,target,reason})
 }
 for(const g of n.clusters){
  if(g.targets?.some(t=>!lookup(t)||t===g.name))throw Error('targets 需填其他组团全名 '+g.name)
  if(g.role==='distributed'){
   if(!g.basis&&!g.decision?.reason)throw Error('请说明分散配置依据 '+g.name)
   if(n.ties.some(t=>[t.from,t.to].includes(g.name)))throw Error('分散项不在主图，核实后撤除其 ties 或调整 role '+g.name)
  }
 }
 if(n.clusters.every(g=>g.role==='distributed'))throw Error('不能将全部组团从主图移除')
 const mat=matrix(p)
 const savedTies=(d.ties||[]).map(t=>{
  const edge=mat.cells.find(c=>pair(c.from,c.to)===pair(t.from,t.to))
  if(!edge)throw Error('关系未写入矩阵 '+t.from+' '+t.to)
  return {from:t.from,to:t.to,requested:kind(t),saved:edge.type,why:edge.evaluation?.why}
 })
 n.lastCheck={actions,savedTies}
}
export function clusterReview(p){
 const n=p.network,m=matrix(p),visible=m.groups,issues=[],components=[]
 const add=(id,issue,group,extra={})=>issues.push({id:'C-'+id,group,issue,...extra})
 const owners=new Map(n.clusters.flatMap(g=>g.ids.map(id=>[id,g])))
 const positiveAdj=new Map(visible.map(g=>[g.name,new Set()]))
 const edges=new Map()
 for(const t of m.cells){
  edges.set(pair(t.from,t.to),t)
  if(positive(t)){positiveAdj.get(t.from).add(t.to);positiveAdj.get(t.to).add(t.from)}
  if(t.evaluation?.result==='降为一般')add('weight-'+t.i+'-'+t.j,'请求密切，保存为一般。'+t.evaluation.why+'。核实原句与端点，有固定依赖才用专用接口或持续交接和具体代价，不能原样重提。',t.from,{target:t.to})
 }
 const unvisited=new Set(positiveAdj.keys())
 while(unvisited.size){
  const chain=[unvisited.values().next().value];unvisited.delete(chain[0])
  for(const a of chain)for(const b of positiveAdj.get(a))if(unvisited.delete(b))chain.push(b)
  components.push(chain)
 }
 const multi=components.filter(a=>a.length>1)
 for(const [i,g] of n.clusters.entries()){
  const status=g.decision?.action,neighbors=positiveAdj.get(g.name)
  if(!neighbors)continue
  const msgs=[]
  if(visible.length>1&&!neighbors.size)msgs.push(n.ties.some(t=>[t.from,t.to].includes(g.name))?'只有分离线':'无组团联系')
  if(g.role==='support'&&!g.targets?.some(t=>neighbors.has(t)))msgs.push('未确认有联系的服务对象')
  if(g.role==='pending')msgs.push('空间属性待判')
  if(g.role==='independent'&&neighbors.size)msgs.push('独立组有外部正向联系，核实属性')
  if(multi.length>1&&multi.some(a=>a[0]===g.name))msgs.push('所在子网与其他子网无正向联系，请核实')
  const rs=p.rooms.filter(r=>g.ids.includes(r.id))
  if(rs.length&&rs.every(r=>r.scope==='included')&&rs.some(r=>r.parent&&!rs.some(t=>t.name===r.parent)))msgs.push('内含项单列，请核实是否合并')
  if(msgs.length&&(n.mode==='groups-first'?!(g.isolation?.status==='independent'&&g.isolation.reason&&!neighbors.size&&msgs.every(t=>['只有分离线','无组团联系'].includes(t))):status!=='keep'))add('group-'+i,msgs.join('，'),g.name,{members:g.ids,role:g.role,targets:g.targets})
 }
 const seen=new Set()
 for(const l of p.links){
  const a=owners.get(l.fromId),b=owners.get(l.toId)
  if(!a||!b||a===b||!positive(l)||l.derivedParent||!(l.emphasis==='primary'||l.proof==='brief'))continue
  const k=pair(a.name,b.name)
  if(seen.has(k)||edges.has(k)&&positive(edges.get(k)))continue
  seen.add(k)
  const missing=[a,b].find(g=>g.role==='distributed')
  const g=missing||a
  if(g.decision?.action==='keep')continue
  add('pair-'+[n.clusters.indexOf(a),n.clusters.indexOf(b)].sort().join('-'),'主要房间联系未在组团表达，核对是否只适用于房间层',g.name,{target:g===a?b.name:a.name,ids:[l.fromId,l.toId]})
 }
 return {issues,components,roles:n.clusters.map(g=>[g.name,g.role,g.targets||[],g.decision?.action]),distributed:m.excluded.map(g=>g.name),...n.lastCheck}
}

