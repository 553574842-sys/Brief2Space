import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import fs from 'node:fs'
import {retrieve,topics} from './network-kb.mjs'
const folder=join(process.env.BRIEF2SPACE_KB||fileURLToPath(new URL('../Brief2Space-KB',import.meta.url)),'vector-v4')
const unique=rows=>[...new Map(rows.map(x=>[x.id,x])).values()]
const normalized=t=>String(t||'').replace(/[\s·、]+|建筑设计|设计任务书/g,'')
function vector(primary,groups,signal){
 return new Promise((resolve,reject)=>{
  if(!fs.existsSync(join(folder,'vector.py')))return reject(Error('vector-v4 missing'))
  const proc=execFile(process.env.BRIEF2SPACE_PYTHON||'python',['-B','-X','utf8',fileURLToPath(new URL('./hybrid.py',import.meta.url)),folder],{signal,windowsHide:true,timeout:30000,encoding:'utf8'},(err,out)=>{
   try{if(err)throw err;resolve(JSON.parse(out))}catch(e){reject(e)}
  })
  proc.stdin.on('error',reject)
  proc.stdin.end(JSON.stringify({primary,groups}))
 })
}
function overlaps(a,b){
 a=normalized(a);b=normalized(b)
 if(a.length<2||b.length<2)return 0
 if(a===b)return 1
 if(b.includes(a)||a.includes(b))return .88
 const grams=new Set([...a].slice(1).map((_,i)=>a.slice(i,i+2)))
 return [...grams].filter(g=>b.includes(g)).length/Math.max(a.length-1,b.length-1)
}
export async function hybrid(lib,a,signal){
 const text=a.text.trim()
 const [first,...rest]=text.split(/[\s、,，;；:：]+/)
 const primary=a.buildingType?.trim()||first
 const functions=[...new Set((a.functions?.length?a.functions:rest).map(s=>s.trim()).filter(s=>s.length>=2&&s!==primary))]
 const groups=functions.slice(0,12).reduce((r,x,i)=>{const j=Math.floor(i/3);r[j]=((r[j]||'')+' '+x).trim();return r},[])
 let hits
 try{hits=await vector(primary,groups,signal)}catch(err){signal?.throwIfAborted();hits={primary:[],local:[],error:'向量索引未就绪，退回目录检索'}}
 const chapters=new Map()
 function rank(label,value){chapters.set(label,Math.max(chapters.get(label)||0,value))}
 for(const [,label] of topics)rank(label,overlaps(primary,label))
 for(const [pattern,label] of topics)if(pattern.test(primary))rank(label,.94)
 const scope=normalized(a.buildingCategory)
 for(const [i,h] of hits.primary.entries()){
  const lexical=overlaps(primary,h.chapter)
  const count=hits.primary.filter(r=>r.chapter===h.chapter).length
  const semantic=h.score*.55+Math.min(count,3)*.08-i*.015
  rank(h.chapter,Math.max(lexical,.12*overlaps(scope,h.chapter)+semantic+.22*lexical))
 }
 const [label,score]=[...chapters].sort((a,b)=>b[1]-a[1])[0]||['',0]
 const trusted=score>=.8||score>=.6&&overlaps(primary,label)>=.33
 const topic=trusted?label:'未分类'
 const kb=retrieve(lib,text,topic)
 const secondary=topics.filter(([pattern,k])=>k!==topic&&functions.some(s=>pattern.test(s)||overlaps(s,k)>=.8))
 const local=secondary.map(([,k])=>retrieve(lib,text,k))
 kb.layers={primary:kb.figures.map(x=>x.id),local:local.map(x=>({topic:x.topic,ids:x.figures.map(f=>f.id)})),style:kb.style.id}
 kb.figures=unique([...kb.figures,...local.flatMap(x=>x.figures)]).filter(x=>x.id!==kb.style.id)
 kb.routing={buildingType:primary,category:a.buildingCategory,functions,topic,confidence:Math.round(score*100)/100}
 kb.semantic=hits
 kb.policy+=' 仅 layers.primary 供整体参考。local 仅用于对应的局部端点，style 仅供画法。语义片段不作 K 编号引用。未命中请用方案建议。'
 return kb
}
export function mergeEvidence(old,kb){
 if(!old)return {...kb,history:[]}
 const previous={topic:old.topic,query:old.query,layers:old.layers,ids:old.figures.map(f=>f.id)}
 const history=[...(old.history||[])]
 if(old.query!==kb.query||old.topic!==kb.topic||JSON.stringify(old.layers)!==JSON.stringify(kb.layers))history.push(previous)
 return {...kb,history,figures:unique([...kb.figures,...old.figures]),archived:old.figures.filter(o=>!kb.figures.some(f=>f.id===o.id)).map(f=>f.id)}
}
