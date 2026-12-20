import {roomScene} from './room-map.mjs'
import {matrix,matrixPanel} from './matrix.mjs'
import {initialFold} from './focus.mjs'
import {sheets,leaves} from './layers.mjs'
import {scene,paint} from './studio-graph.mjs'
import {separate} from './free.mjs'
const $=id=>document.getElementById(id)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
export function createStudio(){
 let lastComposition
 let mode="auto",key,collapse,fold,expanded=false,show=true,zoom=100,g,s,view,scroll=[0,0]
 function html(p,active){
  const next=p.composition||'radial'
  if(lastComposition&&lastComposition!==next){scroll=[0,0];zoom=100}
  lastComposition=next
  s=sheets(p)
  view=[s.all,...s.views].find(v=>v.key===key)||s.all
  key=view.key
  const total=leaves(p,view).size
  collapse??=view.ids.length>=24
  fold??=key==='all'?p.network.clusters.map((_,i)=>'G'+i):initialFold(p,view,collapse)
  const adaptive=p.network.presentation==='adaptive'
  g=adaptive&&key==='all'&&['auto','full'].includes(mode)?roomScene(p,mode==='full'):scene(p,view,fold,collapse,expanded)
  const option=(v,str,active)=>'<option value="'+esc(v)+'" '+(active?'selected':'')+'>'+esc(str)+'</option>'
  const floors=s.views.length?'<select id="sheetSelect" aria-label="楼栋与楼层">'+option('all','全楼 · '+p.rooms.length+' 项',key==='all')+s.views.filter(v=>v.family[0]===v.key).map(v=>option(v.key,v.family.length===1?v.title:v.building+v.level+'–'+(v.level+v.family.length-1)+' 层 · 重复层',v.family.includes(key))).join('')+'</select>'+(view.family?.length>1?'<select id="repeatSelect" aria-label="查看重复层">'+s.views.filter(v=>view.family.includes(v.key)).map(v=>option(v.key,v.title,v.key===key)).join('')+'</select>':''):''
  return '<style>#sheet #studioPane svg{display:block;min-width:0;width:'+zoom+'%;height:auto}#studioPane{overflow:auto;background:white}#sheet .tools{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:8px}#sheet .tools select,#sheet .tools button{width:auto;margin:0;max-width:210px;font-size:13px}#sheet .tools label{display:flex;gap:4px;align-items:center;margin:0;font-size:13px}#sheet .tools input{width:auto;margin:0}#studioPane svg:not([data-composition]) .selectedEdge path{stroke:#007d71}</style><div class="tools">'+(adaptive?'<button id="autoView">智能总览</button>':'')+floors+'<button id="primaryView">组团主图</button><button id="detailView">全部细节</button>'+
  (total?'<button id="nested">'+(collapse?'展开':'收起')+'内含项 ('+total+')</button>':'')+'<button id="foldAll">'+(g.roomMap?'组团总览':fold.length?'展开房间':'组团总览')+'</button><select id="foldOne" aria-label="折叠或展开组团">'+option('','单个组团…',true)+g.groups.map(a=>option(a.id,(!g.roomMap&&fold.includes(a.id)?'展开 ':'折叠 ')+a.name,false)).join('')+'</select><button id="pin">锁定位置</button><button id="resetLayer">重置本图</button>'+(g.secondary?'<label><input id="moreLinks" type="checkbox" '+(expanded?'checked':'')+'>次要联系 ('+g.secondary+')</label>':'')+'<label><input id="sep" type="checkbox" '+(show?'checked':'')+'>分离建议</label><button id="smaller">−</button><button id="normal">'+zoom+'%</button><button id="larger">＋</button></div>'+
  '<div class="guide">'+(g.roomMap?'浅色为功能组团，圆径示主次。':g.overview?'点击组团展开房间。主图只显示矩阵里的组团关系。':'双圈为未展开的组团。展开部分显示具体房间联系。')+'点击房间查看依据，拖动圆或标签可调整位置。'+(s.views.length&&key!=='all'?' 当前为局部，跨层联系见全楼。':'')+'</div><div id="studioPane">'+paint(g,p,show,undefined,expanded,active)+'</div>'+matrixPanel(g.mat||matrix(p))
 }
 function bind(p,{save,render,say,showEditor}){
  const pane=$('studioPane'),svg=pane.querySelector('svg'),picker=$('budgetRow')
  svg.style.width=svg.style.height=zoom+'%';pane.scrollLeft=scroll[0];pane.scrollTop=scroll[1]
  pane.onscroll=()=>{scroll=[pane.scrollLeft,pane.scrollTop]}
  const store=message=>save([{canvas:{scope:g.scope,points:g.nodes.map(({id,x,y,locked})=>({id,x,y,locked:!!locked}))}}],message)
  const switchTo=k=>{key=k;collapse=undefined;fold=undefined;scroll=[0,0];render()}
  const allRooms=()=>{mode='full';expanded=true;show=true;fold=[];collapse=false;scroll=[0,0];render()}
  const overview=()=>{mode='groups';expanded=false;show=true;switchTo('all')}
  if($('autoView'))$('autoView').onclick=()=>{mode='auto';expanded=false;show=true;switchTo('all')}
  $('primaryView').onclick=()=>{mode='groups';expanded=false;show=true;switchTo('all')}
  $('detailView').onclick=allRooms
  for(const id of ['sheetSelect','repeatSelect'])if($(id))$(id).onchange=e=>switchTo(e.target.value)
  const more=()=>{svg.classList.toggle('expanded',expanded)
   if(g.roomMap)return
   const label=svg.querySelector('text[text-anchor="end"]')
   if(label)label.textContent=g.nodes.length+' 个气泡　'+g.edges.filter(e=>e.w>0&&(expanded||!e.secondary)).length+' 条正向联系'+(show?'　'+g.edges.filter(e=>e.w<0).length+' 条分离提示':'')
  }
  more()
  if($('moreLinks'))$('moreLinks').onchange=e=>{expanded=e.target.checked;render()}
  $('sep').onchange=e=>{show=e.target.checked;render()}
  const toggle=id=>{if(g.roomMap){mode='custom';fold=[];collapse=false;expanded=true}if(g.overview){expanded=true;collapse=false}fold=fold.includes(id)?fold.filter(t=>t!==id):[...fold,id];render()}
  if($('nested'))$('nested').onclick=()=>{mode='custom';collapse=!collapse;fold=[];render()}
  $('foldOne').onchange=e=>{if(e.target.value)toggle(e.target.value)}
  $('foldAll').onclick=()=>{if(g.roomMap)return overview();fold=fold.length?[]:g.groups.map(t=>t.id);render()}
  for(const [id,inc] of [['smaller',-25],['normal',0],['larger',25]])$(id).onclick=()=>{
   zoom=inc?Math.max(50,Math.min(350,zoom+inc)):100
   svg.style.width=svg.style.height=zoom+'%';$('normal').textContent=zoom+'%'
  }
  const current=()=>g.nodes.find(n=>n.members.some(r=>r.id===picker.value))
  const button=()=>{$('pin').disabled=!current();$('pin').textContent=current()?.locked?'解锁位置':'锁定位置'}
  const select=id=>{picker.value=id;picker.onchange();button()}
  if(!current()&&g.nodes.length)select((g.hub||g.nodes[0]).members[0].id)
  button()
  picker.addEventListener('change',()=>{
   const n=current()
   if(!n&&key==='all'&&p.network.clusters.some(c=>c.role==='distributed'&&c.ids.includes(picker.value))){fold=[];collapse=false;expanded=true;return render()}
   if(!n)return switchTo(s.views.find(v=>v.level&&v.ids.includes(picker.value))?.key||'all')
   if(n.bundle)return allRooms()
   if(!n.room)return toggle(n.id)
   if(n.id!==picker.value){collapse=false;return render()}
   button()
   svg.querySelector('.selected')?.scrollIntoView({block:'nearest',inline:'nearest'})
  })
  $('pin').onclick=()=>{const n=current();if(n){n.locked=!n.locked;store((n.locked?'锁定 ':'解锁 ')+n.name)}}
  $('resetLayer').onclick=()=>{if(p.bubbleLayouts?.[g.scope]&&confirm('恢复本视图的自动布局并解除本图位置锁定？'))save([{canvas:{scope:g.scope,clear:true}}],'恢复自动布局')}
  if(g.roomMap){
   const go=$('expandGroup')
   go.hidden=false
   go.textContent=g.nodes.some(n=>n.bundle)?'全部 '+p.rooms.length+' 项':g.full?'智能总览':'组团总览'
   go.onclick=g.nodes.some(n=>n.bundle)?allRooms:g.full?$('autoView').onclick:overview
  }
  if(g.overview){
   const go=$('expandGroup')
   go.hidden=false
   go.textContent='展开'+(current()?.members.length||'')+'项'
   go.onclick=()=>{if(current())toggle(current().id)}
   svg.ondblclick=e=>{const node=e.target.closest('[data-node]');if(node)toggle(node.dataset.node)}
  }
  const els=new Map([...svg.querySelectorAll('[data-node]')].map(el=>[el.dataset.node,el]))
  for(const el of svg.querySelectorAll('[data-node],[data-band]')){
   const n=g.nodes.find(t=>t.id===el.dataset.node),group=el.dataset.band||n?.group.id
   const activate=()=>{
    if(n?.bundle)return allRooms()
    if(g.overview&&n){showEditor(false);select(n.members[0].id);render();return}
    if(n?.room){select(n.id);showEditor()}else{showEditor(false);toggle(group)}}
   el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();activate()}}
   el.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return
    e.preventDefault()
    el.setPointerCapture(e.pointerId)
    if(n?.room)select(n.members[0].id)
    const batch=!n||e.shiftKey?g.nodes.filter(q=>q.group.id===group):[n]
    const locked=batch.some(t=>t.locked),matrix=svg.getScreenCTM().inverse()
    const local=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix)
    const at=local(e)
    let dx=0,dy=0,drag=false
    el.onpointermove=u=>{
     if(u.pointerId!==e.pointerId)return
     if(!drag&&Math.hypot(u.clientX-e.clientX,u.clientY-e.clientY)<4)return
     drag=true
     if(locked)return
     const pt=local(u);dx=pt.x-at.x;dy=pt.y-at.y
     for(const q of batch)els.get(q.id).setAttribute('transform','translate('+(q.x+dx)+' '+(q.y+dy)+')')
    }
    const end=u=>{
     if(u.pointerId!==e.pointerId)return
     el.onpointermove=el.onpointercancel=el.onpointerup=el.onlostpointercapture=null
     if(u.type!=='pointerup')return render()
     if(!drag){
      if(g.overview&&u.detail>=2)return toggle(group)
      if(g.overview&&current()===n)return toggle(group)
      return activate()
     }
     if(locked)return say('含锁定位置，请先解锁。')
     for(const q of batch){q.x+=dx;q.y+=dy}
     if(!separate(g.nodes,new Set(g.nodes.filter(q=>q.locked||batch.includes(q)).map(q=>q.id)))){
      say('与锁定气泡重叠，已撤回拖动。');return render()
     }
     store(batch.length>1?'移动组团':'移动气泡')
    }
    el.onpointercancel=el.onpointerup=el.onlostpointercapture=end
   }
  }
 }
 return {html,bind,export:(p,active)=>paint(g,p,show,undefined,expanded,active)}
}
