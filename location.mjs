// Resolve locations once at intake. Old projects are projected without mutation.
const floorRE=/第?([首一二三四五六七八九十\d]+)\s*(?:层|楼(?!梯))|(\d+)\s*F\b/i
const towerRE=/(?:\d+[#＃])?[A-Z甲乙丙丁]\s*[座栋楼]|\d+号楼|\d+[#＃][A-Z](?=[·\-—_一二三四五六七八九十首\d]|$)|^[A-Z](?=[·\-—_]|[一二三四五六七八九十首\d]+层)/gi
const norm=s=>String(s||'').trim().replace(/\s+/g,'').replace(/^\d+[#＃](?=[a-z])/i,'').toUpperCase()
export function building(s){
 const v=norm(s)
 return /^[A-Z]$/.test(v)?v+'座':v
}
export const towers=s=>[...new Set((String(s||'').match(towerRE)||[]).map(building))]
export const short=s=>s.replace(towerRE,'').replace(floorRE,'').replace(/^[·_\s—:-]+|（[0-9]+人间）|[（(][）)]/g,'').trim()||s
function level(s){
 const m=s?.match(floorRE)
 if(!m)return null
 const a=m[1]||m[2],digit=x=>'〇一二三四五六七八九'.indexOf(x)
 if(/^\d+$/.test(a))return +a
 if(a==='首')return 1
 if(!a.includes('十'))return digit(a)
 const [h,l]=a.split('十')
 return (h?digit(h):1)*10+(l?digit(l):0)
}
export function locations(p){
 let last=''
 const rows=String(p.brief||'').split(/\r?\n/).map(s=>{
  const b=towers(s),table=s.includes('|')
  if(!table&&s.length<65&&b.length)last=b.length===1?b[0]:''
  const cell=s.replace(/^\s*\|/,'').split('|')[0].trim()
  return {building:table?b.length===1?b[0]:last:b.length===1?b[0]:'',floor:table?level(cell):null,choices:b}
 })
 return p.rooms.map(r=>{
  const row=rows[r.line-1]||{},b=building(r.building),label=towers(r.name),hints=towers(r.zone)
  const selected=b||row.building||(label.length===1?label[0]:'')||(hints.length===1?hints[0]:'')
  const f=r.floor??row.floor??level(r.name)
  const reasons=[]
  if(b&&b.length>32||/[|~:]/.test(b))reasons.push('楼栋标识无效')
  if(selected&&((row.building&&row.building!==selected)||(row.choices?.length&&!row.choices.includes(selected))))reasons.push('与原文楼栋不一致')
  if(row.floor&&r.floor!=null&&r.floor!==row.floor)reasons.push('与原文楼层不一致')
  if(f!=null&&(![f].flat().length||[f].flat().some(x=>!Number.isInteger(x)||x<1||x>200)))reasons.push('楼层须为 1 至 200')
  return {r,building:selected,floor:f,reasons}
 })
}
export function assignLocations(p){
 const rows=locations(p)
 for(const {r,building,floor,reasons}of rows){
  if(reasons.length)throw Error((r.id||r.name)+' '+reasons.join('，')+'，请按原文提交 building / floor')
  r.building=building||null;r.floor=floor
 }
 for(const r of p.rooms){
  const mom=p.rooms.find(m=>m.name===(r.relatedRoom||r.parent))
  if(mom&&r.scope==='included'){
   r.building??=mom.building;r.floor??=mom.floor
   if(mom.building&&r.building!==mom.building)throw Error(r.name+' 与母项楼栋不一致')
  }
 }
}
export function sameNote(r,t){
 const [b]=towers(t.name)
 if(!b)return norm(r.name)===norm(t.name)
 const owner=building(r.building)||towers(r.name)[0]||towers(r.zone)[0]
 return owner===b&&norm(short(r.name))===norm(short(t.name))
}
export const vertical=r=>/电梯|垂直交通|楼梯|客梯|货梯/.test(r.name)&&!/机房|电梯厅/.test(r.name)
export function locationErrors(p){
 if(!p.planning)return []
 const rows=locations(p),buildings=new Set(rows.map(t=>t.building).filter(Boolean))
 const errors=rows.flatMap(({r,building,reasons})=>[...reasons,...(!building&&buildings.size>1&&vertical(r)?['多栋竖向设施缺少 building']:[])].map(t=>r.id+' '+t))
 for(const t of p.requirements||[]){
  if(t.kind!=='表外'||!towers(t.name).length)continue
  const r=p.rooms.find(x=>x.id===t.roomId)
  if(!r||building(r.building)!==towers(t.name)[0])errors.push(t.id+' '+t.name+' 未绑定正确楼栋及房间 ID')
 }
 return errors
}
