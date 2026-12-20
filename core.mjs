import {extractLedger,draft,budget} from './budget.mjs'
export const num=(n,d=2)=>Number(n.toFixed(d))
export const sum=rs=>num(rs.reduce((a,r)=>a+r.a,0),6)
const clean=(s,max=120)=>String(s??'').replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,max)
const positive=(n,max=1e7)=>Number.isFinite(+n)&&+n>0&&+n<=max
const url=s=>/^https?:\/\/[^\s]+$/i.test(s)?s:''
export function normalize(p){
 if(!p||!Array.isArray(p.rooms)||p.rooms.length>200||!p.rooms.length)throw Error('需要 1 至 200 行房间数据。')
 const rooms=p.rooms.map((r,i)=>{
  if(!clean(r.name)||!positive(r.n,500)||!Number.isInteger(+r.n)||!positive(r.a)||r.a/r.n<0.01)throw Error('第 '+(i+1)+' 行需要名称、整数数量与正数合计面积。')
  let a=+r.a,n=+r.n,w=positive(r.w)?+r.w:num(Math.sqrt(a/n),2)
  if(w<0.01||a/n/w<0.01||w>10000||a/n/w>10000)throw Error('请检查 '+r.name+' 的长宽。')
  return {name:clean(r.name,50),n,a,w,zone:clean(r.zone,30)||'未分区',note:clean(r.note,500)||'待核对来源，按数量等分。',ref:clean(r.ref,300),base:positive(r.base)?+r.base:a,original:positive(r.original)?+r.original:n}
 })
 if(rooms.reduce((s,r)=>s+r.n,0)>1500)throw Error('单次最多 1500 个图块，请按楼层或分区拆分。')
 const refs=(Array.isArray(p.refs)?p.refs:[]).slice(0,150).map(e=>({id:clean(e.id,30),title:clean(e.title),url:url(clean(e.url,1300)),note:clean(e.note,800),status:['任务书','排除','参考','本地摘录','待核实'].includes(e.status)?e.status:'待核实'}))
 const links=(Array.isArray(p.links)?p.links:[]).slice(0,150).map(e=>({from:clean(e.from,40),to:clean(e.to,40),type:clean(e.type,16)||'联系',reason:clean(e.reason,280),ref:clean(e.ref,300),flow:clean(e.flow,24),proposed:clean(e.proposed,24),originalReason:clean(e.originalReason,280),originalType:clean(e.originalType,16)})).filter(e=>e.from&&e.to&&e.reason)
 const out={title:clean(p.title)||'未命名方案',city:clean(p.city,30),kind:clean(p.kind,40),cap:positive(p.cap)?+p.cap:0,remarks:clean(p.remarks,1300),rooms,links,refs}
 if(p.ledger?.groups?.length){out.ledger=structuredClone(p.ledger);rooms.forEach((r,i)=>{if(p.rooms[i].budgetId)r.budgetId=clean(p.rooms[i].budgetId,20)})}
 if(p.positions?.xy)out.positions=structuredClone(p.positions)
 return out
}
export function split(p,i,count,area){
 const r=p.rooms[i],left=num(r.a-count*area,6)
 if(!Number.isInteger(count)||count<1||count>=r.n||!positive(area)||left<=0)throw Error('请给第二组留出至少一个图块和正数面积。')
 const sub=(tag,n,a)=>({...r,name:r.name+' '+tag,n,a,w:0,original:n,base:a,note:'试分 '+r.n+' 个共 '+r.a+' ㎡，A 组 '+count+' × '+area+' ㎡，余量归 B 组。原记录 '+r.note})
 const copy=structuredClone(p)
 copy.rooms.splice(i,1,sub('A',count,num(count*area,6)),sub('B',r.n-count,left))
 return normalize(copy)
}
export function queries(p,r){
 const k=[p.city,p.kind].filter(Boolean).join(' '),name=r?.name||''
 return [...new Set([k+' 建筑设计 标准 现行 废止 site:gov.cn',k+' '+name+' 使用面积 功能布置 设计标准 site:gov.cn',p.kind+' '+name+' 家具布置 尺寸 设计规范 条文'].map(x=>x.trim()))]
}
export function parse(text){
 const ledger=extractLedger(text)
 if(ledger&&ledger.groups.some(g=>g.children.length||g.ideal||g.scope!=='inside')){
  const r={title:text.split(/\r?\n/)[0].trim().slice(0,50),city:'',kind:'',cap:ledger.limit,ledger,rooms:draft(ledger),skipped:ledger.notes,refs:[{id:'T',title:'当前任务书',status:'任务书',note:'按组团及子项解析。单元试分和未标面积项需复核。'}]}
  if(r.rooms.length){
   const b=budget(r)
   r.account={scenarios:b.scenarios,outdoor:b.outdoor,pending:b.pending,explanation:'父项只计一次，未分配余额仍占预算；其他项按待核处理，必须核对原文。'}
   return r
  }
 }
 const source=text.replace(/，/g,',').replace(/平方米|平米|m\s*[²2](?!\d)|㎡/gi,'㎡').split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
 const lines=[]
 let stacked=false
 for(let j=0;j<source.length;j++){
  if(/^(名称|用房名称|房间名称)$/.test(source[j])&&/^(数量|间数)$/.test(source[j+1])&&/面积/.test(source[j+2])){
   stacked=true;lines.push(source.slice(j,j+3).join(' '));j+=2;continue
  }
  if(stacked&&!/【第\d+页】/.test(source[j])&&/^\d+$/.test(source[j+1])&&/^\d+(?:\.\d+)?\s*㎡?$/.test(source[j+2])){
   lines.push(source.slice(j,j+3).join(' '));j+=2;continue
  }
  lines.push(source[j])
 }
 const rooms=[],skipped=[];let cap=0,title='',city='',kind='',mode='',page=''
 for(let s of lines){
  if(/^【第\d+页】/.test(s)){page=s;continue}
  let m=s.match(/^(项目名称|项目|题目|城市|地点|类型|建筑类型)\s*[:：]\s*(.+)/)
  if(m){if(/城市|地点/.test(m[1]))city=m[2];else if(/类型/.test(m[1]))kind=m[2];else title=m[2];continue}
  m=s.match(/(?:总建筑面积|^总面积)[^0-9]{0,12}(\d+(?:\.\d+)?)/)
  if(m){if(cap&&+m[1]!==cap)throw Error('检测到多个总面积，请分开导入不同题目。');cap=+m[1];continue}
  if(/名称|房间|用房/.test(s)&&/间数|数量/.test(s)&&/面积/.test(s)){mode=/单间|单个|每间/.test(s)&&!/合计|总面积/.test(s)?'unit':'total';continue}
  let name,n,a,method
  const t=s.replace(/^[|]|[|]$/g,'').replace(/(\d)\s+㎡/g,'$1㎡').trim()
  m=t.match(/^(.{1,46}?)\s*[,|\s]*?(\d+)\s*(?:间|个|套|室)?\s*(?:[x×*]|每间|[,|\s]+每间)\s*(\d+\.?\d*)\s*㎡?(?:\/间)?$/i)
  if(m){name=m[1];n=+m[2];a=n*+m[3];method='单间面积乘数量'}
  else if((m=t.match(/^(.{1,46}?)\s*(?:[,|\s]+|(?=\d+间))(\d+)\s*(?:间|个|套)?(?:[,|\s]+|合计|共计|共|总面积)+\s*(\d+\.?\d*)\s*㎡?$/))){
   name=m[1];n=+m[2];a=+m[3];let unit=mode==='unit'&&!/共|合计|总面积/.test(t);if(unit)a*=n;method=unit?'表头为单间面积，乘数量':'末列按合计读取，请复核'
  }else if((m=t.match(/^([^\d，,|。]{1,28}?)\s*(?:[：:]|约|\s)\s*(\d+\.?\d*)\s*㎡$/))){name=m[1];n=1;a=+m[2];method='未给数量，整体占位'}
  if(!name||!n||!a||/总计|合计|小计|占地|用地|计容|建筑面积|红线|地下室面积|[~～—-]$/.test(name.trim())||/^[\d.]+$/.test(name)){skipped.push(page+s);continue}
  rooms.push({name:name.trim(),n,a:num(a,6),zone:'导入',ref:'T',note:page+s+' · '+method})
 }
 return {title,city,kind,cap,rooms,skipped,refs:[{id:'T',title:'本次导入的任务书',note:'仅提取识别出的数字行，逐行查看原文并复核。',status:'任务书'}]}
}
// A student-supplied relative weight is per block, never a code requirement.
export function allocate(title,cap,reserve,rows){
 if(!positive(cap)||!(reserve>=0&&reserve<cap))throw Error('总量应为正数，预留量应小于总量。')
 if(!rows.length||rows.some(r=>!r.name||!Number.isInteger(r.n)||r.n<=0||!positive(r.weight)))throw Error('每行填入空间名、整数数量、每块权重，三项以空格分开。')
 const pool=num(cap-reserve,6),total=rows.reduce((s,r)=>s+r.n*r.weight,0)
 let used=0
 const rooms=rows.map(({name,n,weight},j)=>{
  const a=num(j===rows.length-1?pool-used:pool*n*weight/total,6)
  used+=a
  return {name,n,a,zone:'权重试分',ref:'H',note:'用户假设 · 可分配 '+pool+' ㎡ × '+n+' 块 × 每块权重 '+weight+' ÷ 总权重 '+total+'。'}
 })
 return normalize({title,cap,rooms,remarks:'按输入权重试分，预留 '+reserve+' ㎡。总量、权重和预留均由用户输入，修改后请重新核算。',refs:[{id:'H',title:'用户给定权重',status:'待核实',note:'按相对大小分配，未计入具体建筑类型的设计指标。'}]})
}
export function csv(p){
 const cell=x=>'"'+(/^[\s]*[=+\-@]/.test(String(x))?"'":'')+String(x).replace(/"/g,'""')+'"'
 return '\uFEFF'+[['分区','名称','数量','合计㎡','均摊㎡','宽m','深m','原始合计㎡','原始数量','来源','原始依据或假设','尺寸性质'],...p.rooms.map(r=>[r.zone,r.name,r.n,r.a,num(r.a/r.n,6),r.w,num(r.a/r.n/r.w,6),r.base,r.original,r.ref,r.note,'几何试排'])].map(l=>l.map(cell).join(',')).join('\r\n')
}
