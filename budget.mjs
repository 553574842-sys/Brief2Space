// Amounts in square metres. Parent targets are counted once; lines remain traceable.
const round=n=>Math.round(n*1e6)/1e6
const add=(rows,f)=>round(rows.reduce((s,x)=>s+f(x),0))
const norm=x=>String(x||'').normalize('NFKC').replace(/[\s()（）·、，:：\-]/g,'').replace(/(组团|单元|区域|区|组|楼层|用房|室内|功能|部分|类|合计|空间)+$/,'')
const amount='(\\d+(?:\\.\\d+)?)\\s*㎡'
const clean=s=>s.replace(/^[\s（(一二三四五六七八九十0-9.）)、]+[.、)）]\s*/,'').replace(/^(?:其中|含|包括|设有|设置|设|有|由|共计|及|和|与)/,'').replace(/(?:建筑面积|使用面积|面积|共计|合计|为|共|约|[:：])+\s*$/,'').trim()
export function options(total,ideal){
 if(!(total>0&&ideal>0))return []
 const n=Math.max(1,Math.floor(total/ideal))
 const choices=[n,n+1].filter(x=>x<=500).map(count=>({count,unit:round(total/count),allocated:total,remaining:0,offset:round(Math.abs(total/count-ideal))}))
 if(n<=500&&n*ideal<total)choices.push({count:n,unit:ideal,allocated:round(n*ideal),remaining:round(total-n*ideal),offset:0})
 return choices.sort((a,b)=>a.remaining-b.remaining||a.offset-b.offset)
}
export function extractLedger(input){
 const s=input.replace(/平方米|平米|m\s*[²2](?!\d)|㎡/gi,'㎡').replace(/[＜]/g,'<').replace(/&lt;/g,'<').replace(/[ \t]+/g,' ')
 const cap=s.match(/(?:总建筑面积|建筑总面积|总面积)[^0-9\n]{0,20}(\d+(?:\.\d+)?)\s*㎡?/)
 if(!cap)return null
 const limit=+cap[1],strict=/(?:<(?![=])|(?<!不)小于|低于|不足)/.test(cap[0])
 const body=s.slice(cap.index+cap[0].length).split(/(?:^|\n)\s*[一二三四五六七八九十]+、(?:设计成果|图纸|进度|参考|提交)/m)[0]
 const inclusive=/交通[^。\n]{0,10}(?:已含|包含|计入|已包括)|(?:包含|已含)[^。\n]{0,8}交通/.test(s)
 const source=body.replace(/(?:^|[\n；;。])\s*(?:其他|其它|另列|另计|附属设备)\s*[:：]/g,'\n#pending\n').replace(/(?:^|[\n；;。])\s*室外(?:场地|部分)?\s*[:：]/g,'\n#outside\n')
 const groups=[],notes=[]
 let group=null,scope='inside'
 const tokens=source.split(/([、，,；;。\n])/)
 for(let i=0;i<tokens.length;i+=2){
  let token=tokens[i].trim()
  if(!token)continue
  if(token.startsWith('#')){scope=token.slice(1);group=null;continue}
  if(/^[（(]注/.test(token)||/^(?:交通|下列各项|各项|含交通)/.test(token))continue
  if(/^停车/.test(token)){notes.push(token);group=null;continue}
  if(/(?:每个|每间|每单元|每组|每套|单间|单元)/.test(token)&&group&&token.includes('㎡')){
   const unit=token.match(new RegExp(amount))
   if(unit){group.ideal=+unit[1];group.soft=/左右|约|大约|近似/.test(token);group.unitLine=token;group.options=options(group.a,group.ideal);continue}
  }
  const rx=new RegExp('([^：:，、；;。㎡\\\\n]*?)'+amount,'g')
  let match,found=false
  while((match=rx.exec(token))){
   let name=clean(match[1].split(/[）)]/).at(-1)).replace(/^\s*[（(]/,'')
   if(!name||name.length>34||/每[个间]|每单元|^[0-9]|总建筑|占地|用地|^[<>]|上限|下限/.test(name))continue
   const a=+match[2];if(!a)continue
   found=true
   const tail=token.slice(rx.lastIndex),header=/^\s*[:：]/.test(tail)
   const range=tail.match(/^[（(]?\s*(?:分|按|设|共)?\s*(\d+)\s*(?:[-至~～—–]\s*(\d+))?\s*(?:间|个|套)/)
   const item={name,a,line:token.slice(match.index,rx.lastIndex)+(range?.[0]||''),...(range?{min:+range[1],max:+(range[2]||range[1])}:{})}
   const outside=/^(?:室外|户外|露天|绿地|庭院|停车场)/.test(name)
   if(header||outside||!group){
    group={...item,id:'A'+(groups.length+1),scope:outside?'outside':scope,children:[]}
    groups.push(group)
    if(!header)group=null
   }else group.children.push(item)
  }
  if(!found&&group&&token.length<90&&/室|间|厅|梯|房|控制|监控|办公室|展览/.test(token)){
   group.unpriced??=[]; group.unpriced.push(token)
  }
  if(!found&&scope==='pending'&&token.length<=30)notes.push(token)
  if(/[；;。]/.test(tokens[i+1]||''))group=null
 }
 if(!groups.length)return null
 return {limit,strict,inclusive,capLine:cap[0],groups,notes}
}
export function draft(ledger){
 return ledger.groups.flatMap(g=>{
  if(g.scope!=='inside')return []
  return (g.children.length?g.children:[g]).map(x=>{
   const v=x.options?.[0]
   return {name:x.name,n:x.min||v?.count||1,a:x.a,zone:g.name,ref:'T',budgetId:g.id,note:x.line+(v?' · 按近似单元试分，数量待核':x.min?' · 数量暂用下界':' · 清单占位')}
  })
 })
}
function associate(r,groups){
 const direct=groups.find(g=>g.id===r.budgetId)
 if(direct)return direct
 const name=norm(r.name),z=norm(r.zone)
 let best=0,hit=null
 for(const g of groups){
  const target=norm(g.name)
  const child=g.children.map(c=>norm(c.name))
  const score=name===target?110:child.includes(name)?100:
   child.some(c=>c.length>=2&&name.includes(c))?80:
   target.length>=2&&name.includes(target)?70:
   target&&z===target?60:
   g.ideal&&/展厅|展览/.test(target)&&/展览|展厅/.test(name)?52:
   target.length>=2&&(z.includes(target)||z.length>=2&&target.includes(z))?45:
   target.length>=2&&name.length>=2&&target.includes(name)?35:0
  if(score>best){best=score;hit=g}else if(score===best&&score>0)hit=null
 }
 return hit
}
export function budget(p){
 const led=p.ledger
 if(!led?.groups?.length)return null
 const groups=led.groups.map(g=>({...g,assigned:[],warnings:[]}))
 const unknown=[]
 p.rooms.forEach((r,i)=>{
  const g=associate(r,groups)
  if(!g){unknown.push({name:r.name,a:r.a,i});return}
  g.assigned.push({name:r.name,a:r.a,n:r.n,i})
 })
 for(const g of groups){
  g.used=add(g.assigned,r=>r.a)
  g.balance=round(g.a-g.used)
  g.reserve=Math.max(0,g.balance)
  if(g.balance<0)g.warnings.push('超出指定面积 '+(-g.balance)+' ㎡，请检查父子项是否重复')
  if(g.children.length&&g.assigned.length>1&&g.assigned.some(r=>norm(r.name)===norm(g.name)&&r.a===g.a))g.warnings.push('疑似同时列入父项和子项')
  if(g.children.length&&add(g.children,x=>x.a)!==g.a)g.warnings.push('原文字项合计与组团不一致')
  for(const c of g.children.length?g.children:[g]){
   const matches=g.assigned.filter(x=>norm(x.name)===norm(c.name)||norm(c.name).length>=2&&norm(x.name).includes(norm(c.name)))
   const n=add(matches,x=>x.n)
   if(matches.length&&c.min&&(n<c.min||n>c.max))g.warnings.push(c.name+' 数量须在 '+c.min+'–'+c.max+' 内')
   if(g.children.length&&matches.length&&add(matches,x=>x.a)!==c.a)g.warnings.push(c.name+' 与原指定值 '+c.a+' ㎡ 不同')
   if(!matches.length&&g.children.length&&g.assigned.length)g.warnings.push(c.name+' 未独立对应，核对是否合并')
  }
 }
 const by=(scope,fn)=>add(groups.filter(g=>g.scope===scope),fn)
 const base=by('inside',g=>g.a),pending=by('pending',g=>g.a),outdoor=by('outside',g=>g.a)
 const current=add(p.rooms,r=>r.a),unmapped=add(unknown,x=>x.a)
 const reserve=by('inside',g=>g.reserve)
 const excess=by('inside',g=>Math.max(-g.balance,0))
 const limit=led.limit,strict=led.strict
 const scenario=(name,a)=>{
  const value=round(a),pass=strict?value<limit:value<=limit
  const delta=round(limit-value)
  return {name,value,pass,delta,integerRoom:pass?Math.max(0,strict?Math.ceil(delta)-1:Math.floor(delta)):0,integerCut:pass?0:strict?Math.floor(round(value-limit))+1:Math.ceil(round(value-limit))}
 }
 const scenarios=[scenario('室内指定预算',base)]
 if(pending)scenarios.push(scenario('待核项另计入建筑面积',base+pending))
 if(unmapped||excess)scenarios.push(scenario('按超配与未匹配项均另计',base+pending+unmapped+excess))
 return {limit,strict,inclusive:led.inclusive,base,current,reserve,excess,pending,outdoor,unknown,unmapped,groups,scenarios,notes:led.notes,conflict:scenarios.some(s=>!s.pass)}
}
