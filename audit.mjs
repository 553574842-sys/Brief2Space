import {structure} from './completeness.mjs'
import {apart} from './direction.mjs'
const key=(a,b)=>JSON.stringify([a,b].sort())
const unit=r=>r.id+' '+r.name
const support=/厕所|贮藏|维修|保管|清洁|复印|储藏|库房|档案|修复|准备|设备|器材|教具|乐器|辅助|服务|文印|值班|洗衣|开水|卫生间|保卫|收发|管理用房/
function membership(p){
 const m=new Map()
 for(const c of p.network.clusters)for(const id of c.ids)m.set(id,c.name)
 return m
}
export function diagnose(p){
 const n=p.network,byName=new Map(p.rooms.map(r=>[r.name,r])),groups=membership(p)
 const touched=new Set(),external=new Set(),signs=new Map(),conflicts=[],gaps=[],pairs=new Set()
 const positive=p.links.filter(l=>!apart(l))
 for(const l of p.links){
  const a=byName.get(l.from),b=byName.get(l.to)
  if(!a||!b)continue
  const k=key(a.id,b.id),sign=apart(l)
  if(signs.has(k)&&signs.get(k)!==sign)conflicts.push([unit(a),unit(b)])
  signs.set(k,sign)
  if(sign)continue
  pairs.add(k);touched.add(a.id);touched.add(b.id)
  if(groups.get(a.id)!==groups.get(b.id)){external.add(groups.get(a.id));external.add(groups.get(b.id))}
 }
 const singles=p.rooms.filter(r=>!touched.has(r.id))
 const repeat=new Map()
 for(const r of p.rooms){
  const line=p.brief.split(/\r?\n/)[r.line-1]||''
  const stem=r.name.replace(/(?:[AB甲乙丙]座|[AB]栋|第?[一二三四五六七八九十0-9]+[层楼]|[1-9]F|[-·_（）() ])/gi,'')
  if(stem.length>1){
   if(!repeat.has(stem))repeat.set(stem,[])
   repeat.get(stem).push(r)
  }
  if(/靠近|毗邻|紧邻|相邻|相连|邻接|分开|远离|内含|含有|含[^，。 ]+室/.test(line)){
   const targets=p.rooms.filter(v=>v!==r&&line.includes(v.name)&&!r.name.includes(v.name))
   if(!targets.length&&!p.links.some(l=>l.proof==='brief'&&l.citation===r.line))gaps.push('L'+r.line+' '+unit(r)+' 核对 '+line.slice(0,85))
   for(const v of targets)if(!p.links.some(l=>l.proof==='brief'&&key(l.from,l.to)===key(v.name,r.name)))gaps.push('L'+r.line+' '+unit(r)+' / '+unit(v))
  }
 }
 const repeated=[]
 for(const [stem,rs] of repeat)if(rs.length>=2){
  const similar=rs.map(r=>[r.id,positive.filter(l=>l.from===r.name||l.to===r.name).length])
  if(new Set(similar.map(x=>x[1])).size>1)repeated.push([stem,similar])
 }
 const inGroup=new Set(n.ties.filter(l=>!apart(l)).flatMap(l=>[l.from,l.to]))
 const omitted=p.brief.split(/\r?\n/).flatMap((s,i)=>!s.includes('|')&&/每[栋层座]|均设|另设|应设|须设|必须设/.test(s)&&!p.rooms.some(r=>r.line===i+1)?['L'+(i+1)+' '+s.slice(0,100)]:[])
 const unverified=p.links.filter(l=>l.ref&&l.proof==='proposal').map(l=>[l.from,l.to,l.ref])
 // Suggestions to the second pass only. No edge is created from a lexical cue.
 const activities={}
 for(const [category,pattern] of Object.entries({
   可能干扰:/音乐|大会议|多功能|洗衣|机房|体育运动|舞蹈|演艺|活动厅|加工车间|排练|剧场|噪声/,
   安静需求:/自习|阅览|普通教室|居室|寝室|阅读|病房|睡眠|公寓|宿舍|研究室/,
   访客服务:/门厅|接待|访客|展览|陈列|接洽|咨询|收发|保卫/,
   共享支持:/管理|工会|教研|加工|修复|档案|资料|培训|阅览|文印|会议|收发|库房|准备|设备|器材|教具/
 })){
   const rs=p.rooms.filter(r=>pattern.test(r.name))
   if(rs.length)activities[category]=rs.map(unit)
 }
 const partnerReview=singles.map(r=>[unit(r),groups.get(r.id),p.rooms.filter(s=>s!==r&&groups.get(s.id)===groups.get(r.id)).slice(0,6).map(unit)])
 const linkedOnlyApart=[...signs.keys()].filter(k=>signs.get(k)).map(k=>JSON.parse(k))
 return {topology:structure(p),activities,partnerReview,ignoredRoles:n.ignoredRoles||[],separationPairs:linkedOnlyApart,isolated:singles.map(unit),unserved:singles.filter(r=>support.test(r.name)).map(unit),
  noGroupTie:n.clusters.filter(c=>!inGroup.has(c.name)).map(c=>c.name),noCrossGroupPair:n.clusters.filter(c=>!external.has(c.name)).map(c=>c.name),
  conflicts,explicitCheck:[...new Set(gaps)],outsideTable:omitted,repeated,unverified,
  unexplained:singles.filter(r=>!n.independent?.some(x=>x.id===r.id&&x.reason.trim())).map(unit)}
}
