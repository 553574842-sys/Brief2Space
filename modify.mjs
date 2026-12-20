import {locationErrors} from './location.mjs'
import {canvasEdit} from "./layers.mjs"
import {planEdit,planCheck} from './planning.mjs'
import {refreshAreas,areaEdit} from './room-area.mjs'
import {parseInput,positive,round} from './schema.mjs'
import {account} from './account.mjs'
import {unit,match,initial,settle,tags,verify,route} from './constraints.mjs'
import {inspectLink} from './direction.mjs'
import {solve} from './joint.mjs'
import {normalize} from './core.mjs'
function link(p,l){
 if(!l.from||!l.to||l.from===l.to)throw Error('请指定不同关系端点')
 const endpoint=s=>p.rooms.find(r=>r.name===s)?.id||p.entrances.find(e=>e.name===s)?.id||'node:'+s
 const x={line:l.line,from:String(l.from),to:String(l.to),fromId:endpoint(l.from),toId:endpoint(l.to),reason:String(l.reason||'方案假设'),flow:String(l.flow||''),ref:String(l.ref||''),type:String(l.type||'联系'),owner:l.owner,proposed:l.proposed}
 // Legacy geometry used proposed for a direction string. Planning uses a boolean.
 if(p.planning&&typeof x.proposed==='boolean'){x.suggested=x.proposed;delete x.proposed}
 const e=inspectLink(x,{ids:new Map(p.evidence.map(r=>[r.id,r]))})
 const i=p.links.findIndex(v=>v.from===e.from&&v.to===e.to&&v.flow===e.flow&&v.owner===e.owner)
 if(i>=0)p.links[i]=e;else p.links.push(e)
}
function entrance(p,e,sides,changed){
 const u=p.units.find(u=>match(u,e.target)&&u.floor===1)
 if(!u||!e.name||!e.flow)throw Error('请先移目标房间到一层，再指定入口名称、target和flow')
 const name=String(e.name),side=e.side||'east',owner='entry:'+name
 if(p.rooms.some(r=>r.name===name))throw Error('入口和房间需不同名称')
 if(p.entrances.some(x=>x.name===name&&x.unit!==u.id))throw Error('入口已绑定其他房间')
 p.entrances=p.entrances.filter(x=>x.name!==name)
 p.links=p.links.filter(x=>x.owner!==owner)
 const avoid=e.avoid||[]
 if(!Array.isArray(avoid))throw Error('avoid 使用数组')
 p.entrances.push({id:owner,name,side,unit:u.id,flow:e.flow,avoid})
 for(const [from,to] of [['室外',name],[name,u.name]])link(p,{owner,from,to,flow:e.flow,type:'直达',reason:'方案假设 · '+side+' · '+(avoid.length?'避开'+avoid.join('、'):'独立对外')})
 for(const to of avoid)link(p,{owner,from:name,to,type:'避让',reason:e.flow+'不穿越'+to})
 sides.set(u.id,side);changed.add(u.id)
}
export function prepare(data){
 const p=parseInput(data)
 p.extents=[]
 if(p.planning){
  if(data.bounds||data.entrances?.length||data.rooms.some(r=>r.lock||r.w))throw Error('面积策划不处理尺寸、轮廓或入口，图块项目指定 planning:false')
  for(const l of data.links||[])link(p,l)
  return modify(p,[{remarks:p.remarks}])
 }
 if(data.bounds){
  if(data.bounds.length!==p.floors)throw Error('需逐层给出矩形轮廓')
  p.bounds=data.bounds.map(b=>({w:positive(b.w),h:positive(b.h)}))
 }
 for(const [i,r] of p.rooms.entries()){
  const raw=data.rooms?.[i]||{}
  if(r.n==null||!r.a||r.scope!=='net')continue
  for(let j=0;j<r.n;j++){
   const f=Array.isArray(raw.floor)?raw.floor[j%raw.floor.length]:raw.floor
   const u=unit(p,r,r.a/r.n,raw.w,f??1)
   if(raw.lock)u.lock={...raw.lock}
   p.units.push(u)
  }
 }
 let old=null
 if(data.positions?.xy){
  const model=solve(normalize(data))
  if(!model.manual)throw Error('旧版坐标无效，请复核后迁移')
  old=model.blocks.map(b=>[b.x,b.y])
 }
 initial(p,old)
 if(old)for(const u of p.units){
  const box=p.extents[u.floor-1];box.w=Math.max(box.w,u.x+u.w+1);box.h=Math.max(box.h,u.y+u.h+1)
 }
 for(const l of data.links||[])link(p,l)
 return modify(p,[{remarks:p.remarks},...(data.entrances||[]).map(entrance=>({entrance}))])
}
import {themes} from './themes.mjs'
export function modify(old,ops){
 if(!Array.isArray(ops)||!ops.length)throw Error('需要操作数组')
 const p=structuredClone(old),changed=new Set(),exact=new Set(),sides=new Map()
 for(let op of ops){
  if('composition' in op){
   if(Object.keys(op).length!==1||!['radial','axis','cluster'].includes(op.composition)||p.network?.presentation!=='adaptive')throw Error('请选择全楼房间关系图构图')
   p.composition=op.composition;continue
  }
  if('preset' in op){
   if(Object.keys(op).length!==1||!themes.some(t=>t.id===op.preset))throw Error('图纸样式无效')
   p.preset=op.preset;continue
  }
  if(op.canvas){canvasEdit(p,op.canvas);continue}
  if(p.planning&&planEdit(p,op))continue
  const type=p.rooms.find(r=>r.id===op.id||r.name===op.id)
  if(type&&type.n==null&&op.count!=null){
   const n=positive(op.count,'数量',true)
   if(n>1500)throw Error('最多1500间')
   const both=type.a!=null&&type.unitArea!=null
   if(both&&Math.abs(type.a-n*type.unitArea)>.00001&&op.total==null&&op.groupArea==null&&op.unitArea==null)throw Error('已知单间与总额不一致，请同时确认面积')
   const known=type.a??(type.unitArea!=null?round(n*type.unitArea):null)
   const {count,...rest}=op
   type.n=n;op=rest
   if(type.groupMin!=null&&type.min!=null&&Math.abs(type.min*n-type.groupMin)>.00001||type.groupMax!=null&&type.max!=null&&Math.abs(type.max*n-type.groupMax)>.00001)throw Error('实际数量与已有单间和整组上下限冲突')
   if(!['unitArea','groupArea','total','area'].some(k=>k in op))op.total=known
  }
  if(type&&op.count===null){
   if(type.required||p.units.some(u=>u.type===type.id))throw Error('已有实际房间或任务书数量要求，不能改为待定')
   if(type.rangeBasis==='group'){type.min=null;type.max=null}
   else {type.groupMin=null;type.groupMax=null}
   type.n=null;type.unitArea=null
   const {count,...rest}=op;op=rest
   if(Object.keys(op).length===1)continue
  }
  op=areaEdit(op,p)
  for(const key of Object.keys(op))if(!['k','remarks','id','group','target','entrance','link','area','width','floor','lock','x','y','count','allowOthers','rename','removeLink','note','measurements','basis','scope','parent','total'].includes(key))throw Error('未知字段 '+key)
  if('measurements'in op){p.measurements=op.measurements;continue}
  if('basis'in op){p.basis=op.basis;continue}
  if('k'in op){p.k=op.k==null?null:positive(op.k);continue}
  if('remarks'in op){p.remarks=String(op.remarks);continue}
  if(op.group&&op.rename){
   const current=p.groups.find(g=>g.name===op.group)
   if(!current||p.groups.some(g=>g!==current&&g.name===op.rename))throw Error('原分区不存在或新分区已有预算')
   const rows=p.rooms.filter(r=>r.zone===op.group)
   if(rows.length&&op.group!==op.rename&&p.rooms.some(r=>r.zone===op.rename))throw Error('不能通过改名合并两个已有房间的分区')
   if(!rows.length&&!p.rooms.some(r=>r.zone===op.rename))throw Error('目标分区未对应房间')
   for(const r of rows)r.zone=op.rename
   current.name=op.rename
   if('target'in op)current.target=positive(op.target)
   continue
  }
  if(op.group){p.groups=p.groups.filter(g=>g.name!==op.group);p.groups.push({name:op.group,target:positive(op.target)});continue}
  if(op.entrance)continue
  if((op.link||op.removeLink)&&p.network?.presentation==='adaptive'){
   const v=op.link||op.removeLink
   const room=id=>{
    const hits=p.rooms.filter(q=>q.id===id||q.name===id)
    if(hits.length!==1)throw Error('房间端点无效或歧义，请使用唯一的 T 编号或完整名称 '+id)
    return hits[0]
   }
   const a=room(v.from),b=room(v.to)
   if(a===b)throw Error('联系需两个不同房间')
   const same=l=>[a.id,b.id].includes(l.fromId)&&[a.id,b.id].includes(l.toId)
   const prev=p.links.find(same)
   if(prev?.derivedParent||prev?.proof==='brief')throw Error('保留原文及内含关系，不能作为建议覆盖')
   p.links=p.links.filter(l=>!same(l))
   if(op.link){
    link(p,{...v,from:a.name,to:b.name})
    const fresh=p.links.find(same)
    if(!fresh)throw Error('房间关系端点未保存')
    fresh.stage='modify'
    if(prev?.tieKey)fresh.tieKey=prev.tieKey
   }
   continue
  }
  if(op.link){link(p,op.link);continue}
  if(op.removeLink){p.links=p.links.filter(l=>l.owner||l.from!==op.removeLink.from||l.to!==op.removeLink.to);continue}
  const r=p.rooms.find(r=>r.id===op.id||r.name===op.id)
  let us=p.units.filter(u=>match(u,op.id))
  if('rename'in op&&(!r||!op.rename.trim()))throw Error('改名须指定类型和非空名称')
  if(r&&op.rename){
   for(const child of p.rooms)if(child.parent===r.name)child.parent=op.rename
   if(p.rooms.some(v=>v.name===op.rename))throw Error('名称重复')
   for(const e of p.links){if(e.fromId===r.id)e.from=op.rename;if(e.toId===r.id)e.to=op.rename}
   for(const u of us)u.name=op.rename
   r.name=op.rename
  }
  if(r&&op.rename&&!us.length){
   const {rename,...rest}=op
   if(Object.keys(rest).length===1)continue
   op=rest
  }
  if(r&&r.n==null){
   if(Object.keys(op).some(k=>!['id','total','area','scope','note','parent'].includes(k)))throw Error('须先确认实际间数')
   if('area'in op)r.unitArea=positive(op.area)
   if('total'in op)r.a=op.total==null?null:positive(op.total)
   if('note'in op)r.note=String(op.note)
   if(op.scope){
    if(!['net','included','gross','pending','outdoor'].includes(op.scope))throw Error('未知面积口径')
    if(op.scope==='included'&&!p.rooms.some(x=>x!==r&&x.name===(op.parent??r.parent)&&x.scope==='net'))throw Error('内含项需指定有效母项')
    r.scope=op.scope;r.parent=op.scope==='included'?(op.parent??r.parent):''
   }
   continue
  }
  if('scope' in op||'total' in op){
   if(!r)throw Error('按类型选择面积项')
   const scope=op.scope??r.scope
   if(!['net','included','gross','outdoor','pending'].includes(scope))throw Error('未知面积口径')
   if(scope==='included'&&!p.rooms.some(x=>x.name===(op.parent??r.parent)&&x!==r&&x.scope==='net'))throw Error('内含项必须指定有效的独立母项')
   const total='total'in op?(op.total==null?null:positive(op.total,'合计面积')):r.a
   if((scope!=='net'||!total)&&us.length)throw Error('此项已有实体图块，不能通过改口径移除，原稿未变')
   r.scope=scope;r.parent=scope==='included'?(op.parent??r.parent):''
   if(scope!=='net'||total==null){
    if(Object.keys(op).some(k=>!['id','scope','total','parent','note','count'].includes(k)))throw Error('无图块项不能同时编辑位置或尺寸')
    if('count'in op)r.n=positive(op.count,'数量',true)
    if('note'in op)r.note=String(op.note)
    r.a=total;continue
   }
   if(!us.length||total!==r.a||op.count!=null)op={...op,area:total/(op.count??r.n)}
   else if(Object.keys(op).every(k=>['id','scope','total','parent'].includes(k)))continue
  }
  if('note' in op){
   if(typeof op.note!=='string'||op.note.length>2000)throw Error('备注请使用2000字以内文本')
   if(r)r.note=op.note
   else if(us.length===1)us[0].note=op.note
   else throw Error('找不到要更新备注的房间')
   if(Object.keys(op).every(k=>['id','note'].includes(k)))continue
  }
  if(r&&!us.length&&op.area!=null&&r.scope==='net'){
   for(let j=0;j<r.n;j++){
    const u=unit(p,r,positive(op.area),op.width,op.floor??1)
    p.units.push(u);us.push(u);changed.add(u.id)
   }
  }
  if(!us.length&&r&&op.count!=null&&Object.keys(op).every(k=>['id','count','note'].includes(k))){
   r.n=positive(op.count,'数量',true);continue
  }
  if(!us.length)throw Error('未找到可编辑的单间或房间组 '+op.id)
  if(op.count!=null){
   const n=positive(op.count,'数量',true)
   if(!r||n>500||p.units.length+n-us.length>1500||r.required&&r.required!==n)throw Error('数量调整超限或与任务书冲突')
   for(const u of us.slice(n)){
    if(Object.values(u.lock).some(Boolean))throw Error('不可删除已锁定房间')
    p.units.splice(p.units.indexOf(u),1)
   }
   while(us.length<n){
    const o=us[0],u=unit(p,r,o.a,o.w,o.floor)
    us.push(u);p.units.push(u);changed.add(u.id)
   }
   r.n=n;us=us.slice(0,n)
  }
  for(const u of us){
   const a=op.area!=null?positive(op.area,'单间面积'):u.a,w=op.width!=null?positive(op.width,'宽度'):u.w
   const floor=op.floor!=null?positive(op.floor,'层',true):u.floor
   const x=op.x??u.x,y=op.y??u.y
   const size=a!==u.a||w!==u.w,pos=x!==u.x||y!==u.y
   if(floor>p.floors)throw Error('超过方案层数')
   if((size&&u.lock.dimensions)||(a!==u.a&&u.lock.area)||(pos&&u.lock.position)||(floor!==u.floor&&u.lock.floor))throw Error(u.id+' 已锁定，未修改')
   if(op.lock)for(const [k,v] of Object.entries(op.lock)){
    if(!tags.includes(k)||typeof v!=='boolean')throw Error('锁定项无效')
    u.lock[k]=v
   }
   if(pos||op.x!=null||op.y!=null)exact.add(u.id)
   if(size||pos||floor!==u.floor)changed.add(u.id)
   if(op.width!=null&&changed.has(u.id))u.exactSize=true
   Object.assign(u,{x,y,a,w,h:a/w,floor})
  }
 }
 if(ops.every(o=>'preset' in o||'composition' in o))return p
 if(p.rooms.reduce((s,r)=>s+r.n,0)>1500)throw Error('最多1500间')
 for(const op of ops)if(op.entrance)entrance(p,op.entrance,sides,changed)
 for(const r of p.rooms){
  const us=p.units.filter(u=>u.type===r.id)
  if(us.length)r.a=round(us.reduce((s,u)=>s+u.a,0))
 }
 refreshAreas(p)
 if(p.planning){planCheck(p);account(p);return p}
 settle(p,changed,exact,sides,ops.some(o=>o.allowOthers===true))
 const errors=verify(p)
 if(errors.length)throw Error(errors.join('，'))
 account(p)
 return p
}
export function check(p){
 const b=account(p)
 return {budget:b,errors:[...verify(p),...locationErrors(p)],routes:p.entrances.map(e=>({name:e.name,unit:e.unit,side:e.side,avoid:e.avoid,...route(p.units.find(u=>u.id===e.unit),e.side,p.units),note:'仅矩形直线避障，未验证门、走道、交通及疏散'}))}
}
export function diff(a,b){
 const moved=[],resized=[],locks=[],added=[],removed=[]
 for(const u of b.units){
  const v=a.units.find(v=>v.id===u.id)
  if(!v){added.push(u.id);continue}
  if(v.floor!==u.floor||v.x!==u.x||v.y!==u.y)moved.push(u.id)
  if(u.a!==v.a||u.w!==v.w)resized.push(u.id)
  if(JSON.stringify(v.lock)!==JSON.stringify(u.lock))locks.push(u.id)
 }
 for(const u of a.units)if(!b.units.some(v=>v.id===u.id))removed.push(u.id)
 const before=account(a),after=account(b)
 const notes=[...b.rooms,...b.units].filter(r=>r.note!==[...a.rooms,...a.units].find(v=>v.id===r.id)?.note).map(r=>r.id)
 return {moved,resized,locks,added,removed,notes,budgetChanged:JSON.stringify(before)!==JSON.stringify(after),areaDelta:round(after.used-before.used),floorDelta:after.floorAreas.map((v,i)=>round(v-before.floorAreas[i])),linksDelta:b.links.length-a.links.length}
}

