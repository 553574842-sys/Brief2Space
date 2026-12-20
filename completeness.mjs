import {businessAudit} from './business.mjs'
import {sameNote} from './location.mjs'
import {serviceReview} from './support.mjs'
import {apart} from './direction.mjs'
import {sheets} from './layers.mjs'
const tower=/[A-Z甲乙丙丁][座栋楼]|\d+号楼/g
const compact=s=>s.replace(/\s/g,'')
const count=s=>/^\d+$/.test(s)?Number(s):'〇一二三四五六七八九十'.indexOf(s.replace('两','二'))
const token=/^(?:[\u4e00-\u9fa5]{0,6}(?:电梯|楼梯间|卫生间|盥洗室|门厅|走廊|走道|大厅|值班室|开水间|库房|管理室|茶水间|设备间|机房|休息室|办公室|活动室|洗衣间|储藏室|接待室|车库|教室|会议室|服务台)|绿化|[室户]外运动场地|体育运动场地|运动场地|停车场|庭院|操场|花园)$/
export function scanNotes(text){
 const rows=[],prompts=[]
 const lines=String(text||'').split(/\r?\n/)
 const towers=[...new Set(lines.flatMap(s=>compact(s).match(tower)||[]))]
 for(const [i,row] of lines.entries()){
  const line=i+1
  if(!row.trim()||row.includes('|'))continue
  for(const src of compact(row).split(/[；。！？]/)){
   if(!src||!/(?:均设|各设|每[层栋座]|另设|应设|须设|设置|建筑面积自定|面积另计|设计内容包括|包含|增设|备注|自定面积)/.test(src))continue
   const add=(name,n,zone)=>{if(!rows.some(q=>q.name===name))rows.push({line,name,n,scope:/绿化|室外|户外|场地|庭院|停车场|花园|操场/.test(name)?'outdoor':'pending',zone})}
   prompts.push([line,src.slice(0,135)])
   if(/禁止|不[设应得需宜]|无需|取消|可[按设选]|酌情|根据|视情况|如需|考虑|是否|建议|宜设|至少|不少于|最多|允许|不得|可不/.test(src))continue
   const m=src.match(/(?:每栋|每座|各栋|各座|每幢|各幢)(?:均|各)?(?:需|应|须)?(?:设置|设有|设)([一二两三四五六七八九十\d]+)(?:台|间|部|处|个)([\u4e00-\u9fa5]+)$/)
   if(m&&token.test(m[2])&&count(m[1])>0){
    const explicit=[...new Set(src.match(tower)||[])]
    for(const t of explicit.length?explicit:towers)add(t+m[2],count(m[1]),t+'公共配套')
    continue
   }
   if(/每[层栋座]|各[层栋座]/.test(src))continue
   let list=src.match(/(?:其他|其它|另设|应设|须设|增设|设置|设计内容包括)(.+)/)?.[1]
   if(!list)continue
   list=list.replace(/（[^（）]*）/g,'').replace(/(?:等)?(?:建筑|使用)?面积(?:另计|自定).*$/,'').replace(/等$/,'')
   for(const s of list.split(/[，、及和]/)){
    const a=s.match(/^([一二两三四五六七八九十\d]+)(?:台|间|部|处|个)(.+)/)
    const name=a?a[2]:s
    if(token.test(name)&&!/应|要求|包括|设有|面积|增加|设在|通往|进入|附近|增设|另设|必须|配置|不得|布置|考虑|采用|靠近|相邻/.test(name)&&(!a||count(a[1])>0))add(name,a?count(a[1]):null,'表外空间')
   }
  }
 }
 return {rows,prompts}
}
export function supplement(input){
 const {rows,prompts}=scanNotes(input.brief)
 const original=input.rooms.length,added=[],pending=[],changes=[]
 for(const r of rows){
  const t=r.name.match(tower)?.[0],base=t?r.name.slice(t.length):r.name
  const matches=input.rooms.filter(q=>{
   const name=compact(q.name)
   return sameNote(q,r)||(name===r.name||name.includes(base)&&q.line===r.line)&&(!t||name.includes(t)||!name.match(tower)&&q.zone?.includes(t))
  })
  if(!matches.length){
   if(input.rooms.some(q=>q.line===r.line&&q.name.includes(base)&&(!t||!q.name.match(tower)&&!q.zone?.match(tower)))||input.rooms.length>=200){pending.push(r);continue}
   input.rooms.push({...r,note:'表外明示 · 原文第 '+r.line+' 行，面积未定',groupArea:null})
   changes.push({field:'rooms['+(input.rooms.length-1)+']',submitted:null,saved:r.name,reason:'原文第 '+r.line+' 行表外要求'})
   added.push(r.name)
  }else{
   const q=matches[0]
   if(matches.length!==1||/[、，,和及]/.test(q.name.replace(/（.*?）/g,''))||r.n&&q.n!=null&&r.n!==q.n){pending.push(r);continue}
   if(r.n&&q.n==null&&q.unitArea==null&&q.groupArea==null&&q.a==null&&!q.nMin&&!q.nMax){
    q.n=r.n;changes.push({field:q.name+'.n',submitted:null,saved:r.n,reason:'表外明确数量 L'+r.line})
   }
  }
 }
 return {original,added,pending,prompts,changes}
}
const key=(a,b)=>[a,b].sort().join('|')
export function structure(p){
 const n=p.network,ids=new Map(p.rooms.map(r=>[r.id,r])),groups=new Map(n.clusters.flatMap(g=>g.ids.map(id=>[id,g.name])))
 const pairs=new Set(),direct=new Set(),adj=new Map(p.rooms.map(r=>[r.id,new Set()]))
 const risks=[],ambiguous=[]
 for(const l of p.links){
  const a=l.fromId,b=l.toId
  if(!ids.has(a)||!ids.has(b))continue
  if(apart(l))continue
  pairs.add(key(groups.get(a),groups.get(b)));direct.add(key(a,b))
  adj.get(a).add(b);adj.get(b).add(a)
  const x=ids.get(a),y=ids.get(b),u=x.building||x.name.match(tower)?.[0],v=y.building||y.name.match(tower)?.[0]
  if(u&&v&&u!==v)risks.push([a,b,'跨楼栋，请核实共享对象'])
  if(l.type==='密切'&&l.proof==='proposal'&&groups.get(a)!==groups.get(b))ambiguous.push([a,b,'跨组密切仅属建议，请核准强度'])
 }
 const unseen=new Set(ids.keys()),chunks=[]
 for(const id of ids.keys()){
  if(!unseen.delete(id))continue
  const queue=[id]
  for(const v of queue)for(const j of adj.get(v))if(unseen.delete(j))queue.push(j)
  chunks.push(queue)
 }
 const bridges=n.ties.filter(l=>!apart(l)&&!pairs.has(key(l.from,l.to))).map(l=>[l.from,l.to,l.reason.slice(0,58)])
 const floors=sheets(p).views.filter(v=>v.level),vertical=[]
 for(const v of floors){
  const local=v.ids.map(id=>ids.get(id))
  const hubs=local.filter(r=>/门厅|交通空间|公共走道|公共走廊|交通厅/.test(r.name)&&!/楼梯|电梯/.test(r.name))
  const lifts=local.filter(r=>/电梯|客梯|货梯/.test(r.name)&&!(/机房|电梯厅|可选|待定/.test(r.name))&&r.n>0)
  if(hubs.length===1&&lifts.length===1&&!direct.has(key(lifts[0].id,hubs[0].id)))vertical.push([lifts[0].id,hubs[0].id,v.title])
 }
 const terminal=p.rooms.filter(r=>/其他房间|其它建筑组成|待补|另行确定/.test(r.name))
 const code=chunks.sort((a,b)=>b.length-a.length).map(a=>a.map(i=>i+' '+ids.get(i).name))
 return {business:businessAudit(p),serviceReview:serviceReview(p,adj),components:code,bridges,vertical,risks,checkStrength:ambiguous,unresolvedNotes:p.supplement?.pending||[],placeholders:terminal.map(r=>r.id)}
}
export const guide='优先看 business：components 排除通用服务、交通、内含项后列出业务子网。逐块核实跨组人员协作、材料、信息交接，拒绝以公共服务或同类标签凑线。serviceOnly 是仅有公共节点的跨组联系，reasonMismatch 是理由与端点可能不符。依据不足可分块。coLocation 是活动和居住同层原文行，noiseReview 是动静待核，勿虚构楼层。再看 serviceReview，候选仅供判断，若为公共辅助空间，核对同栋同层的服务对象，可用共享表达经公共区域的间接服务，说明用途与条件。没有依据则 defer。再读 components（房间正向连通块）。逐块核实服务对象、共同使用、公共门厅及交通联系，优先补有实际用途的跨组房间边。bridges 是组团层已有理由但房间层无对应正向边的组对，选真实端点，间接共享用一般或共享，不能等同直接相邻。vertical 是同栋各层公共交通与明确电梯的待核服务关系，不跨栋。risks 与 checkStrength 复核过强、跨栋及冲突。无依据允许断开，在 note 写明未连通块和理由。不得强制全连、不得给占位项编造用途。只传增量。'


