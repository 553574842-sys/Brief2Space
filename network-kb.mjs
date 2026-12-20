import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
const cache=process.env.BRIEF2SPACE_KB||fileURLToPath(new URL('../Brief2Space-KB',import.meta.url))
const root=path.join(cache,'network-v2')
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'))
const catalog=read(fs.existsSync(path.join(root,'figures.json'))?path.join(root,'figures.json'):new URL('figures.json',import.meta.url))
export const topics=[
 [/学生公寓|学生宿舍|宿舍|寝室楼/,'宿舍',2,175,190,['K201','K202'],'K200'],
 [/中学|中小学|普通小学|小学建筑|小学校|初中|高中|班小学/,'中小学校',4,31,74,['K401','K402'],'K200'],
 [/图书馆/,'图书馆',4,200,220,['K403','K404'],'K400'],
 [/办公楼|办公大楼|办公建筑|办公大厦|办公中心/,'办公建筑',3,12,39,['K301','K302'],'K300'],
 [/博物馆/,'博物馆',4,0,0,[],'K400']
]
export function retrieve(lib,text,explicit){
 const q=text.trim()
 if(!q)throw Error('请给出建筑类型与核心房间')
 const [,topic,v,first,last,ids,style]=topics.find(t=>explicit?t[1]===explicit:t[0].test(q))||[null,explicit||'未分类',0,0,0,[],'K200']
 const pick=id=>{
  const f=catalog.find(k=>k.id===id)
  if(!f||!lib.rows.some(x=>x.doc===f.doc))throw Error('资料集与图示版本不一致 '+id)
  return f
 }
 const select=section=>lib.search({text:q,section,limit:3000}).filter(e=>section==='R'?topic==='博物馆'&&e.book.includes(topic):v&&e.book.includes('第'+v+'分册')&&(e.chapter===topic||e.page>=first&&e.page<=last)).slice(0,3).map(e=>lib.summary(e))
 const rules=select('R'),paragraphs=select('T'),graphs=select('G')
 return {query:q,topic,figures:ids.map(pick),style:pick(style),rules,paragraphs,graphs,policy:'功能图按 pairs 的两端功能类别类比，ref 只填对应的 K 编号。同栋同层优先，跨层须另说明。style 仅作画法参考，非房间依据。正文和规范候选待复核，不作为已证实关系。没有对口图示时不要借用其他建筑的关系。'}
}
export function attach(x,kb){
 if(!kb)throw Error('请先调用 brief2space_evidence，data:{section:"network",text:"建筑类型 主要房间"}，查图后换 requestId 提交。')
 const actual=topics.find(t=>t[0].test((x.brief||'').slice(0,170).split(/\r?\n/).slice(0,5).join(' ')))
 if(!kb.routing&&actual&&actual[1]!==kb.topic)throw Error('任务书类型和检索主题不符，请重新检索 '+actual[1])
 x.kb=structuredClone(kb)
 return x
}
export function images(kb){
 const result={}
 if(kb)for(const f of [...kb.figures,kb.style]){
  if(!/^K\d{3}$/.test(f.id))continue
  const file=path.join(root,f.id+'.jpg')
  if(!fs.existsSync(file))continue
  const bytes=fs.readFileSync(file)
  if(createHash('sha256').update(bytes).digest('hex')===f.sha)result[f.id]='data:image/jpeg;base64,'+bytes.toString('base64')
 }
 return result
}
