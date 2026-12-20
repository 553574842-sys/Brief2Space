// Extract candidates, retaining uncertain statements as review rows.
const clean=s=>s.normalize('NFKC').replace(/(\d)[,，](?=\d{3}(?:\D|$))/g,'$1').replace(/平方米|平米|m\s*[²2]|m\^2/ig,'㎡').replace(/[～~—–至到]/g,'-')
const noRoom=/合计|总计|总面积|用地|建筑面积|人均|每人|以上|约|不小于|不大于|至少|不得|小计|不少于|每座|占地|绿地率|建筑规模|每间|用房面积/
const name=s=>s.replace(/^(?:[.、•·-]|\(\d+\)|\d{1,2}[.、)]|[A-Za-z][.、)])+/,'').replace(/[:：]$/,'')
const fmt=x=>+x.toFixed(6)
export function pairedQuantity(s,label){
 const key=label.normalize('NFKC').replace(/\(.*?\)/g,'').replace(/^([xX]|客用|辅助区?|男、女|男女)/,'')
 const t=clean(s).replace(/\s+/g,'')
 if(!key||!(t.includes(key)||label.includes('卫生间')&&t.includes('卫生间'))||/^(男|女)(?![男女])/.test(label))return null
 const m=t.match(/(?:男[、,，和与及/或]?女|左右|两侧|两组|两类)[各](?:设|有)?([一二三四五六七八九两]|\d+)(间|个房间|套)/)
 if(!m||t.split('㎡').length>2)return null
 return 2*(m[1]==='两'?2:Number(m[1])||'零一二三四五六七八九'.indexOf(m[1]))
}
function joinedTotal(n,s){
 if(!/^\d{3,}$/.test(s)||n<2)return false
 for(let i=1;i<s.length;i++)if(s[i]!=='0'&&(+s.slice(0,i))*n===+s.slice(i))return true
 return false
}
function limit(s,line){
 s=s.replace(/(\d)-{2,}(?=\d)/g,'$1-')
 if(/(?:每|单|各|首|标准)层(?:的)?建筑面积/.test(s)&&!/总建筑面积/.test(s))return
 s=s.replace(/(建筑面积[:约为]*\d+(?:\.\d+)?)�[A-Za-z]/g,'$1㎡')
 // Normalize shared trailing units while retaining the original line in source.
 s=s.replace(/(\d+(?:\.\d+)?)±(?=\d+(?:\.\d+)?㎡)/g,'$1㎡±').replace(/(\d+)㎡-(?=\d+㎡)/g,'$1-')
 const m=s.match(/(?:总建筑面积|建筑总面积|总建面|总面积|建筑面积)([^，。；\d]{0,15})(\d+(?:\.\d+)?)(?:-([0-9.]+))?(万)?㎡([^。；]{0,42})/)
 if(!m)return
 const v=+m[2]*(m[4]?10000:1),end=m[5],q=m[1]
 const pct=end.match(/(?:±|正负|上下浮动|增减不大于|浮动|允许误差|上下|误差)[^\d]{0,5}(\d+(?:\.\d+)?)%/)
 const upper=/^内/.test(end)||/不超过|不大于|不得超|上限|以内|以下|≤|<=/.test(q+end.slice(0,3))
 const lower=/不低于|不少于|≥|以上|下限/.test(q+end.slice(0,3))
 const strict=!lower&&!upper&&/小于|低于|</.test(q)
 const minimum=m[3]||lower?v:null
 const maximum=m[3]?+m[3]*(m[4]?10000:1):upper||strict?v:null
 const target=minimum==null&&maximum==null?v:null
 const delta=end.match(/(?:±|正负|上下浮动|允许浮动|增减不大于|允许误差|浮动)[^\d。；]{0,6}(\d+(?:\.\d+)?)(万)?㎡/)
 const amount=delta?Number(delta[1])*(delta[2]?10000:1):null
 const tolerance=pct?+pct[1]/100:amount&&amount<v&&!m[3]?amount/v:0
 if(amount&&(amount>=v||m[3]||pct&&Math.abs(amount-v*tolerance)>.00001))return {...makeControl({target,minimum,maximum,line,strict}),conflict:'浮动金额与边界需复核',toleranceArea:amount}
 return makeControl({target,minimum,maximum,tolerance,line,strict,reference:tolerance&&!m[3]?v:null})
}
export function scan(text,legacy){
 const rooms=[],review=[],controls=[],netTargets=[],notices=[],seen=new Set(),lines=text.split(/\r?\n/)
 let zone='未分区',limitFloors,header,ratio
 for(let i=0;i<lines.length;i++){
  const line=i+1,raw=lines[i].trim(),v=clean(raw),s=v.replace(/\s+/g,'')
  if(!s)continue
  const next=clean(lines[i+1]||'').replace(/\s+/g,'')
  const splitUnit=/\d[mM]$/.test(s)&&/^2(?!\d)/.test(next)
  const tail=splitUnit||/±$/.test(s)&&/^\d/.test(next)||/\d$/.test(s)&&/^㎡/.test(next)||/^(?:内|以内|[（(]?上下浮动|[（(]?±|[（(]?允许)/.test(next)?next:''
  const joined=clean(s+tail)
  const c=limit(joined,line)
  if(c&&tail)c.endLine=line+1
  if(c?.tolerance&&(/[\d.]+-[\d.]+㎡/.test(s)||/㎡(?:以内|内)/.test(joined)))notices.push('第'+line+'行同时涉及范围或上限与浮动，须确认适用边界，暂不自动叠加')
  const net=(s+(/(?:总使用面积|使用总面积)[:：]?$/.test(s)?next:'')).match(/(?:总使用面积|使用总面积|(?:馆舍)?建筑面积[^。；]{1,26}[,，]使用面积)[:为约]*(\d+(?:\.\d+)?)(万)?(?:㎡|�[A-Za-z])/)
  if(net)netTargets.push({line,value:+net[1]*(net[2]?10000:1)})
  if(/[�]/.test(s)&&/面积/.test(s))notices.push('第'+line+'行单位存在乱码，需核原件')
  const ratioMatch=s.match(/使用面积与建筑面积之比[^0-9]{0,8}(0\.\d+)/)
  if(ratioMatch)ratio=+ratioMatch[1]
  if(c)controls.push(c)
  const levels=s.match(/层数[^。\d]{0,10}(\d+)层以内/)
  if(levels)limitFloors=+levels[1]
  const coeff=s.match(/(?:使用面积系数|使用系数|使用面积比)[为:约=]*([.0-9]+)(%?)/)
  if(coeff)ratio=+coeff[1]/(coeff[2]?100:1)
  if(/名称|房间|用房/.test(s)&&/间数|数量/.test(s)&&/面积/.test(s)){header=/单间|每间|单个/.test(s)&&!/合计|总面积/.test(s)?'unit':'total';continue}
  if(/^(?:\(\d+\)|[一二三四五六七八九十]+、)[^\d]{1,24}(用房|空间|区|房间)$/.test(s)){zone=s.replace(/^\(\d+\)|^[一二三四五六七八九十]+、/,'');continue}
  let recognized=false
  const put=(label,n,min,max,rule='单间',certain=true)=>{
   if(!label||n!==null&&!n||!min||max<min||noRoom.test(label)||label.length>40)return false
   if(seen.has(label)){review.push([line,raw]);notices.push('第'+line+'行同名项请按分区独立核实，不直接覆盖');return false}
   rooms.push(n==null?{name:label,zone,n:null,groupMin:min,groupMax:max,a:min,line,note:raw,rule,certain}:{name:label,zone,n,min,max,a:fmt(n*min),line,note:raw,rule,certain})
   seen.add(label);recognized=true;return true
  }
  const mult=pairedQuantity(raw,raw)
  if(mult)review.push([line,'两类分别配设，数量合计 '+mult+'，请区分合计面积与单间面积'])
  if(!c)for(const part of v.replace(/(^|\s+|[。;；])(?:[xX•※#])(?=[\u3400-\u9fff])/g,';').split(/[;；]/)){
   const t=name(part.replace(/\s+/g,''))
   const m=t.match(/^([^\d。,，:;()]{1,32}):?(\d+)(?:间|个|套|座|组)?(?:[,，]?每[间个套]|[xX×*])(\d+(?:\.\d+)?)(?:-([\d.]+))?㎡/)
   const b=t.match(/^([^\d。,，:;()]{1,32}):?(\d+(?:\.\d+)?)(?:-([\d.]+))?㎡(?:\/间)?[xX×*](\d+)(?:间|个|套)?/)
   const a=t.match(/^([^\d。,，:;()]{1,32}):?(\d+(?:\.\d+)?)(?:-([\d.]+))?㎡(?:$|[，,(。])/)
   const cols=part.trim().split(/[\t|, ]+/).filter(Boolean)
   if(m&&!m[4]&&joinedTotal(+m[2],m[3])){
    notices.push('第'+line+'行疑似单价与合计连写，不能把连写数字直接当单间面积');review.push([line,raw]);continue
   }
   if(m)put(m[1],+m[2],+m[3],+(m[4]||m[3]))
   else if(b)put(b[1],+b[4],+b[2],+(b[3]||b[2]),'单间×数量')
   else if(header&&(!part.includes('|')||part.trim().replace(/^\||\|$/g,'').split('|').length===3)&&cols.length===3&&/^\d+间?$/.test(cols[1])&&/^[0-9.]+㎡?$/.test(cols[2])){
    const n=parseInt(cols[1]),unit=parseFloat(cols[2])/(header==='total'?n:1)
    put(name(cols[0]),n,unit,unit,header==='total'?'合计均摊':'表头单间',header!=='total')
   }else if(a)put(a[1],null,+a[2],+(a[3]||a[2]),'整项，数量待核',false)
  }
  if((!recognized||s.split('㎡').length>2)&&/㎡|自定|附设|分层设置|应设|包括|室外场地|须设|不少于|自理|另计|若干|酌定|自拟|按需|待定/.test(s))review.push([line,raw])
 }
 if(!rooms.length&&!controls.length)rooms.push(...legacy.rooms.map(r=>/占位/.test(r.note||'')?{...r,n:null}:r))
 const primary=controls.find(x=>/总建筑面积|建筑总面积|总建面/.test(lines[x.line-1]))||controls[0]
 return {netTargets,notices,cap:primary?primary.target:legacy.cap||null,control:primary,controls,ratio,tolerance:primary?.tolerance,limitFloors,rooms,review,ledger:legacy.ledger,
 note:'候选取区间下限，仅为草稿。请核实控制范围，逐行补全未匹配的房间和分组，合计不要再计入其子项。'}
}
// target is a reference goal; minimum and maximum are explicit constraints.
// low/high remain the comparison interval used by older workbenches.
function makeControl({target=null,minimum=null,maximum=null,tolerance=0,reference=null,line=null,strict=false}){
 for(const v of [target,minimum,maximum,reference])if(v!=null&&(!Number.isFinite(v)||v<=0))throw Error('建筑面积控制值必须为正数')
 if(!(tolerance>=0&&tolerance<1))throw Error('浮动比例须为 0 到 1 之间的小数')
 if(minimum!=null&&maximum!=null&&minimum>maximum)throw Error('建筑面积下限高于上限')
 if(target!=null&&(minimum!=null&&target<minimum||maximum!=null&&target>maximum))throw Error('建筑面积目标不在控制范围内')
 const anchor=tolerance?(reference??target??(minimum==null?maximum:maximum==null?minimum:null)):null
 const band=anchor?[fmt(anchor*(1-tolerance)),fmt(anchor*(1+tolerance))]:null
 const dual=band&&maximum!=null&&minimum==null&&target==null
 const low=dual?band[0]:minimum??band?.[0]??null
 const high=dual?band[1]:maximum??band?.[1]??null
 if(low!=null&&high!=null&&low>high)throw Error('浮动区间和明确边界不相交')
 const mode=low!=null&&high!=null?'range':low!=null?'min':high!=null?strict?'strictMax':'max':'target'
 return {target,minimum,maximum,tolerance,toleranceArea:anchor?fmt(anchor*tolerance):null,reference:anchor,mode,low,high,ceiling:dual?maximum:undefined,line,cap:target}
}
export function resolveControl(data,ex,lines,warnings){
 const c=data.control||{}
 const controls=ex.controls||[]
 const quoted=controls.find(t=>t.line===c.line)
 const main=t=>/总建筑面积|建筑总面积|总建面|馆舍建筑面积/.test(lines[t?.line-1]||'')
 const raw=main(ex.control)?ex.control:quoted||ex.control
 if(controls.length>1)warnings.push('原文有多个建面数字，复核总量与分项')
 if(raw){
  if(c.line&&c.line!==raw.line)warnings.push('原提交行号与总量不一致，按原文控制行核对')
  if((c.tolerance||data.tolerance)&&!raw.tolerance)warnings.push('原文未确认浮动比例，未采用模型浮动值')
  if(raw.minimum&&raw.maximum&&raw.tolerance)warnings.push('保留原文基础区间，另列浮动，待确认')
  const result={...raw,source:lines.slice(raw.line-1,raw.endLine??raw.line).join(' ')}
  const delta=c.toleranceArea, ratio=c.tolerance??data.tolerance
  if(raw.conflict||['target','minimum','maximum'].some(k=>c[k]!=null&&raw[k]!=null&&c[k]!==raw[k])||delta!=null&&delta!==raw.toleranceArea||ratio!=null&&Math.abs(ratio-raw.tolerance)>1e-6){
   result.review={submitted:structuredClone(c),tolerance:ratio,reason:raw.conflict||'原文与提取的控制值不同，暂按可核实原文，需复核'}
   warnings.push(result.review.reason)
  }
  if(raw.ceiling!=null&&!warnings.some(t=>t.includes('浮动')))warnings.push('上限及浮动同时出现，边界待核实')
  return result
 }
 const base=c.target??c.cap??data.cap
 let tolerance=c.tolerance??data.tolerance??(base&&c.toleranceArea?c.toleranceArea/base:0)
 const candidate=tolerance
 const cited=clean(lines.slice((c.line||1)-1,(c.line||1)+1).join('')).replace(/\s/g,'')
 const verified=base&&cited.includes(String(base))&&[...cited.matchAll(/(?:±|增减|浮动|正负|允许偏差|误差)[^\d]{0,8}([\d.]+)(㎡|%)/g)].some(m=>Math.abs((m[2]==='%'?+m[1]/100:+m[1]/base)-tolerance)<1e-6)
 if(tolerance&&lines.length>1&&!verified){
  tolerance=0;warnings.push('原文没有可核实的浮动比例，已忽略')
 }
 const cap=c.cap??data.cap??ex.cap??null
 const legacyRange=c.mode==='range'
 const minimum=c.minimum??(c.mode==='min'?c.low??cap:legacyRange&&!c.ceiling?c.low:null)??null
 const maximum=c.maximum??c.ceiling??(['max','strictMax'].includes(c.mode)?c.high??cap:legacyRange?c.high:null)??null
 const target=c.target??(minimum==null&&maximum==null&&cap?cap:null)
 if(!target&&!minimum&&!maximum&&tolerance)throw Error('需先给出建筑面积控制依据')
 return {...makeControl({target,minimum,maximum,tolerance,line:c.line,strict:c.mode==='strictMax'}),source:lines[c.line-1]||'',...(candidate!==tolerance?{review:{submitted:c,tolerance:candidate,reason:'浮动依据待核'}}:{})}
}
