import {trace,progress} from './requirements.mjs'
import {createStudio} from "./studio-ui.mjs"
import {palette,areaSheet} from './paper.mjs'
import {theme} from './themes.mjs'
let areaRooms=false,areaData
import {indirect,suggestedCount} from './allocation.mjs'
function roomEvidence(r){
 const a=r.proposal,d=p.areaPlan
 if(!a||!d?.applied)return ''
 const cite=id=>d.evidence.pages.find(v=>v.id===id)
 const ref=cite(a.evidence),base=cite(d.reference)
 return ['当前 '+(r.areaSource==='trial'?'方案试算':'调整后')+'　'+(r.n??'—')+' × '+f(r.unitArea)+' = '+f(r.a)+' ㎡',
 '原始间数 '+(a.before.n??'未给')+'　原始单间 '+(a.before.unitArea??'未给')+'　原始合计 '+(a.before.groupArea??'未给'),
 '初稿 · '+a.basis+'　'+a.n+' × '+a.unit+' ㎡',a.why,
 '单间约束 '+a.lo+'–'+(a.hi??'未设上限')+' ㎡ · 初选 '+a.pref+' ㎡',
 indirect(r)?'已含在系数差额中，不重复加总':'归入 '+a.bucket,
 ref?ref.book+' PDF 第 '+ref.page+' 页（'+(a.metric?a.metric.name+' · '+a.metric.check+' · '+a.metric.ocr:'OCR，待核')+'）\n'+a.quote:'无直接单间引文，按设计假设试算',
 '整栋类比 '+base.chapter+' · PDF 第 '+base.page+' 页\n'].join('\n')+'\n'
}
function areaBudget(b){
 const a=b.allocation
 if(!a)return ''
 if(!a.applied)return '<p class="warn">面积建议未完成 · '+esc(a.reason)+'</p>'
 const d=p.areaPlan,v=d.evidence.pages.find(z=>z.id===d.reference)
 return '<div class="planNote"><b>方案试算　'+esc(a.status)+'</b><br>'+esc(a.method)+' '+f(a.target)+' ㎡　使用 '+f(a.net)+' ㎡　折算建面 '+f(a.estimate)+' ㎡　目标差额 '+f(a.remaining)+' ㎡<br>使用系数 '+f(a.k)+' · '+esc(a.kSource)+'<br>折算差额 '+f(a.overhead)+' ㎡，其中已细分 '+f(a.shared)+' ㎡，不重复加总。'+
 '<details><summary>预算与资料来源</summary><p>'+esc([...(d.audit||[]),...(d.evidence?.vision?.errors||[])].join('。'))+'</p><p>'+esc(v.book+' · PDF 第 '+v.page+' 页 · '+d.reason)+'</p><p>'+esc(v.weights.map(([key,n])=>key+' '+n+'%').join('　'))+'</p><small>扫描识别，建议对照原页。预算按实际功能调整。类别额度供对照，修改后重新统计。</small>'+
 grid(['预算类别','参考额度','当前使用','差值'],a.buckets.map(i=>[null,i.name,f(i.target),f(i.used),f(i.delta)]))+
 grid(['功能组团','使用','单列建面','折算内含'],a.groups.map(g=>[null,g.name,f(g.net),f(g.gross),f(g.indirect)]))+'</details></div>'
}

