import {apart} from './direction.mjs'
const labels={net:'使用',gross:'建筑',pending:'待核',outdoor:'室外'}
export const kind=t=>apart(t)?'分离':/密切|紧邻|邻接|直接|紧密/.test(t.type)?'密切':'一般'
export function extent(members){
 const byScope=new Map()
 let unknown=0,trial=false
 for(const r of members){
  if(r.scope==='included')continue
  const a=r.groupArea??r.a
  if(!(Number.isFinite(a)&&a>0)){unknown++;continue}
  if(r.areaSource==='trial')trial=true
  const k=r.scope||'pending'
  byScope.set(k,(byScope.get(k)||0)+a)
 }
 const parts=[...byScope].map(([k,a])=>[k,Number(a.toFixed(3))])
 const [scope,area]=parts.length===1?parts[0]:[null,null]
 const label=area?(unknown?'≥':'')+area.toLocaleString('en-US')+' ㎡'+(trial?' · 试算':''):parts.length?'口径分列':'面积待定'
 const note=parts.map(([k,v])=>labels[k]+' '+v+' ㎡').concat(unknown?['未定 '+unknown+' 项']:[]).join(' · ')
 return {scope,area,parts,unknown,label,note}
}
export function matrix(p){
 const index=new Map(p.rooms.map(r=>[r.id,r]))
 const all=p.network.clusters.map(({name,ids,role,decision},i)=>({id:'G'+i,name,ids,role:role||'primary',decision,basis:p.network.clusters[i].basis||'',...extent(ids.map(id=>index.get(id)))}))
 const groups=all.filter(g=>g.role!=='distributed'),excluded=all.filter(g=>g.role==='distributed')
 const positions=new Map(groups.map((g,i)=>[g.name,i]))
 const owners=new Map(groups.flatMap((g,i)=>g.ids.map(id=>[id,i])))
 const rows=groups.map((g,i)=>groups.map((_,j)=>i===j?'—':''))
 const cells=[],warnings=[]
 const supporting=new Map()
 const key=(i,j)=>Math.min(i,j)+'/'+Math.max(i,j)
 for(const link of p.links){
  const i=owners.get(link.fromId),j=owners.get(link.toId)
  if(i==null||j==null||i===j)continue
  const k=key(i,j)
  if(!supporting.has(k))supporting.set(k,[])
  supporting.get(k).push(link)
 }
 for(const tie of p.network.ties||[]){
  const i=positions.get(tie.from),j=positions.get(tie.to)
  if(i==null||j==null||i===j)throw Error('无效矩阵端点 '+tie.from+' / '+tie.to)
  const type=kind(tie)
  if(rows[i][j])throw Error('同一组团对不能重复提交 '+tie.from+' / '+tie.to)
  rows[i][j]=rows[j][i]=type
  const links=(supporting.get(key(i,j))||[]).filter(l=>apart(l)===apart(tie))
  const pairs=links.map(l=>[l.fromId,l.toId])
  const refs=Array.isArray(p.kb?.figures)?p.kb.figures.map(f=>f.id):[]
  const ref=refs.includes(tie.ref)?tie.ref:null
  const line=Number.isInteger(tie.line)&&tie.line>0&&p.brief?.split(/\r?\n/)[tie.line-1]?tie.line:null
  cells.push({i,j,from:tie.from,to:tie.to,type,original:tie.type,reason:tie.reason,evaluation:tie.evaluation,ref,line,pairs,proof:'proposal'})
  if(tie.evaluation?.why)warnings.push([tie.from,tie.to,tie.evaluation.why+'，按一般显示'])
  if(!pairs.length)warnings.push([tie.from,tie.to,'仅组团判断，核实用途'])
  if(tie.ref&&!ref)warnings.push([tie.from,tie.to,'图例编号待核'])
  if(tie.line&&!line)warnings.push([tie.from,tie.to,'行号待核'])
 }
 for(const [k,ls]of supporting){
  const [i,j]=k.split('/').map(Number)
  if(ls.some(l=>l.proof==='brief'&&!apart(l)&&!l.derivedParent)&&(!rows[i][j]||rows[i][j]==='分离'))warnings.push([groups[i].name,groups[j].name,'核对跨组原文联系，必要时更新 ties'])
  if(ls.some(l=>l.emphasis==='primary'&&!apart(l))&&!rows[i][j])warnings.push([groups[i].name,groups[j].name,'有主要房间联系，复核是否影响整体布局'])
 }
 return {version:p.version,groups,excluded,rows,cells,warnings}
}
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export function matrixPanel(m){
 const head=m.groups.map((g,i)=>'<th title="'+esc(g.name)+'">'+(i+1)+'</th>').join('')
 const symbols={'密切':'●','一般':'○','分离':'×','—':'—','':''}
 const row=m.groups.map((g,i)=>'<tr><th>'+(i+1)+' '+esc(g.name)+'</th>'+m.rows[i].map((x,j)=>'<td title="'+esc(g.name+' / '+m.groups[j].name+' · '+(x||'未连线'))+'" style="text-align:center;color:'+(x==='分离'?'#ae3823':'#205a50')+'">'+symbols[x]+'</td>').join('')+'</tr>').join('')
 const notes=[...(m.excluded||[]).map(g=>'分散配置 · '+g.name+'（'+g.label+'）保留在面积表与房间图。'+(g.decision?.reason||g.basis)),...m.groups.filter(g=>['keep','defer'].includes(g.decision?.action)).map(g=>(g.decision.action==='keep'?'保留':'待核')+' · '+g.name+'　'+g.decision.reason)]
 return notes.map(t=>'<p style="margin:8px 16px;color:#405b5a">'+esc(t)+'</p>').join('')+'<details id="groupMatrix" style="background:#f5f8f6;padding:12px 16px"><summary>功能关系矩阵 · '+m.groups.length+' 组 · '+m.cells.length+' 条</summary><p>● 密切　○ 一般　× 分离　空白为未提出联系</p><div style="overflow:auto"><table style="white-space:nowrap;width:auto;min-width:0"><thead><tr><th>组团</th>'+head+'</tr></thead><tbody>'+row+'</tbody></table></div>'+m.groups.filter(g=>g.basis).map(g=>'<p>'+esc(g.name+' · '+g.basis)+'</p>').join('')+m.cells.map(t=>'<p><b>'+esc(t.from+' — '+t.to+' · '+t.type)+'</b>　'+esc(t.reason)+(t.evaluation?.cost?'　'+esc(t.evaluation.dependency+' · '+t.evaluation.cost):'')+'　'+esc([t.line?'引文 L'+t.line:'',t.ref?'类比 '+t.ref:'',t.pairs.length?'房间对 '+t.pairs.map(pair=>pair.join(' / ')).join('、'):'组团建议'].filter(Boolean).join(' · '))+'</p>').join('')+m.warnings.map(w=>'<p>待核　'+esc(w.join(' · '))+'</p>').join('')+'</details>'
}
