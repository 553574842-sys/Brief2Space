// One transport for native Harness calls and the local workbench. No stringified payloads.
export const protocol='brief2space/1'
const str={type:'string'},num={type:'number'},int={type:'integer'},bool={type:'boolean'}
const nullable=x=>({...x,type:[x.type,'null']}),opt=nullable(num)
const obj=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false})
const list=items=>({type:'array',items})
const choice=(...values)=>({type:'string',enum:values})
const scope=choice('net','included','outdoor','gross','pending'),basis=choice('net','gross','unknown')
const lock=obj({position:bool,dimensions:bool,floor:bool,area:bool})
const link=obj({from:str,to:str,line:nullable(int),type:str,flow:str,reason:str,ref:str,proposed:bool},['from','to'])
const entrance=obj({name:str,target:str,side:choice('north','south','west','east'),flow:str,avoid:list(str)},['name','target','flow'])
const measurements=list(nullable(obj({area:num,source:str},['area','source'])))
const control=obj({target:opt,minimum:opt,maximum:opt,reference:opt,toleranceArea:opt,mode:choice('target','range','max','min','strictMax'),line:int,low:opt,high:opt,ceiling:opt,tolerance:{...num,description:"小数，5% 填 0.05"},cap:opt})
const amounts={unitArea:{...opt,description:'单间面积㎡，同类同面积时填写'},groupArea:{...opt,description:'该类整组合计㎡，未知填 null。已知单间可省略，由程序乘间数'}}
const place={building:{...nullable(str),description:'原文楼栋，如 A座。竖向设施也需独立填写，未知留空'},placement:choice('inside','outside','unspecified'),relatedRoom:str,necessity:choice('required','optional','suggested')}
const reqFields=list(obj({line:int,subject:str,name:str,kind:choice('空间','设施','功能','兼用','关系','复核','说明','条件'),position:choice('内部','外部','未指定'),force:choice('明确','可选','待核'),relation:choice('邻近','分离')},['line','name','kind']))
const room=obj({...amounts,...place,nMin:nullable(int),nMax:nullable(int),k:opt,kMin:opt,areaSource:choice("brief","trial","confirmed","unknown"),trialN:{...nullable(int),description:'仅试算或占位的间数，实际 n 须为 null，不计入已分配'},trialGroupArea:opt,unitMin:{...opt,description:'每一间的下限㎡'},unitMax:{...opt,description:'每一间的上限㎡'},groupMin:{...opt,description:'整组下限㎡，仅给整组范围时填写'},groupMax:{...opt,description:'整组上限㎡'},rangeBasis:choice('unit','group'),id:{...str,description:'首次可省略，补交旧房间取 open 给出的 ID'},name:str,zone:str,n:{...nullable(int),description:'实际间数，原文未定填 null，不用 1 占位。仅原文明确“男女各一间”才填2，仅名称男女不代表数量'},a:{...opt,description:'旧版 groupArea 别名'},scope,parent:str,line:nullable(int),min:{...opt,description:'旧版单间下限'},max:{...opt,description:'旧版单间上限'},note:str,ref:str,budgetId:str,w:num,floor:{type:['integer','array','null'],items:int},lock},['name'])
const project=obj({requirements:reqFields,planning:bool,selection:choice("low","mid","none"),exclusions:list(obj({source:str,index:int,reason:str},['source','index','reason'])),title:str,kind:str,city:str,brief:{...str,description:'仅无 brief.txt 时传逐字原文，有源文件请省略。概述填 remarks'},cap:opt,control,tolerance:num,basis,k:opt,floors:int,rooms:list(room),groups:list(obj({name:str,target:num},['name','target'])),bounds:list(obj({w:num,h:num},['w','h'])),measurements:{...measurements,description:'只接收已知的逐层建筑外轮廓实测值，未给时省略，不填房间合计'},links:list(link),entrances:list(entrance),refs:list(obj({id:str,title:str,note:str,status:str,url:str},['id'])),remarks:str},['rooms'])
import {themes} from './themes.mjs'
const operation=obj({composition:choice('radial','axis','cluster'),preset:choice(...themes.map(t=>t.id)),...amounts,...place,canvas:obj({scope:str,clear:bool,points:list(obj({id:str,x:num,y:num,locked:bool},['id','x','y','locked']))},['scope']),nMin:nullable(int),nMax:nullable(int),kMin:opt,areaSource:choice("brief","trial","confirmed","unknown"),id:str,n:nullable(int),a:opt,width:num,floor:int,lock,x:num,y:num,allowOthers:bool,rename:str,note:str,scope,parent:str,k:opt,basis,group:str,target:num,link,entrance,removeLink:obj({from:str,to:str},['from','to']),measurements,remarks:str,area:{...num,description:'只改单间或指定各单间时使用'},count:nullable(int),total:opt})
const pair=obj({from:str,to:str},['from','to'])
const designLink=obj({emphasis:{...choice('primary','detail'),description:'primary 只给决定空间组织的少数主联系；一般服务、间接或条件性联系用 detail，完整图都保留'},from:str,to:str,type:str,reason:str,line:nullable(int),ref:str},['from','to','type','reason'])
const grouping={...list(obj({name:str,ids:list(str),role:choice('primary','support','distributed','independent','pending'),targets:list(str),basis:{...str,description:'该组为何需要独立组织，简述共同使用者或外部接口'}},['name','ids'])),description:'同一层级的功能分区。review 可选，仅重分时连同完整 ties 一起提交全量 clusters'}
const net={roles:list(obj({role:str,ids:list(str),reason:str},['role','ids','reason'])),ties:{...list(obj({...designLink.properties,anchors:{...list(str),description:'密切的具体跨组房间编号，恰好两个 T 编号'},dependency:{...str,description:'密切依据用 原文、专用接口 或 持续交接'},distanceCost:{...str,description:'仅密切需要。拉开距离会妨碍谁执行哪项具体操作'},type:{...str,description:'主图按实际空间依赖选择密切、一般、分离。密切需原文靠近要求或有房间端点和距离代价的直接依赖。'}},['from','to','type','reason'])),description:'组团主图唯一连线输入，from/to 用组团全名。仅列有空间依据的无向关系，空白不连。'},links:list(designLink)}
const mapping={ids:list(str),mode:choice('direct','via','apart','none','pending'),why:str}
const need=obj({...mapping,actor:str,activity:str},['actor','activity','ids','mode','why'])
export const payloads={
 needs:obj({items:list(need)},['items']),
 network:obj({...net,clusters:grouping},['clusters','ties','links']),
 review:obj({...net,decisions:list(obj({group:str,action:choice('connect','merge','distribute','keep','defer'),target:str,reason:str},['group','action','reason'])),clusters:grouping,addNeeds:list(need),remap:list(obj({...mapping,id:str},['id','ids','mode','why'])),sourceReview:str,defer:list(obj({id:str,reason:str},["id","reason"])),local:bool,removeTies:list(pair),remove:list(pair),independent:list(obj({id:str,reason:str},['id','reason'])),note:str},['note']),
 requirements:obj({text:str,items:reqFields}),parse:obj({text:str}),build:project,open:obj({room:str}),validate:obj({}),
 modify:obj({ops:list(operation),message:str,preview:bool},['ops']),
 history:obj({restore:int,compare:int}),state:obj({}),
 resume:obj({source:str},['source']),receipt:obj({source:str,offset:int}),
 evidence:obj({text:str,section:str,buildingType:str,buildingCategory:str,functions:list(str)},['text']),lookup:obj({kind:str,city:str,room:str,code:str},['kind'])
}
export function schema(action){
 const writes=['build','modify','resume','needs','network','review'].includes(action)
 return obj({protocol:choice(protocol),action:choice(action),requestId:{...str,description:'写入唯一编号，原样重试用相同编号，内容变化须换编号'},projectId:str,version:int,data:payloads[action]},
 writes?['requestId','data',...action==='build'?[]:['projectId','version']]:[])
}
export function fail(code,message,field){
 throw Object.assign(new Error(message),{code,field})
}
export function checkShape(value,shape,path='request'){
 const types=[shape.type].flat()
 const t=value===null?'null':Array.isArray(value)?'array':typeof value
 if(!(types.includes(t)||t==='number'&&types.includes('integer')&&Number.isSafeInteger(value))||t==='number'&&!Number.isFinite(value))
  fail('FORMAT',path+' 类型应为 '+types.join(' / '),path)
 if(shape.enum&&!shape.enum.includes(value))fail('FORMAT',path+' 应为 '+shape.enum.join('/'),path)
 if(t==='array')value.forEach((v,i)=>checkShape(v,shape.items,path+'['+i+']'))
 if(t==='object'){
  for(const key of shape.required||[])if(!Object.hasOwn(value,key))fail('MISSING',path+'.'+key+' 缺失',path+'.'+key)
  for(const [key,v] of Object.entries(value)){
   if(!Object.hasOwn(shape.properties,key))fail('UNKNOWN',path+'.'+key+' 未定义，整笔未提交',path+'.'+key)
   checkShape(v,shape.properties[key],path+'.'+key)
  }
 }
}
export function envelope(action,args){
 return {protocol,action,data:{},...args}
}
export function response(req,status,data=null,p=null,error=null){
 return {protocol,action:req.action,requestId:req.requestId??null,projectId:p?.id??null,version:p?.version??null,
  ok:!error,status,committed:['saved','replayed'].includes(status),error,data}
}
export function validateRequest(req){
 if(!Object.hasOwn(payloads,req.action))fail('FORMAT','未知操作','action')
 checkShape(req,schema(req.action))
 if(req.requestId!==undefined&&!/^[\p{L}\p{N}_.-]{1,100}$/u.test(req.requestId))fail('FORMAT','requestId 需为 1–100 位文字、数字、点、_ 或 -','requestId')
 if(req.action==='history'&&req.data.restore!=null){
  if(req.data.compare!=null||!req.version||!req.projectId||!req.requestId)fail('MISSING','恢复需 requestId、projectId、version，且不能同时比较')
 }
 if(req.action==='build')req.data.rooms.forEach((r,i)=>{
  if(!['a','groupArea','unitArea'].some(k=>Object.hasOwn(r,k)))fail('MISSING','请填写 unitArea 或 groupArea，未知时填 groupArea:null','request.data.rooms['+i+'].groupArea')
 })
 if(req.action==='build'&&!req.data.rooms.length)fail('MISSING','必须逐项提交完整 rooms，不能只写 remarks','data.rooms')
}
export function canonicalOps(ops){
 return ops.map((source,i)=>{
  const op={...source},at='data.ops['+i+']'
  const reject=msg=>fail('FORMAT',at+' '+msg,at)
  for(const [key,dst] of [['n','count'],['a','total']])if(key in op){
   if(dst in op)reject('不能同时提交 '+key+' 和 '+dst)
   op[dst]=op[key];delete op[key]
  }
  if('group'in op&&'rename'in op){
   if(!op.group||!op.rename.trim()||Object.keys(op).some(k=>!['group','rename','target'].includes(k)))reject('预算分区改名使用 group、rename 及可选的 target')
   return op
  }
  if(op.id&&'k'in op)return op
  for(const key of ['k','basis','measurements','preset','composition','canvas','group','link','removeLink','entrance','remarks'])if(key in op){
   if(Object.keys(op).length!==(key==='group'?2:1)||key==='group'&&(!op.group||!('target'in op)))reject('请将 '+key+' 与其他操作拆成两项')
   return op
  }
  if(!op.id||Object.keys(op).length<2||'target'in op)reject('须指定有效房间 id 和修改内容')
  if(op.count!=null&&(op.count<1||op.count>1500))reject('间数须为 1 至 1500')
  if('area'in op&&('total'in op||'scope'in op))reject('不能同时传单间与合计或口径')
  if(op.parent&&op.scope!=='included')reject('仅内含项可指定母项')
  if('parent'in op&&!('scope'in op))reject('请同时指定内含口径')
  return op
 })
}