const studio=createStudio()
function requirementPanel(p){
 if(!p.requirements)return ''
 const items=trace(p),v=progress(p)
 const table=grid(['编号','对象','要求','性质','位置','来源与继承','实际落点','状态'],items.map(t=>[null,t.id,t.subject,t.name,t.kind+' · '+t.force,t.position,(t.inherited?'继承 L'+t.inherited+' · ':'')+t.source,[t.subjectId,t.roomId,...t.edges].filter(Boolean).join(' / ')||'—',t.status]))
 const pending=v.issues.map(t=>'<p>'+esc(t.id+' '+t.issue+(t.deferred?' · 保留待核，'+t.deferred:''))+'</p>').join('')
 const log=(p.network?.reviews||[]).map(x=>'<p>'+esc('复核 '+x.round+'　新增 '+x.added.length+' 条　移除 '+x.removed.length+' 条　实际关闭 '+(x.resolved.join('、')||'无')+'　待核 '+x.remaining.length+' 项')+'</p>').join('')
 return '<details style="padding:12px;background:#eef5f1;margin:8px 0"><summary style="cursor:pointer">设计要求追踪 · '+items.length+' 条记录　'+v.issues.length+' 项待核（含组团联系）</summary><p>已记录表示保留原文要求，未强制生成房间。外设只表明位置，面积另核。</p>'+pending+log+'<div style="overflow:auto">'+table+'</div></details>'
}
function notes(p){
 const n=p.network
 if(!n)return ''
 const lines=(name,list)=>'<b>'+name+'</b>'+list.map(s=>'<p>'+esc(s)+'</p>').join('')
 const t=n.audit.topology
 const detail=t?'<p>正向连通块 '+t.components.length+'　·　组团联系待核 '+t.bridges.length+'　·　竖向服务待核 '+t.vertical.length+'</p>'+lines('表外自动补入',p.supplement?.added||[])+lines('表外要求待核',t.unresolvedNotes.map(r=>'L'+r.line+' '+r.name))+lines('各连通块',t.components.map(a=>a.join('、')))+lines('未落实到房间的组团联系',t.bridges.map(r=>r.join(' · ')))+lines('竖向服务待核',t.vertical.map(r=>r.join(' · ')))+lines('跨栋复核',t.risks.map(r=>r.join(' · '))):''
 return '<details style="padding:12px 16px;background:#f4f6f4;margin-bottom:8px"><summary style="cursor:pointer">功能分析 · '+(n.stage==='reviewed'?'已复核':'初稿')+'　'+n.clusters.filter(g=>g.role!=='distributed').length+' 个主图组团　'+n.ties.length+' 条组团联系　'+n.audit.isolated.length+' 个空间无正向联系</summary><p>'+esc(n.note||'待二次推理')+'</p>'+detail+lines('组团间联系',n.ties.map(t=>[t.from+' — '+t.to,t.type,t.reason].join(' · ')))+lines('资料集功能映射',n.roles.map(v=>[v.names.join('、'),v.role,v.reason].join(' · ')))+lines('独立与待核',n.independent.map(v=>[p.rooms.find(r=>r.id===v.id)?.name,v.reason].join(' · ')).concat(n.audit.explicitCheck,n.audit.outsideTable,n.audit.unexplained))+'</details>'
}
import {cards} from './match.mjs'
const pictures=JSON.parse(document.getElementById('pictures')?.textContent||'{}')
import {areaFields,rangeText,distribution} from './room-area.mjs'
import {view,esc,f,table,groupTable} from './views.mjs'
import {composition,compositions,roomLine} from './composition.mjs'
function layoutPicker(svg){
 const menu=$('compositionMenu')
 menu.hidden=!svg?.dataset?.composition
 if(menu.hidden){menu.open=false;return}
 const now=composition(p),keys=Object.keys(compositions)
 const mini=[[[20,15],[9,5],[31,5],[9,25],[31,25]],[[20,15],[4,15],[36,15],[11,5],[29,25]],[[20,16],[7,8],[18,4],[25,26],[35,19]]]
 $('layoutLetter').textContent='ABC'[keys.indexOf(now)]
 menu.querySelector('summary').title='构图 · '+compositions[now]
 const list=$('compositions')
 list.replaceChildren()
 for(const [i,id] of keys.entries()){
  const points=mini[i],b=document.createElement('button')
  b.dataset.layout=id;b.setAttribute('aria-pressed',String(id===now))
  b.innerHTML='<svg viewBox="0 0 40 30" aria-hidden="true"><path d="'+points.slice(1).map(pt=>'M'+points[0]+'L'+pt).join('')+(i===2?'M7 8Q10 2 18 4M25 26Q35 28 35 19':'')+'" stroke="currentColor" fill="none"/>'+points.map(([x,y],j)=>'<circle cx="'+x+'" cy="'+y+'" r="'+(j?3:4)+'" fill="'+(j?'white':'currentColor')+'" stroke="currentColor"/>').join('')+'</svg>'+'ABC'[i]+'　'+compositions[id]
  b.onclick=()=>{
   menu.open=false
   if(dirty)return say('请先保存当前编辑')
   if(now!==id)save([{composition:id}],'构图 · '+compositions[id])
  }
  list.append(b)
 }
}
import {account} from './account.mjs'
import {modify,diff} from './modify.mjs'
const $=id=>document.getElementById(id), set=(id,t)=>$(id).innerHTML=t
let advanced=false,activeRow=null
let p=JSON.parse($('initial').textContent),tab=['#list','#budget','#areas','#bubble','#source','#history'].includes(location.hash)?location.hash.slice(1):p.network?'bubble':'areas',floor=1,selected,drag,busy=false,dirty=false
let followNetwork=location.hash==="#auto"&&!p.network
const live=location.hostname==='127.0.0.1'&&location.pathname.length===38
const key='b2s:'+p.id+':'+p.version
const past=[]
if(!live)try{const d=JSON.parse(localStorage.getItem(key));if(d?.id===p.id){past.push(p);p=d}}catch{}
let editorOpen=false,timer
function say(s){
 clearTimeout(timer)
 const ok=/已保存 V|已同步至 v/.test(s)
 $('notice').textContent=ok?'':s
 if(ok){
  $('status').textContent='已同步 · V'+p.version
  if(!live)$('status').textContent='本地副本 · V'+p.version
 }else if(s&&!/断开|刷新/.test(s))timer=setTimeout(()=>$('notice').textContent='',6000)
}
function showEditor(show=true){
 editorOpen=show
 $('editor').hidden=!show
 if(!show){$('editor').classList.remove('left');return}
 const target=$('sheet').querySelector('g.selected')
 if(target)$('editor').classList.toggle('left',target.getBoundingClientRect().left>innerWidth*.53)
}
function closeMenus(except){
 for(const m of document.querySelectorAll('details.menu'))if(m!==except)m.open=false
}
document.addEventListener('click',e=>closeMenus(e.target.closest('details.menu')))
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){
  if(document.querySelector('.menu[open]'))closeMenus()
  else if(!['joint','flow'].includes(tab))showEditor(false)
 }
})

