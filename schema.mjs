import {normalizeRow} from './room-area.mjs'
import {parse} from './core.mjs'
export const round=n=>Math.round(n*1e6)/1e6
export function positive(n,what='数值',integer=false){
 if(!Number.isFinite(+n)||+n<=0||+n>1e7||integer&&!Number.isInteger(+n))throw Error(what+'须为正'+(integer?'整数':'数'))
 return +n
}
import {scan,resolveControl,pairedQuantity} from './reading.mjs'
export function extract(text){
 let legacy={rooms:[]}
 try{legacy=parse(text)}catch(e){if(!e.message.includes('多个总面积'))throw e}
 return scan(text,legacy)
}
export function parseInput(data){
 const brief=String(data.brief||''),lines=brief.split(/\r?\n/),ex=brief?extract(brief):{rooms:[],review:[]}
 const warnings=[...(ex.notices||[])],rows=data.rooms||ex.rooms
 if(!rows.length||rows.length>200)throw Error('请根据原文补全房间数组，最多200项')
 const control=resolveControl(data,ex,lines,warnings)
 const names=new Set()
 if(data.unverifiedBasis)warnings.push('面积列未标明口径且含公共交通，单列表列合计，暂不按 K 折算。请确认后逐项调整口径。')
 const rooms=rows.map((r,i)=>{
  r=normalizeRow({n:null,...r},lines[r.line-1],[],i)
  const name=String(r.name||'').trim()
  if(!name||names.has(name))throw Error('房名为空或重复，请拆分命名 '+name)
  names.add(name)
  const candidate=ex.rooms.find(x=>x.name===name)
  const line=(+r.line&&lines[r.line-1]?.trim()?+r.line:null)||candidate?.line||lines.findIndex(x=>x.includes(name))+1||+r.line||0
  const source=lines[line-1]?.trim()||''
  if(!source.includes(name))warnings.push(name+'：名称与原文未逐字对应，需核实')
  const originalN=r.n==null?null:positive(r.n,name+'数量',true)
  const pair=originalN==null?null:pairedQuantity(source,name)
  const n=pair||originalN
  if(pair)warnings.push(name+'：原文分别配设，数量 '+pair+'，原始提交 '+originalN+'，总值暂按整项，单间需复核')
  const min=r.min??(candidate?.certain?candidate.min:null),max=r.max??(candidate?.certain?candidate.max:null)
  if(min!=null&&max!=null&&+min>+max)throw Error(name+'单间区间倒置')
  if(candidate&&!candidate.certain&&candidate.min!=null&&r.a!=null&&(+r.a<candidate.min*candidate.n-1e-5||+r.a>candidate.max*candidate.n+1e-5))warnings.push(name+'：合计与原文候选不一致，核对整项和单间')
  if(r.a!=null&&!source&&brief)warnings.push(name+'：缺少原文依据')
  const scope=r.scope||'net'
  if(!['net','included','outdoor','pending','gross'].includes(scope))throw Error('面积口径错误 '+name)
  return {id:'T'+(i+1),name,n,...(data.planning?{nMin:r.nMin??null,nMax:r.nMax??null,k:r.k??null,kMin:r.kMin??null,placement:r.placement,relatedRoom:r.relatedRoom,necessity:r.necessity,requirementId:r.requirementId,areaSource:r.areaSource||((r.a!=null||r.unitArea!=null)?'brief':'unknown'),building:r.building??null,floor:r.floor??null,original:r.original,held:!!r.held}:{}),trialN:r.trialN??null,trialGroupArea:r.trialGroupArea??null,unitArea:r.unitArea??null,rangeBasis:r.rangeBasis,groupMin:r.groupMin,groupMax:r.groupMax,zone:String(r.zone||candidate?.zone||'未分区'),a:r.a==null?null:positive(r.a,name),min:min==null?null:positive(min),max:max==null?null:positive(max),originalN,required:originalN==null?null:pair||(candidate?.certain?candidate.n:null),scope,parent:r.parent||'',line:line||null,source,note:String(r.note||''),ref:String(r.ref||''),budgetId:r.budgetId}
 })
 for(const c of ex.rooms)if(!names.has(c.name)&&!(data.groups||[]).some(g=>g.name===c.name))warnings.push('原文候选未同名对应：'+c.name)
 const coverage=ex.review.map(([line,text])=>({line,text,rooms:rooms.filter(r=>r.line===line||text.includes(r.name)).map(r=>r.id)}))
 const tolerance=control.tolerance
 if(!(tolerance>=0&&tolerance<1))throw Error('浮动比例取0至1之间的小数')
 const floors=positive(data.floors??1,'楼层',true)
 if(floors>(ex.limitFloors||80))throw Error('楼层超限')
 if(rooms.reduce((a,r)=>a+r.n,0)>1500)throw Error('最多1500间')
 return {kb:data.kb,planning:!!data.planning,title:String(data.title||'空间策划'),kind:data.kind,city:data.city,remarks:data.remarks||'',refs:data.refs||[],evidence:data.evidence||[],
 brief,rooms,coverage,warnings,netTargets:ex.netTargets||[],tolerance:control.tolerance,floors,control,cap:control.cap,limitFloors:ex.limitFloors,k:data.k??ex.ratio??null,
  basis:data.basis||'unknown',ledger:data.ledger||(data.rooms?undefined:ex.ledger),groups:data.groups||[],measurements:data.measurements||[],units:[],links:[],entrances:[],serial:0}
}
