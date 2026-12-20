import {rolesGuide,reviewGuide,decisions,clusterReview} from './cluster-review.mjs'
import {assess,critique,scaleGuide,weightGuide} from './judgment.mjs'
import {matrix} from './matrix.mjs'
import {reviewNeeds,compactNeeds} from './needs.mjs'
import {progress,outstanding} from './requirements.mjs'
import {guide} from './completeness.mjs'
import {apart} from './direction.mjs'
import {planCheck} from './planning.mjs'
const key=(a,b)=>JSON.stringify([a,b].sort())
export function step(old,d,review){
 if(!old?.planning||!old.kb)throw Error('请先查库并保存面积清单')
 const p=structuredClone(old),idx=new Map(p.rooms.flatMap(r=>[[r.id,r],[r.name,r]]))
 const find=x=>{const token=x.trim();const r=idx.get(token)||(/^\d+$/.test(token)?idx.get('T'+token):null);if(r&&/^\d+$/.test(token)&&r.id==='T'+token){(p.network.normalized??=[]).push(token+' → '+r.id)};if(!r)throw Error('未知清单空间 '+x+'，请用 T 编号');return r}
 if(review&&!p.network)throw Error('请先用 network 提交第一轮分析')
 if(!review&&p.network)throw Error('已提交组团，增删请用 review')
 const before=review?outstanding(old):[]
 if(review&&(d.local||old.delivery?.action==='review')&&(old.network.round||0)>=3)throw Error('最多自动补修两次，保留待核项。')
 const n=p.network??={clusters:[],ties:[],roles:[],independent:[],stage:'draft'}
 const regroup=review&&d.clusters?.length>0
 if(regroup){
  if(!Array.isArray(d.ties)||d.removeTies?.length)throw Error('调整分组需同时给完整 clusters、完整 ties。删除旧联系直接不列，无须 removeTies。')
  if(Object.keys(p.bubbleLayouts||{}).length)throw Error('已有手工布局，保留原组团，仅调整 ties')
  n.clusters=[];n.ties=[]
  for(const key of Object.keys(n.deferred||{}))if(key.startsWith('C-'))delete n.deferred[key]
 }
 if(!review||regroup){
  const used=new Set()
  for(const g of d.clusters){
   const name=g.name.trim()
   if(!name||!g.ids.length||n.clusters.some(x=>x.name===name))throw Error('组团需有唯一名称及成员 '+name)
   const ids=g.ids.map(s=>find(s).id)
   for(const id of ids){
    if(used.has(id))throw Error('同一房间只能归属一个功能组团 '+id)
    used.add(id)
   }
   n.clusters.push({name,ids,role:g.role||'primary',targets:g.targets||[],...(g.basis?.trim()?{basis:g.basis.trim()}:{})})
  }
  const left=p.rooms.filter(r=>!used.has(r.id))
  if(regroup&&left.length)throw Error('重分遗漏空间 '+left.map(r=>r.id).join('、')+'，原组团已保留')
  if(left.length)n.clusters.push({name:'未归组 '+(n.clusters.length+1),ids:left.map(r=>r.id)})
 }
 const names=new Set(n.clusters.map(c=>c.name))
 for(const l of d.removeTies||[]){
  if(!names.has(l.from)||!names.has(l.to)||l.from===l.to)throw Error('removeTies 须使用不同组团全名')
  n.ties=n.ties.filter(x=>key(x.from,x.to)!==key(l.from,l.to))
 }
 const submitted=new Map()
 for(const l of d.ties||[]){
  const pairId=key(l.from,l.to)
  if(!/密切|紧邻|紧密|邻接|一般|普通|共享|直接|分离|分开|隔离|远离|避让/.test(l.type))throw Error('组团联系类型用密切、一般或分离。无联系请省略该对')
  if(submitted.has(pairId)&&submitted.get(pairId)!==l.type)throw Error('同一对组团只选一种关系 '+l.from+' / '+l.to)
  submitted.set(pairId,l.type)
  if(!names.has(l.from)||!names.has(l.to)||l.from===l.to||!l.reason.trim())throw Error('组团联系需用不同组团全名和具体理由 '+l.from+' / '+l.to)
  n.ties=n.ties.filter(x=>key(x.from,x.to)!==key(l.from,l.to));n.ties.push({...l,proof:'proposal'})
 }
 const vocab=new Set(p.kb.figures.flatMap(f=>f.pairs.flatMap(pair=>pair.flatMap(x=>x.split('|')))))
 for(const v of d.roles||[]){
  const members=v.ids.map(x=>find(x))
  if(!v.reason.trim()||!vocab.has(v.role)){(n.ignoredRoles??=[]).push(v.role);continue}
  n.roles.push({role:v.role,ids:members.map(r=>r.id),names:members.map(r=>r.name),reason:v.reason})
 }
 for(const l of d.remove||[]){
  const a=find(l.from),b=find(l.to)
  p.links=p.links.filter(x=>key(x.from,x.to)!==key(a.name,b.name)||x.proof==='brief'||x.derivedParent)
 }
 for(const l of d.links||[]){
  const a=find(l.from),b=find(l.to)
  if(a===b||!l.reason.trim())throw Error('联系需两个不同房间和具体理由')
  const same=t=>key(t.from,t.to)===key(a.name,b.name)
  if(p.links.some(x=>same(x)&&(x.proof==='brief'||x.derivedParent)))continue
  p.links=p.links.filter(x=>!same(x)||apart(x)!==apart(l))
  p.links.push({...l,from:a.name,to:b.name,fromId:a.id,toId:b.id,ref:l.ref||'',flow:'',stage:review?'review':'draft'})
 }
 if(review){
  const reasons=new Map((n.independent||[]).map(v=>[v.id,v]))
  for(const v of d.independent||[]){
   const id=find(v.id).id
   if(!v.reason?.trim())throw Error('请说明独立理由 '+id)
   reasons.set(id,{id,reason:v.reason.trim()})
  }
  n.independent=[...reasons.values()]
  n.round=d.local||progress(old).retry||old.delivery?.action==='review'?(n.round||0)+1:1
  if(n.round>3)throw Error('最多自动补修两次')
  if(n.round===1)n.deferred={}
  for(const v of d.defer||[]){
   if(!before.some(t=>t.id===v.id)||!v.reason.trim())throw Error('请用实际待核编号及具体理由 '+v.id)
   ;(n.deferred??={})[v.id]=v.reason.trim()
  }
  reviewNeeds(p,d)
  if(p.needs&&n.round===1&&!d.sourceReview?.trim())throw Error('请独立对照原文与图示，在 data.sourceReview 说明业务遗漏或保留原因，重新提交本轮增量')
  n.note=d.note.trim()
  if(!n.note)throw Error('请写复核结论')
  n.stage='reviewed'
 }
 planCheck(p)
 assess(p)
 decisions(p,old,d,review)
 if(review){
  const report=clusterReview(p)
  for(const t of report.issues){
   const item=d.decisions?.find(x=>x.group===t.group&&x.action==='defer')
   if(item)(n.deferred??={})[t.id]=item.reason
  }
 }
 const conflicts=n.audit.topology.business.factConflicts
 if(review&&conflicts.length)throw Error('复核理由与已保存楼层事实冲突，按原文行和房间 ID 纠正后完整重提本轮。'+JSON.stringify(conflicts.slice(0,2)))
 n.independent=n.independent.filter(r=>n.audit.isolated.some(x=>x.startsWith(r.id+' ')))
 if(review&&n.audit.topology.vertical.length&&!p.requirements&&!/电梯|客梯|货梯|竖向/.test(n.note))throw Error('本栋明确竖向设施仍有未核楼层。请重传 review，按服务对象补有依据的联系，或在 note 说明电梯不联系这些层的理由。'+JSON.stringify(n.audit.topology.vertical))
 if(review&&n.audit.conflicts.length)throw Error('仍有冲突，使用 remove 删掉冲突对再重建 '+JSON.stringify(n.audit.conflicts))
 if(review&&n.audit.unexplained.length)throw Error('复核后未联系项请给出独立原因，或补有依据的联系。请重传整次 review '+n.audit.unexplained.join(' / '))
 if(review){
  const left=outstanding(p)
  const edges=o=>new Set(o.links.map(x=>[x.fromId,x.toId].sort().join('-')+' '+x.type))
  const a=edges(old),b=edges(p)
  ;(n.reviews??=[]).push({round:n.round,clusterCheck:n.lastCheck,sourceReview:d.sourceReview,note:n.note,added:[...b].filter(k=>!a.has(k)),removed:[...a].filter(k=>!b.has(k)),resolved:before.filter(x=>!left.some(t=>t.id===x.id)).map(x=>x.id),remaining:left.map(t=>t.id)})
 }
 return p
}
export function networkReport(p){
 if(!p.kb||!p.planning)return undefined
 if(!p.network)return {needs:compactNeeds(p),outside:p.supplement,next:!p.needs?'请先调用 brief2space_needs，只列对空间组织有意义的活动与依据，无明确对象可用 none，不穷举管理分工，ids 用 all 的空间编号。再建网。':'brief2space_network，'+rolesGuide+scaleGuide+weightGuide+'先按使用对象和业务组织功能组团，楼层、楼栋是属性，不单按层分组。独立使用单元可分组，不把无关功能凑成一组。母项与内含项同组。主图每个非分散组团一个气泡，直接按 ties 画线。先对照任务书和知识库图例思考每组与其他组的关系。每对有依据的组团只提交一条无向 ties，from/to 用组团全名，type 密切（优先靠近）、一般（方便联系含共享）、分离（干扰需分隔）。没有明确用途留空，不为连通硬连。reason 写明实际使用者与功能交接或干扰，区分原文、图例类比和设计推断。只在房间层用 T 编号。all 每行末三项是 building、floor 和原文行号，使用 all 中所有项目，含表外补入项。每组都检查与其他组共享资源、公共空间及支持对象。组间关系有实际房间对应时同步落实到房间层。分栋分层检查竖向服务对象，可选项保留条件。links 按用途标 emphasis。核心功能和明显配套 primary，次要或条件性服务 detail。行政隶属、通常往来、信息上报不足以决定空间关系，不必连。厕所、交通不能充当业务桥梁。',all:p.rooms.map(r=>[r.id,r.name,r.zone,r.scope,r.parent||'',r.placement||'',r.relatedRoom||'',r.necessity||'',r.building,r.floor,r.line]),roles:[...new Set(p.kb.figures.flatMap(f=>f.pairs.flatMap(x=>x.flatMap(s=>s.split('|')))))]}
 const n=p.network,state=progress(p),mat=matrix(p)
 return {needs:compactNeeds(p),stage:n.stage,groups:n.clusters.map(x=>[x.name,x.ids]),idCorrections:[...new Set(n.normalized||[])],ties:n.ties.length,matrix:mat.cells.map(t=>[t.from,t.to,t.type,t.reason,t.pairs.length]),matrixWarnings:mat.warnings,clusterReview:clusterReview(p),judgment:critique(p),checks:n.audit,needsReview:n.stage!=='reviewed'||state.issues.length>0||n.audit.conflicts.length>0||n.audit.unverified.length>0,next:state.retry?reviewGuide+state.next:n.stage==='draft'?reviewGuide+'brief2space_review：先看 judgment 与 matrix，核对整体划分尺度和密切依赖，空白仅表示无特殊联系。再看 matrixWarnings，查看各组服务对象、过强联系及跨组遗漏。ties 更新整对关系，removeTies 按组名撤线，房间边不会自动画到主图。无依据保持空白。在 sourceReview 说明从原文和知识库重新识别的活动，先复核原文、明显配套和组团主线，核减臆测。只补有具体空间意义的遗漏。先逐项检查 checks.topology。'+guide+'对照原文复核独立、辅助、跨组、同类楼层、图示误配和分离。先推敲活动配套、共享资源、管理服务和动静干扰，再决定是否独立。对可能配套的房间，检查共享和一般联系，不能仅因原文未要求直接相邻就放弃分析。结合实际用途核对checks.activities中的动静关系，明确有噪声冲突时在房间层标分离。除原文明示外均为设计建议。只提交增量。':'brief2space_validate 复核保存。'}
}