const titles={joint:'分层试排',list:'房间清单',budget:'面积预算',bubble:'功能关系图',flow:'分类流线',areas:'面积气泡图',source:'原文与依据',history:'版本记录'}
const labels={area:'面积',floor:'楼层',position:'位置',dimensions:'长宽'}
const button=(id,s,on=false)=>'<button id="'+id+'" class="'+(on?'on':'')+'">'+esc(s)+'</button>'
const input=(id,label,v)=>'<label>'+label+'<input type="number" step="any" id="'+id+'" value="'+esc(v)+'"></label>'
const grid=(head,rows)=>'<table><thead><tr>'+head.map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'+rows.map(([id,...row])=>'<tr '+(id?'data-id="'+id+'"':'')+'>'+row.map(s=>'<td>'+esc(s)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const unit=()=>p.units.find(u=>u.id===selected)||p.units.find(u=>u.floor===floor)||p.units[0]
function pick(u){selected=u.id;floor=u.floor;tab='joint';render()}
import {protocol,envelope} from './protocol.mjs'
async function api(path,body){
 const r=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
 const d=await r.json()
 if(d.protocol!==protocol)throw Error('工作台协议版本不同，请重新打开项目')
 if(!r.ok||!d.ok)throw Error((d.error?.message||'请求未完成')+(d.requestId?'　请求号 '+d.requestId:''))
 if(!body)return d.data
 if(!d.committed||d.requestId!==body.requestId||d.projectId!==body.projectId)throw Error('回执不匹配，请重新读取')
 return d.status==='replayed'?api('state'):d.data.project
}
async function save(ops,message,restore){
 if(busy)return
 busy=true
 try{
  if(live)p=await api('edit',envelope(restore?'history':'modify',{requestId:crypto.randomUUID(),projectId:p.id,version:p.version,data:restore?{restore}:{ops:ops.map(({total,count,...x})=>({...x,...total!==undefined?{a:total}:{},...count!==undefined?{n:count}:{}})),message}}))
  else{
   const q=restore?structuredClone(past.find(o=>o.version===restore)):modify(p,ops)
   delete q.delivery;q.version=p.version+1;q.changes=diff(p,q);q.message=message;q.time=new Date().toISOString()
   localStorage.setItem(key,JSON.stringify(q));past.push(p);p=q
  }
  if(selected&&unit())floor=unit().floor
  say(message+' · 已保存 V'+p.version+' · '+(p.basis==='gross'?'已选建筑面积 '+f(account(p).gross):'已选使用面积 '+f(account(p).used))+' ㎡')
  render()
 }catch(e){say(e.message);render()}finally{busy=false}
}
function download(name,text){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text]));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
async function render(){
 dirty=false
 const b=account(p),u=unit(),gross=b.basis==='gross',allocated=gross?b.gross:b.used
 selected=u?.id
 $('title').textContent=p.title
 $('title').title=p.title
 $('expandGroup').hidden=true
 palette(p,(ops,msg)=>dirty?say('请先保存当前编辑'):save(ops,msg))
 areaData=tab==='areas'&&!areaRooms&&p.network?.clusters.some(c=>c.role!=='distributed')?areaSheet(p,activeRow):null
 closeMenus()
 for(const id of ['downloads','options','zoom','legend'])set(id,'')
 document.body.dataset.view=tab
 $('status').textContent=(live?'已同步':'本地副本')+' · V'+p.version
 $('status').title=live?'修改写回项目文件':'仅保存在本浏览器，启动同步工作台后可与 Harness 联动'
 const fullSummary=[[b.heldAmount&&!allocated?'表列合计 · 待核 ㎡':gross?'已选建筑面积 ㎡':'已选使用面积 ㎡',b.heldAmount&&!allocated?f(b.heldAmount):!allocated&&b.pending.length?'待分配':f(allocated),p.rooms.length+' 项 · '+p.rooms.filter(r=>r.n==null).length+' 项间数待定'],['其中试算 ㎡',f(gross?b.selected.trialGross:b.selected.trialNet),'已计入左侧合计'],['建筑面积控制 ㎡',esc(b.limits),b.margin==null?'未给上限或不可比':'距上限 '+f(b.margin)+' ㎡'],['估算建筑面积 ㎡',f(b.estimate),(b.heldAmount?'口径待核':gross?'直接汇总':b.weighted?'按分类系数':'K '+(b.k??'未设'))+' · '+b.estimateStatus]].map(([k,v,n])=>'<div class="card"><small>'+k+'</small><b>'+v+'</b>'+n+'</div>').join('')
 const primary=['list','areas','bubble','budget','source','history']
 const geometry=advanced&&['joint','flow'].includes(tab)
 const panels=advanced?Object.keys(titles):primary
 const held=b.heldAmount&&!allocated
 const trial=gross?b.selected.trialGross:b.selected.trialNet
 const amount=held?f(b.heldAmount):!allocated&&b.pending.length?'待分配':f(allocated)
 const missing=p.rooms.filter(r=>r.n==null).length
 set('summary','<span>'+(held?'表列待核':gross?'已列建面':'已列使用面积')+' <strong>'+amount+'</strong>'+(amount==='待分配'?'':' ㎡')+(trial?'（含试算）':'')+'</span>'+(b.roomRange&&!(gross&&b.used||!gross&&b.gross)?'<span title="仅计可量化的已列房间">分项范围 '+rangeText(b.roomRange.low,b.roomRange.high,f)+' ㎡</span>':'')+'<span>'+p.rooms.length+' 项空间</span>'+(missing?'<span class="pending">'+missing+' 项间数待定</span>':'')+(b.margin!=null&&b.margin<0?'<span class="warn">超出 '+f(-b.margin)+' ㎡</span>':''))
 if(b.allocation?.applied)set('summary','<span>方案试算　使用 '+f(b.used)+' ㎡</span><span>折算建面 <strong>'+f(b.estimate)+'</strong> ㎡</span><span>'+esc(b.allocation.status)+'</span>')
 const mainTabs=['list','areas','bubble']
 set('tabs',mainTabs.map(k=>button(k,({list:'清单',areas:'面积',bubble:'关系'})[k],k===tab)).join(''))
 set('extra',panels.filter(k=>!mainTabs.includes(k)).map(k=>button(k,titles[k],k===tab)).join('')+(p.planning?'':button('mode',advanced?'收起图示':'更多图示')))
 $('more').classList.toggle('active',!mainTabs.includes(tab))
 if($('mode'))$('mode').onclick=()=>{advanced=!advanced;if(!advanced&&!primary.includes(tab))tab='budget';render()}
 for(const k of panels)$(k).onclick=()=>{followNetwork=false;editorOpen=false;say('');tab=k;history.replaceState(null,'','#'+k);render();revealActive()}
 set('floors',tab==='joint'?b.floorAreas.map((a,i)=>button('floor'+i,(i+1)+'F · '+f(a)+' ㎡',i+1===floor)).join(''):'')
 if(tab==='joint')b.floorAreas.forEach((a,i)=>$('floor'+i).onclick=()=>{floor=i+1;selected=null;render()})
 let html=''
 if(tab==='list')html=roomGrid(true)
 else if(tab==='budget')html='<div class="cards">'+fullSummary+'</div>'+worksheet(b)
 else if(tab==='source')html=cards(p.kb,pictures)+'<h2>设计说明</h2><p>'+esc(p.remarks)+'</p>'+p.refs.map(x=>'<p>'+esc([x.id,x.title,x.note].join(' · '))+'</p>').join('')+'<h2>关系依据</h2>'+p.links.map(l=>'<p>'+esc([l.from,l.flow?' → ':' — ',l.to,' · ',l.proof==='reference'?'图示类比 '+l.figure:l.proof==='brief'?'原文第 '+l.citation+' 行':l.proof==='proposal'?'方案建议':l.proof==='unmatched'?'端点待核':l.status,' · ',l.reason,' ',l.ref].join(''))+'</p>').join('')+'<h2>分散要求与候选行 · 需人工复核</h2>'+p.coverage.map(x=>'<p>'+esc(x.line+'　'+x.text+'　'+(x.rooms.join(',')||'未关联'))+'</p>').join('')+'<details><summary>查看完整任务书</summary>'+p.brief.split(/\r?\n/).map((s,i)=>'<p>'+esc((i+1)+'　'+s)+'</p>').join('')+'</details>'
 else if(tab==='history')html='<h2>版本记录</h2><div id="versions">读取中</div>'
 else if(tab==='bubble'&&p.network)html=studio.html(p,activeRow)+notes(p)+cards(p.kb,pictures)
 else if(areaData)html=areaData.svg
 else if(tab==='areas'||tab==='bubble')html='<div class="guide">选择气泡编辑数值，向右拖动圆边手柄放大，松开保存。'+(tab==='bubble'?'点击房间查看关联，悬停连线查看依据。':'')+'</div>'+(tab==='bubble'?notes(p):'')+cards(p.kb,pictures)+view(p,tab)
 else html=view(p,tab,floor)
 set('sheet',tab==='source'?requirementPanel(p)+html:tab==='bubble'?html+requirementPanel(p):html)
 if(tab==='budget'){
  $('setK').onclick=()=>save([{k:$('k').value?+$('k').value:null},{basis:$('basisType').value}],'更新面积假设')
  $('applyMeasure').onclick=()=>save([{measurements:b.floorAreas.map((v,i)=>$('meas'+i).value?{area:+$('meas'+i).value,source:$('src'+i).value}:null)}],'更新轮廓核算')
 }
 for(const el of document.querySelectorAll('[data-id]'))el.onclick=()=>{
  if(!geometry){activeRow=el.dataset.id;$('budgetRow').value=activeRow;$('budgetRow').onchange();showEditor()}
  else pick(p.units.find(v=>v.id===el.dataset.id))
 }
 for(const el of document.querySelectorAll('[data-unit]')){
  if(el.dataset.unit===selected)el.classList.add('chosen')
  el.onpointerdown=e=>{
   const v=p.units.find(v=>v.id===el.dataset.unit)
   const ratio=el.ownerSVGElement.getScreenCTM().a*(+el.dataset.k)
   drag={v,x:e.clientX,y:e.clientY,t:el.getAttribute('transform'),ratio};el.setPointerCapture(e.pointerId)
  }
  el.onpointermove=e=>{if(drag&&el.hasPointerCapture(e.pointerId)&&!drag.v.lock.position)el.setAttribute('transform',drag.t+' translate('+(e.clientX-drag.x)/drag.ratio*el.dataset.k+' '+(e.clientY-drag.y)/drag.ratio*el.dataset.k+')')}
  el.onpointercancel=()=>{drag=null;render()}
  el.onpointerup=e=>{
   if(!drag)return
   const {v,x,y,ratio}=drag;drag=null;selected=v.id
   if(Math.hypot(e.clientX-x,e.clientY-y)<3)return pick(v)
   save([{id:v.id,x:v.x+(e.clientX-x)/ratio,y:v.y+(e.clientY-y)/ratio}],'移动 '+v.name)
  }
 }
 if(!geometry){areaEditor(b);if(tab==='bubble'&&p.network)studio.bind(p,{save,render,say,showEditor});else bindDiagrams()}
 else{
 const room=p.rooms.find(r=>r.id===u?.type)
 set('editor','<h2>房间属性</h2>'+(u?'<select id="choose">'+p.units.map(v=>'<option value="'+v.id+'" '+(v.id===u.id?'selected':'')+'>'+esc(v.floor+'F · '+v.name+' / '+v.id)+'</option>').join('')+'</select><small>'+esc(room.zone)+' · '+room.n+' 间 · 整组 '+f(room.a)+' ㎡<br>'+f(u.w)+' × '+f(u.h)+' m</small><div class="pair">'+input('area','单间面积 ㎡',u.a)+input('width','宽度 m',u.w)+input('floor','楼层',u.floor)+input('count','组内数量',room.n)+'</div><div class="pair">'+Object.entries(labels).map(([k,t])=>'<label><input type="checkbox" id="lock'+k+'" '+(u.lock[k]?'checked':'')+'>锁定'+t+'</label>').join('')+'</div><label><input id="all" type="checkbox"> 对该类型全部房间生效</label><div class="bar">'+button('apply','保存修改',true)+button('toggle','全锁 / 解锁')+'</div><div id="basis"><p>'+esc([room.note,u.note].filter(Boolean).join(" / "))+'</p><small>'+esc((room.line?'第 '+room.line+' 行 · ':'')+room.source)+'</small></div>':'暂无已分配房间')+'<hr><p class="warn">'+esc(b.flags.length+b.pending.length)+' 项待核 · 见面积预算</p><div class="bar">'+button('json','项目 JSON')+button('groupsCsv','整组 CSV')+button('csv','逐间 CSV')+(['joint','bubble','areas','flow'].includes(tab)?button('svg','导出 SVG'):'')+'</div><small>拖动图块可调整位置，碰撞时自动撤回。改变数量须勾选整组。</small>')
 if(u){
  $('choose').onchange=e=>pick(p.units.find(v=>v.id===e.target.value))
  $('toggle').onclick=()=>{const v=!Object.keys(labels).every(k=>$('lock'+k).checked);for(const k in labels)$('lock'+k).checked=v;dirty=true}
  $('apply').onclick=()=>{
   const op={id:$('all').checked?u.type:u.id}
   for(const [k,v] of Object.entries({area:u.a,width:u.w,floor:u.floor,count:room.n}))if(+$(k).value!==v)op[k]=+$(k).value
   op.lock=Object.fromEntries(Object.keys(labels).map(k=>[k,$('lock'+k).checked]))
   save([op],'调整 '+u.name)
  }
 }
 }
 arrange(geometry)
 $('json').onclick=()=>download('project.json',JSON.stringify(p,null,2))
 $('groupsCsv').onclick=()=>download('room-groups.csv',groupTable(p))
 $('csv').onclick=()=>download('rooms.csv',table(p))
 $('svg')?.addEventListener('click',()=>download(tab+'.svg',tab==='bubble'&&p.network?studio.export(p,activeRow):areaData?areaSheet(p,activeRow,true).svg:view(p,tab)))
 if(tab==='history'){
  const items=live?await api('history'):[...past,p].reverse()
  if(!$('versions'))return
  set('versions',items.map(v=>'<p><b>V'+v.version+'　'+esc(v.message)+'</b>　'+esc(v.time?.slice(0,19))+'　'+(v.changes?.moved?'位移 '+v.changes.moved.length+' 间 · '+f(v.changes.areaDelta)+' ㎡':'')+' '+(v.version<p.version?button('rev'+v.version,'恢复为新稿'):'当前')+'</p>').join(''))
  for(const v of items)$('rev'+v.version)?.addEventListener('click',()=>save([],'恢复 v'+v.version,v.version))
 }
}
document.addEventListener('input',e=>{if(e.target.matches('input,select')&&!e.target.closest('#options')&&e.target.id!=='budgetRow')dirty=true})
if(live)setInterval(async()=>{
 if(busy||drag)return
 try{const next=await api('state');if(next.version!==p.version&&!busy&&!drag){if(dirty)return say('项目已更新，请刷新后再修改。');p=next;if(followNetwork&&next.network){tab='bubble';followNetwork=false}render();say('已同步至 v'+p.version)}}
 catch{say('同步服务已断开，请重新启动同步工作台')}
},1200)
render()
function worksheet(b){
 const opt=(v,t,c)=>'<option value="'+esc(v)+'" '+(v===c?'selected':'')+'>'+esc(t)+'</option>'
 const scope={net:'独立使用面积',included:'内含（不重复加）',pending:'待定口径',gross:'单列建筑面积',outdoor:'室外'}
 const ctl=b.control
 const controls='<div class="targets">'+[['目标 ㎡',f(ctl.target)],['下限 ㎡',f(ctl.minimum)],[ctl.mode==='strictMax'?'严格小于 ㎡':'上限 ㎡',f(ctl.maximum)],['允许浮动',ctl.tolerance?'±'+f(ctl.tolerance*100)+'%':'—']].map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')+'</div>'
 const rr=b.roomRange
 const totals=rr?'<div class="roomTotals"><b>可计量分项合计　'+rangeText(rr.low,rr.high,f)+' ㎡</b>　'+(rr.estimateLow!=null&&b.basis!=='gross'?'试算建面 '+rangeText(rr.estimateLow,rr.estimateHigh,f)+' ㎡':'')+'<br><small>按当前间数汇总 '+rr.priced+' 项，含 '+rr.unselected+' 项有范围、未选值。已选值合计 '+f(b.basis==='gross'?b.gross:b.used)+' ㎡。不含面积未知、内含与室外项。</small></div>':''
 return areaBudget(b)+'<h2>'+esc(b.status)+'　·　面积预算</h2>'+controls+totals+'<p>'+esc(b.notice)+'</p>'+
 '<div class="pair"><label>清单依据<select id="basisType">'+[['unknown','未明或混合'],['net','按使用面积'],['gross','按建筑面积']].map(([v,t])=>opt(v,t,b.basis)).join('')+'</select></label>'+input('k','使用系数 K（未给可留空）',p.k)+'</div>'+button('setK','更新假设')+
 '<p class="sub">清单依据仅说明原文口径。调整计入方式请使用面积编辑栏。</p>'+
 grid(['试算情景','建筑面积 ㎡','与控制值对照'],b.scenarios.map(g=>[null,g.name,f(g.value),g.status]))+
 '<p>原文总使用面积 '+f(b.declared)+'　组团目标合计 '+f(b.groupTotal)+'　其他分项 '+f(b.outsideGroups)+'　对照小计 '+f(b.scheduleTotal)+' ㎡</p><p>室外 '+f(b.outside)+'　内含 '+f(b.included)+'　单列建面 '+f(b.gross)+'　待核金额 '+f(b.pendingAmount)+' ㎡</p>'+
 '<hr><h3>分区使用面积 · ㎡</h3>'+grid(['分区','目标','已分配','余量'],b.groups.map(g=>[null,g.name,f(g.target),f(g.used),f(g.balance)]))+
 '<p>保留 '+f(b.reserve)+' ㎡ 后，使用面积上限余量 '+f(b.available)+' ㎡。已有单间下限且未锁定的房间，按下限最多可减 '+f(b.adjustable)+' ㎡。未计未知项。</p>'+
 '<details><summary>逐层外轮廓核算</summary><p>按实测或设计图输入。未给定的层留空，不用图块包围框代替。与估算相差 '+f(b.delta)+' ㎡。</p>'+
 grid(['楼层','使用面积','轮廓面积','依据'],b.floorAreas.map((v,i)=>[null,i+1,f(v),f(b.outline[i]),b.floorSources[i]]))+
 '<details><summary>录入逐层面积与出处</summary>'+b.floorAreas.map((v,i)=>'<div class="pair">'+input('meas'+i,(i+1)+'F 轮廓 ㎡',p.measurements?.[i]?.area??'')+'<label>出处<input id="src'+i+'" value="'+esc(p.measurements?.[i]?.source)+'"></label></div>').join('')+button('applyMeasure','复算并保存')+'</details></details>'+
 '<details><summary>待核清单 · '+b.issues.length+'</summary>'+b.issues.map(x=>'<p class="warn">'+esc(x)+'</p>').join('')+'</details>'+
 '<details><summary>逐项面积与原文位置</summary>'+roomGrid(false)+'</details>'
}

