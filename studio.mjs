import {budget} from './budget.mjs'
import {solve,planSvg,collides,stamp} from './joint.mjs'
const $=x=>document.getElementById(x)
const esc=x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
const f=x=>Number(x.toFixed(3)).toLocaleString('en-US')
export function sheet(p,change,download,tell){
 const b=budget(p)
 if(!b){
  $('canvas').innerHTML='<div class="stack"><div class="card">此项目没有从原文解析出的组团预算。导入含总建筑面积和分项面积的任务书，或在面积图块中查看现有房间。</div></div>'
  $('foot').textContent='未建立原文预算';return
 }
 const scope={inside:'室内',outside:'室外',pending:'待核'}
 const box=s=>'<div class="card">'+s+'</div>'
 const money=s=>'<span class="pill">'+s+' ㎡</span>'
 const rows=b.groups.map((g,i)=>{
  const tools=g.options?.map((o,j)=>'<button data-option="'+i+'-'+j+'">'+o.count+' × '+f(o.unit)+' ㎡'+(o.remaining?' · 余 '+f(o.remaining):'')+'</button>').join('')||''
  const detail=[g.line,...g.children.map(c=>c.line),...(g.unpriced||[])].map(esc).join(' / ')
  return '<tr><td><details><summary>'+esc(g.name)+' <small>'+scope[g.scope]+'</small></summary><small>'+detail+'<br>关联清单　'+(g.assigned.map(x=>esc(x.name)).join('、')||'无')+'</small></details></td><td>'+f(g.a)+'</td><td>'+f(g.used)+'</td><td class="'+(g.balance&&g.scope==='inside'?'bad':'')+'">'+(g.scope==='inside'?f(g.balance):scope[g.scope])+'</td></tr>'+
  (g.warnings.length?'<tr><td colspan="4" class="bad">'+g.warnings.map(esc).join(' · ')+'</td></tr>':'')+
  (tools?'<tr><td colspan="4"><small>'+esc(g.unitLine)+' · 等面积试分，按现有各项面积占比分配数量。是否接受偏差需确认。</small><div class="flexwrap">'+tools+'</div></td></tr>':'')
 }).join('')
 $('canvas').innerHTML='<div class="stack">'+box('<b>原文预算　'+(b.strict?'&lt;':'≤')+' '+f(b.limit)+' ㎡</b><p>当前清单 '+money(f(b.current))+'　室内指定 '+money(f(b.base))+'　未分配 '+money(f(b.reserve))+'</p><small>父项预算只计一次，余额仍占总量。'+(b.inclusive?'任务书已含交通面积。':'请确认交通面积口径。')+'室外单列 '+f(b.outdoor)+' ㎡。</small>')+
 box(b.scenarios.map(s=>'<p class="'+(s.pass?'':'bad')+'"><b>'+esc(s.name)+'　'+f(s.value)+' ㎡</b><br>'+(s.pass?'在数值上限内，仍须核实范围':'与面积上限冲突。若按整数平方米，至少需调减 '+s.integerCut+' ㎡。')+'</p>').join('')+'<small>口径不明的面积不自动删减。各情景按原文指定预算计算，已分配的设备房不会重复相加。</small>')+
 box('<table class="account"><thead><tr><th>组团与来源</th><th>预算</th><th>已分</th><th>余量</th></tr></thead><tbody>'+rows+'</tbody></table>')+
 (b.unknown.length?box('未匹配　'+b.unknown.map(x=>esc(x.name)+' '+f(x.a)).join('、')):'')+
 (b.notes.length?box('<b>未标面积或需核对</b><p>'+b.notes.map(esc).join('、')+'</p>'):'')+'</div>'
 if(b.pending){
  const opts=b.groups.filter(g=>g.scope==='pending')
  const choices=opts.map((g,i)=>'<label style="display:inline-flex;align-items:center;gap:6px"><input style="width:auto" type="checkbox" data-pending="'+i+'">'+esc(g.name)+' '+f(g.a)+' ㎡</label>').join('')
  $('canvas').querySelector('.card').insertAdjacentHTML('afterend',box('<b>试算哪些待核项另计</b><p class="flexwrap">'+choices+'</p><div id="scopeCalc"></div><small>依据室内指定总量试算，不会更改房间表。</small>'))
  const calc=()=>{
   const amount=b.base+Array.from($('canvas').querySelectorAll('[data-pending]:checked')).reduce((s,el)=>s+opts[+el.dataset.pending].a,0)
   const left=Number((b.limit-amount).toFixed(6)),room=b.strict?Math.ceil(left)-1:Math.floor(left)
   $('scopeCalc').className=room<0?'bad':''
   $('scopeCalc').textContent='试算 '+f(amount)+' ㎡ · '+(room>=0?'按整数平方米最多再计 '+f(room)+' ㎡':'至少需调整 '+f(-room)+' ㎡（整数）')
  }
  for(const el of $('canvas').querySelectorAll('[data-pending]'))el.onchange=calc
  calc()
 }
 $('foot').innerHTML='<span>试分可撤销 · 单位 ㎡</span><button id="budgetSave">导出预算</button>'
 $('budgetSave').onclick=()=>download('budget.json',JSON.stringify(b,null,2))
 for(const el of $('canvas').querySelectorAll('[data-option]'))el.onclick=()=>{
  const [i,j]=el.dataset.option.split('-').map(Number),g=b.groups[i],v=g.options[j],rs=g.assigned
  if(!rs.length||rs.length>v.count||!g.soft&&v.offset>0)return tell('无法按现有分项或指定单元面积试分，请先核对。')
  const q=structuredClone(p),counts=rs.map(()=>1)
  for(let a=rs.length;a<v.count;a++){
   let k=0
   for(let t=1;t<rs.length;t++)if(rs[t].a/counts[t]>rs[k].a/counts[k])k=t
   counts[k]++
  }
  let left=v.allocated
  rs.forEach(({i},t)=>{
   const r=q.rooms[i];r.n=counts[t];r.a=t===rs.length-1?Number(left.toFixed(6)):Number((v.allocated*r.n/v.count).toFixed(6));left-=r.a
   r.budgetId=g.id;r.note='试分 '+r.n+' 个 · 宽度沿用原值。'+r.note
  })
  delete q.positions;change(q);tell('试分已应用，联合试排随面积更新。')
 }
}
export function arrange(p,change,download,tell){
 const model=solve(p),bs=model.blocks
 $('canvas').innerHTML='<div class="drawing">'+planSvg(model)+'</div>'
 $('foot').innerHTML='<button id="reflow">重排</button><button id="zoomPlan">放大</button><button id="svgPlan">SVG</button>'
 const svg=$('canvas').querySelector('svg'),k=Number(svg.dataset.scale)
 $('zoomPlan').onclick=()=>{$('zoomPlan').textContent=svg.parentElement.classList.toggle('large')?'适应':'放大'}
 $('svgPlan').onclick=()=>download('joint.svg',planSvg(model))
 $('reflow').onclick=()=>{const q=structuredClone(p);delete q.positions;change(q);tell('已按当前面积与关系重排')}
 let drag=null
 const xy=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse())
 svg.onpointerdown=e=>{
  const node=e.target.closest('[data-box]')
  if(!node||e.button!==0||drag)return
  e.preventDefault();svg.setPointerCapture(e.pointerId)
  drag={node,t:node.getAttribute('transform'),start:xy(e),b:bs.find(b=>b.id===node.dataset.box)}
 }
 svg.onpointermove=e=>{
  if(!drag)return
  const pt=xy(e),dx=(pt.x-drag.start.x)/k,dy=(pt.y-drag.start.y)/k
  const a={...drag.b,x:drag.b.x+dx,y:drag.b.y+dy}
  drag.next=a;drag.bad=bs.some(b=>b!==drag.b&&collides(a,b))
  drag.node.classList.toggle('conflict',drag.bad);drag.node.setAttribute('transform',drag.t+' translate('+dx*k+' '+dy*k+')')
  svg.querySelector('[data-net]').style.opacity='.14'
 }
 function finish(cancel){
  if(!drag)return
  const d=drag;drag=null
  svg.querySelector('[data-net]').style.opacity=''
  d.node.removeAttribute('class');d.node.setAttribute('transform',d.t)
  if(cancel||!d.next)return
  if(d.bad)return tell('图块重叠，已退回原位置。')
  const q=structuredClone(p)
  q.positions={stamp:stamp(p),xy:bs.map(b=>b===d.b?[d.next.x,d.next.y]:[b.x,b.y])};change(q);tell('位置已更新，可导出试排 SVG。')
 }
 svg.onpointerup=()=>finish(false);svg.onpointercancel=()=>finish(true)
}
