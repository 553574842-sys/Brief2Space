import {mapName,align,classify} from './relation.mjs'
const label=s=>String(s??'').normalize('NFKC').replace(/[\s，、（）()]/g,'')
export const apart=e=>/隔离|分开|分离|分流|远离|避免交叉|不宜相邻|不相邻|独立出入|避让/.test(e.type)
export function inspectLink(link,lib){
 const a=label(link.from),b=label(link.to)
 const ids=String(link.ref||'').split(/[\s,，、;；]+/).filter(Boolean)
 const pics=ids.filter(id=>/^(G[\dA-F]{8}|V\d+-\d+)$/i.test(id))
 const candidate=link.flow||link.proposed||''
 const flags=[],mapping=[]
 for(const id of pics){
  const r=lib.ids.get(id)
  if(!r){flags.push([id,'来源缺失']);continue}
  const edges=id.startsWith('G')?[{a:r.subject,b:r.object,kind:r.category==='定向箭头'?'箭头':'无向'}]:r.geometry||[]
  const mapped=align(a,b,edges)
  if(mapped)mapping.push({id,...mapped})
  const exact=edges.filter(x=>mapName(x.a,a)>=3&&mapName(x.b,b)>=3)
  const reverse=edges.filter(x=>mapName(x.a,b)>=3&&mapName(x.b,a)>=3)
  const arrow=xs=>xs.some(x=>x.kind==='箭头')
  const state=[...exact,...reverse].some(x=>x.kind==='无向')?'无向联系':
   arrow(exact)&&arrow(reverse)?'双向箭头':arrow(exact)?'同向箭头':arrow(reverse)?'反向箭头':'端点未对应'
  flags.push([id,state])
 }
 const supported=flags.some(([,s])=>s==='同向箭头'||s==='双向箭头')
 const conflict=flags.some(([,s])=>['无向联系','反向箭头','来源缺失'].includes(s))
 const blocked=candidate&&(apart(link)||a===b||!a||!b||pics.length&&(!supported||conflict||(/双向|往返/.test(link.type)&&!flags.some(([,s])=>s==='双向箭头'))))
 const status=apart(link)?'分离':blocked?'方向待核':!candidate?'联系':supported?'图示箭头':'方案假设'
 const audit=flags.map(x=>x.join(' ')).join(' / ')
 const reason=link.originalReason||link.reason
 const type=link.originalType||link.type
 return {...link,relation:blocked&&!apart(link)?'联系':classify(link),mapping,flow:blocked?'':candidate,proposed:blocked?candidate:'',status,audit,
  originalReason:reason,originalType:type,type:blocked&&!apart(link)?'联系待核':type,
  reason:blocked?'方向未采用，仅保留'+(apart(link)?'分离要求':'联系候选')+'。'+(audit||'请核对端点及关系类型'):reason}
}
export function assess(p,lib){
 p.links=p.links.map(r=>inspectLink(r,lib));return p
}