function roomGrid(selectable){
 const scopes={net:'独立使用',included:'内含',pending:'待定',gross:'单列建面',outdoor:'室外'}
 const head=['房间名称','间数','单间 ㎡','整组 ㎡','单间范围 ㎡','整组范围 ㎡','来源','口径','原文行','数量范围','K 下限','K 取值','楼层']
 return '<p class="sub">整组面积按当前间数计算。仅给合计时单间按均分显示，大小不一时列出各面积 × 间数。试算值可编辑，原范围保留在详情。</p><div class="roomGrid">'+grid(head,p.rooms.map(r=>{
  const us=p.units.filter(u=>u.type===r.id),v=areaFields(r,us)
  const show=(value,lo,hi)=>value==null?(lo!=null||hi!=null?rangeText(lo,hi,f):'待定'):f(value)
  return [selectable?r.id:null,r.name+(r.areaSource==='trial'?(indirect(r)?'（公摊试算）':r.proposal?'（建议）':'（试算）'):''),suggestedCount(r)?'约 '+r.n:r.n??(r.trialN?'待定（试算 '+r.trialN+'）':'待定'),v.mixed?distribution(us,f):show(v.unitArea,v.unitMin,v.unitMax),show(v.groupArea,v.groupMin,v.groupMax),
   rangeText(v.unitMin,v.unitMax,f),rangeText(v.groupMin,v.groupMax,f),
   sourceName(r),indirect(r)?'折算内含':scopes[r.scope],r.line,rangeText(r.nMin,r.nMax,f),f(r.kMin),f(r.k),r.floor??[...new Set(us.map(u=>u.floor))].join('/')]
 }))+'</div>'
}

