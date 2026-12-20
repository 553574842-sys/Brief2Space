const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/藏\(展\)品/g,'藏品展品').replace(/[^\p{L}\p{N}]/gu,'')
export function catalog(data) {
 const rows=data.entries.map(e=>{
  const d=data.docs[e.doc]
  const core=norm([e.subject,e.object,e.conclusion,e.category].join(' '))
  return {...e,book:d.title+' '+d.edition,core,key:core+norm([e.id,e.chapter,d.title,d.edition,e.source,e.quote,e.caution].join(' '))}
 })
 const ids=new Map(rows.map(e=>[e.id,e]))
 const chapters=[...new Set(rows.map(e=>norm(e.chapter)).filter(x=>x.length>1))].sort((a,b)=>b.length-a.length)
 function search({text='',section='',limit=10,category=''}) {
  const q=norm(text)
  const match=ids.get(text.trim().toUpperCase())
  if(match)return (!section||section===match.id[0])?[match]:[]
  if(/^(?:R\d{3}|[TG][A-F0-9]{8,10}|V\d+-\d+)$/i.test(text.trim()))return []
  const topic=chapters.find(c=>q.includes(c))
  const words=[...new Set(text.split(/[\s，。、与和的？?]+/u).map(norm).map(w=>topic?w.replace(topic,''):w).filter(Boolean))]
  const grams=[...new Set(words.flatMap(w=>Array.from({length:w.length-1},(_,i)=>w.slice(i,i+2))).filter(w=>/^\p{Script=Han}{2}$/u.test(w)))]
  const buckets=new Map()
  for(const e of rows){
   const tag=e.id[0]
   if(section&&tag!==section||category&&e.category!==category)continue
   if(topic&&!norm([e.chapter,e.book].join('')).includes(topic))continue
   const full=words.filter(w=>e.key.includes(w))
   const partial=grams.filter(w=>e.key.includes(w))
   if(words.length&&!full.length&&partial.length<Math.min(2,grams.length||1))continue
   const score=full.reduce((n,w)=>n+(e.core.includes(w)?8:4),0)+partial.reduce((n,w)=>n+(e.core.includes(w)?2:1),0)
    +(full.length===words.length?15:0)+(e.source==='推测'?-6:e.source==='规范正文'?2:0)
   if(!buckets.has(tag))buckets.set(tag,[])
   buckets.get(tag).push({e,score})
  }
  for(const b of buckets.values())b.sort((a,b)=>b.score-a.score)
  const out=[]
  for(let i=0;out.length<limit;i++){
   const level=[...buckets.values()].map(b=>b[i]).filter(Boolean)
   if(!level.length)break
   out.push(...level.sort((a,b)=>b.score-a.score).map(x=>x.e))
  }
  return out.slice(0,limit)
 }
 function summary(e){
  return {id:e.id,source:e.source,book:e.book,page:e.page,category:e.category,subject:e.subject,object:e.object,conclusion:e.conclusion,excerpt:e.quote,check:e.caution}
 }
 function ref(e){
  const d=data.docs[e.doc]
  return {id:e.id,title:e.book+' · PDF '+e.page,status:'待核实',url:d.url?d.url+'#page='+e.page:'',note:[e.source,e.category,e.subject,e.conclusion,e.object,e.quote,e.caution].filter(Boolean).join(' · ')}
 }
 return {rows,ids,search,summary,ref,pdf:e=>data.docs[e.doc].pdf+'#page='+e.page}
}
export function hydrate(p,lib,seen){
 const used=new Set(),missing=new Set()
 const records=[...(p.rooms||[]),...(p.links||[])]
 for(const item of records){
  let ids=String(item.ref||'').split(/[\s,，、;；]+/).filter(Boolean)
  for(const id of ids){
   if(lib.ids.has(id)&&(!seen||seen.has(id)))used.add(id)
   else if(/^(R\d{3}|T[A-F0-9]{10}|G[A-F0-9]{8}|V\d.*)$/i.test(id))missing.add(id)
  }
  item.ref=ids.join(' ')
 }
 if(missing.size)throw Error('这些库编号当前未查得，请先实际检索并使用返回的准确 ID，缺证据的改为假设：'+[...missing].join(' '))
 const refs=(p.refs||[]).filter(e=>!lib.ids.has(e.id))
 p.refs=[...refs,...[...used].map(id=>lib.ref(lib.ids.get(id)))]
 if(p.refs.length>150)throw Error('来源总数超出 150。')
 return p
}