function areaEditor(b){
 const scopes={net:'独立使用面积',included:'内含',outdoor:'室外',gross:'单列建面',pending:'口径待定'}
 set('editor','<button id="hideEdit" title="关闭" aria-label="关闭编辑">×</button><select id="budgetRow" aria-label="选择房间">'+p.rooms.map(r=>'<option value="'+r.id+'">'+esc(r.name)+'</option>').join('')+'</select>'+
 '<div class="pair"><label>实际间数<input type="number" id="actualCount" min="1" step="1" placeholder="待定"></label><label>口径<select id="scope">'+Object.entries(scopes).map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'</select></label>'+
 input('unitEdit','单间面积 ㎡','')+input('total','整组面积 ㎡','')+'</div><label id="parentLabel">母项名称<input id="parent"></label><p id="amountHint"></p>'+
 (p.planning?'<div class="pair">'+input('roomK','分项 K（可空）','')+'<label>面积来源<select id="origin"><option value="confirmed">方案确认</option><option value="trial">区间试算</option><option value="brief">原文给定</option><option value="unknown">待定</option></select></label></div>':'')+
 button('applyRow','保存',true)+'<div id="relList"></div>'+'<p id="rowNote"></p><hr><div class="bar">'+button('groupsCsv','整组 CSV')+button('csv','逐间 CSV')+button('json','项目 JSON')+(['areas','bubble'].includes(tab)?button('svg','导出 SVG'):'')+'</div>')
 const picker=$('budgetRow'),qty=$('actualCount'),one=$('unitEdit'),sum=$('total'),scope=$('scope')
 if(p.rooms.some(r=>r.id===activeRow))picker.value=activeRow
 const value=el=>el.value===''?null:Number(el.value)
 scope.onchange=()=>{$('parentLabel').hidden=scope.value!=='included'}
 picker.onchange=()=>{
  const r=p.rooms.find(x=>x.id===picker.value)
  activeRow=r.id
  const v=areaFields(r,p.units.filter(u=>u.type===r.id))
  let origin=v.unitArea==null?'sum':'one'
  qty.value=r.n??'';one.value=v.unitArea??'';sum.value=r.a??''
  if($('roomK')){$('roomK').value=r.k??'';$('origin').value=r.areaSource||'unknown'}
  qty.disabled=!!r.required||v.mixed
  one.placeholder=v.mixed?'面积不一':'待定';sum.placeholder='待定'
  scope.value=r.scope;scope.onchange();$('parent').value=r.parent||''
  const hint=()=>{
   const n=value(qty)
   $('amountHint').textContent=(r.nMin||r.nMax?'间数范围 '+rangeText(r.nMin,r.nMax,f)+'　':'')+(r.kMin?'K 下限 '+r.kMin+'　':'')+(n==null?'间数待定，不推算单间或整组。 ':v.mixed?'组内面积不同，改合计将均分。 ':'')+'单间范围 '+rangeText(v.unitMin,v.unitMax,f)+' ㎡　整组范围 '+rangeText(v.groupMin,v.groupMax,f)+' ㎡'
  }
  hint()
  $('rowNote').textContent=[r.trialN?'试算 '+r.trialN+' 间，合计 '+f(r.trialGroupArea)+' ㎡，未计入已分配':'',r.zone,r.line?'原文第 '+r.line+' 行':'',r.source,r.note].filter(Boolean).join(' · ')
  qty.parentNode.firstChild.textContent=suggestedCount(r)?'建议间数':'实际间数'
  $('rowNote').textContent=roomEvidence(r)+$('rowNote').textContent
  highlightRoom()
  const group=p.network?.clusters.find(g=>g.ids.includes(r.id)),why=p.network?.independent.find(v=>v.id===r.id)
  set('relList',tab==='bubble'?(group?'<h3>'+esc(group.name)+'</h3>':'')+(why?'<p>'+esc(why.reason)+'</p>':'')+p.links.filter(l=>[l.from,l.to].includes(r.name)).map(l=>'<p><b>'+esc(l.type+' · '+(l.from===r.name?l.to:l.from))+'</b><br>'+esc(l.proof==='reference'?'图示类比 '+l.figure:l.proof==='brief'?'原文第 '+l.citation+' 行':l.proof==='unmatched'?'端点待核':'方案建议')+' · '+esc(l.proof==='proposal'&&/^K/.test(l.ref)?'图号未通过端点核对。'+l.reason:l.reason+(l.mappingReason?' · '+l.mappingReason:''))+'</p>').join(''):'')
  const sync=()=>{
   if($('origin'))$('origin').value='confirmed'
   const n=value(qty)
   if(n>0&&Number.isInteger(n)){
    if(origin==='one')sum.value=one.value===''?'':+(one.value*n).toFixed(6)
    else one.value=sum.value===''?'':+(sum.value/n).toFixed(6)
   }
   hint()
  }
  one.oninput=()=>{origin='one';sync()};sum.oninput=()=>{origin='sum';sync()}
  qty.oninput=()=>{
   if(!qty.value){if(origin==='one')sum.value='';else one.value=''}
   else if(r.n==null&&r.unitArea!=null&&r.a!=null){hint();return}
   sync()
  }
  $('applyRow').onclick=()=>{
   const n=value(qty)
   if(n!==null&&(!Number.isInteger(n)||n<1))return say('实际间数填正整数，未知留空')
   const op={id:r.id,scope:scope.value,parent:scope.value==='included'?$('parent').value:'',groupArea:value(sum)}
   if(!v.mixed||one.value!=='')op.unitArea=value(one)
   if(n!==r.n)op.count=n
   if(p.planning){op.k=value($('roomK'));op.areaSource=op.unitArea==null&&op.groupArea==null?'unknown':$('origin').value}
   save([op],'编辑面积 · '+r.name)
  }
 }
 picker.onchange()
 picker.addEventListener('change',()=>{revealActive();showEditor()})
}

function sourceName(r){return ({trial:'试算',brief:'原文',confirmed:'已确认',unknown:'待定'})[r.areaSource]||'—'}
function highlightRoom(){
 for(const el of document.querySelectorAll('[data-room],tr[data-id]'))el.classList.toggle('selected',(el.dataset.room||el.dataset.id)===activeRow)
 for(const el of document.querySelectorAll('[data-edge]'))el.classList.toggle('selectedEdge',el.dataset.edge.split(' ').includes(activeRow))
}
function revealActive(){
 const target=document.querySelector('#sheet .selected')
 if(!target)return
 const b=target.getBoundingClientRect()
 if(b.bottom>innerHeight||b.top<0||b.left>innerWidth||b.right<0)target.scrollIntoView({block:'center',inline:'nearest'})
}
function bindDiagrams(){
 const picker=$('budgetRow')
 if(!picker)return
 for(const el of document.querySelectorAll('[data-room]')){
  const select=()=>{if(picker.value!==el.dataset.room){picker.value=el.dataset.room;picker.onchange()}showEditor()}
  el.onclick=select
  el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select();$('total').focus()}}
  const grip=el.querySelector('.grip')
  if(!grip)continue
  grip.onpointerdown=e=>{
   if(busy||drag||e.button!==0)return
   e.preventDefault();select()
   drag={id:e.pointerId,start:e.clientX,rad:+el.querySelector('.disc').getAttribute('r'),zoom:el.ownerSVGElement.getScreenCTM().a,scale:+el.dataset.scale}
   grip.setPointerCapture(e.pointerId)
  }
  grip.onpointermove=e=>{
   if(!drag||drag.id!==e.pointerId||!grip.hasPointerCapture(e.pointerId))return
   const dx=e.clientX-drag.start
   if(Math.abs(dx)<2&&!drag.moved)return
   const radius=Math.max(1,drag.rad+dx/drag.zoom)
   const area=Math.max(.5,Math.round(2*(radius/drag.scale)**2)/2)
   drag.moved=true
   const circle=el.querySelector('.disc')
   circle.setAttribute('r',Math.min(68,radius));grip.setAttribute('cx',+el.dataset.cx+Math.min(68,radius))
   $('total').value=area;$('total').oninput()
   say(p.rooms.find(r=>r.id===activeRow).name+' · 整组 '+f(area)+' ㎡，松开保存')
  }
  grip.onpointercancel=()=>{drag=null;say('已取消');render()}
  grip.onpointerup=e=>{
   if(drag?.id!==e.pointerId)return
   const changed=drag.moved;drag=null
   if(changed)$('applyRow').click()
  }
 }
}

function arrange(geometry){
 const sheet=$('sheet'),editor=$('editor'),opts=$('options')
 const add=(box,...nodes)=>{for(const node of nodes)if(node)box.append(node)}
 for(const id of ['svg','groupsCsv','csv','json']){
  const btn=$(id)
  if(btn){$('downloads').append(btn);btn.addEventListener('click',()=>closeMenus())}
 }
 if(!geometry){
  const qty=$('actualCount').parentNode,one=$('unitEdit').parentNode,sum=$('total').parentNode
  const quick=document.createElement('div')
  quick.className='quick'
  $('budgetRow').after(quick)
  add(quick,qty,one,sum)
  const details=document.createElement('details')
  details.innerHTML='<summary>面积口径与来源</summary>'
  const rest=Array.from(editor.querySelectorAll(':scope > .pair'))
  $('applyRow').before(details)
  add(details,rest[0],$('parentLabel'),$('amountHint'),rest[1])
  const refs=document.createElement('details')
  refs.innerHTML='<summary>原文与依据</summary>'
  add(refs,$('rowNote'),$('relList'))
  details.after(refs)
  editor.querySelector('hr')?.remove()
  editor.querySelector('.bar')?.remove()
  $('hideEdit').onclick=()=>showEditor(false)
  showEditor(editorOpen)
 }else editor.hidden=false
 const diagram=tab==='bubble'||tab==='areas'
 if(diagram){
  const guide=sheet.querySelector('.guide')
  if(guide){sheet.title=guide.textContent;guide.remove()}else sheet.removeAttribute('title')
  if($('studioPane')){
   const svg=$('studioPane').querySelector('svg')
   const v=svg.viewBox.baseVal
   v.y+=svg.dataset.paper?44:90;v.height-=svg.dataset.paper?80:160
   for(const t of [...svg.children])if(['rect','text','path'].includes(t.localName)&&!t.hasAttribute('data-outline'))t.style.display='none'
   const tools=sheet.querySelector('.tools')
   add($('zoom'),$('smaller'),$('normal'),$('larger'))
   $('normal').title='恢复 100%'
   add(opts,...Array.from(tools.children));tools.remove()
   const t=theme(p),L=t.lines,C=t.colors
   set('legend',['密切','一般','分离'].filter(k=>!svg.dataset.paper||svg.querySelector('[data-kind="'+k+'"]')&&(k!=='分离'||svg.classList.contains('showSep'))).map((k)=>'<span><svg width="23" height="12" viewBox="0 0 23 12" style="background:'+C.paper+'">'+(svg.dataset.composition?roomLine(t,k,'M2 6h19'):'<path d="M2 6h19" stroke="'+(k==='分离'?C.split:C.line)+'" stroke-width="'+(k==='分离'?L.apart:k==='密切'?L.strong:L.normal)+'" stroke-linecap="'+L.cap+'" stroke-dasharray="'+(k==='分离'?L.dash.join(' '):'none')+'"/>')+'</svg>'+k+'</span>').join('')||'未提出联系')
   $('legend').title=svg.dataset.mode?'浅色为组团，圆径示主次。点选房间查看依据。':'点选组团查看联系，再点展开。拖动调整位置。'
   const info=document.createElement('details')
   info.className='analysis'
   info.innerHTML='<summary>图表与依据</summary>'
   for(const el of [...sheet.children])if(el.id!=='studioPane'&&el.localName!=='style')info.append(el)
   opts.append(info)
  }else{
   const svg=sheet.querySelector('svg[data-version]')
   if(tab==='areas'&&p.network?.clusters.some(c=>c.role!=='distributed')){
    const btn=$('expandGroup');btn.hidden=false;btn.textContent=areaData?'逐间编辑':'组团总览'
    btn.onclick=()=>{areaRooms=!areaRooms;editorOpen=false;render();revealActive()}
   }
   if(areaData){
    set('legend',areaData.msg||'圆面积表示整组合计')
    for(const el of svg.querySelectorAll('[data-area-group]')){
     const group=areaData.groups.find(g=>g.id===el.dataset.areaGroup)
     el.onclick=()=>{activeRow=group.ids[0];areaRooms=true;render();revealActive();showEditor()}
     el.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();el.onclick()}}
    }
   }else if(svg&&tab==='areas'){
    const v=svg.viewBox.baseVal
    v.y+=157;v.height-=198
    svg.setAttribute('height',v.height)
    for(const t of [...svg.children]){
     if(t.localName==='text'&&(+t.getAttribute('y')<157||+t.getAttribute('y')>v.height+157))t.remove()
     if(t.localName==='rect'&&t.getAttribute('height')==='117')t.remove()
    }
    for(const t of svg.querySelectorAll('[data-room] text')){
     const value=t.textContent.replace(/ · 使用$/,'')
     t.textContent=value
     if(+t.getAttribute('font-size')>=13)t.setAttribute('font-size',Math.min(18,199/Math.max(1,[...value].reduce((sum,c)=>sum+(/^[\x00-\x7f]$/.test(c)?.57:1),0))))
    }
    set('legend','圆面积表示整组合计')
    $('legend').title='区间默认按中值试算，空心虚线表示待定。位置不表示相邻。'
   }
   for(const el of [...sheet.children])if(el!==svg&&!el.contains(svg))opts.append(el)
  }
 }else sheet.removeAttribute('title')
 if(tab==='list'){
  const info=sheet.querySelector('.sub')
  if(info){sheet.querySelector('table').title=info.textContent;info.remove()}
  const toggle=document.createElement('label')
  toggle.innerHTML='<input type="checkbox"> 显示全部列'
  const box=toggle.firstChild
  box.checked=sheet.classList.contains('wide')
  box.onchange=()=>sheet.classList.toggle('wide',box.checked)
  opts.append(toggle)
 }
 layoutPicker(tab==='bubble'&&sheet.querySelector('#studioPane svg'))
 $('viewMenu').hidden=!opts.children.length
 for(const btn of opts.querySelectorAll('button'))btn.addEventListener('click',()=>closeMenus())
 if(tab==='bubble'&&p.network)sheet.scrollTop=0
}
