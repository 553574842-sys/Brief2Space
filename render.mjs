import {areaSheet} from './paper.mjs'
import {matrix} from './matrix.mjs'
import {checkNeeds} from './needs.mjs'
import {trace,progress} from './requirements.mjs'
import {studioGraph} from "./studio-graph.mjs"
import {sheets} from "./layers.mjs"
import {images} from './network-kb.mjs'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {check} from './modify.mjs'
import {view,table,groupTable} from './views.mjs'
export function outputs(p){
 const read=f=>fs.readFileSync(new URL(f,import.meta.url),'utf8')
 const json=x=>JSON.stringify(x,null,2)
 const html=read('board.html').replace('<!--DATA-->',() =>'<script type="application/json" id="pictures">'+JSON.stringify(images(p.kb))+'</script><script type="application/json" id="initial">'+JSON.stringify(p).replaceAll('<','\\u003c')+'</script><script>'+read('board.js').replaceAll('</script','<\\/script')+'</script>')
 const data={'index.html':html,'rooms.csv':table(p),'room-groups.csv':groupTable(p),'brief.txt':p.brief,'budget.json':json({version:p.version,...check(p).budget}),
 'joint.json':json({version:p.version,blocks:p.units,entrances:p.entrances,routes:check(p).routes}),'directions.json':json(p.links),'evidence.json':json(p.refs),
 '启动同步工作台.cmd':'@echo off\r\ncd /d "%~dp0"\r\nnode "'+fileURLToPath(new URL('live.mjs',import.meta.url))+'" --open\r\n'}
 for(const key of ['joint','bubble','flow','areas'])data[key+'.svg']=view(p,key)
 if(p.areaPlan)data['area-plan.json']=json({version:p.version,budget:check(p).budget.allocation,plan:p.areaPlan,rows:p.rooms.map(({id,name,n,unitArea,groupArea,original,proposal,scope,areaSource})=>({id,name,n,unitArea,groupArea,scope,original,proposal,areaSource}))})
 if(p.network){
  const m=matrix(p),adaptive=p.network.presentation==='adaptive'
  const svg=adaptive?studioGraph(p,sheets(p).all,p.network.clusters.map((_,i)=>'G'+i),true):data['bubble.svg']
  if(adaptive)data['bubble-groups.svg']=svg
  if(m.groups.length)data['areas-groups.svg']=areaSheet(p,null,true).svg
  const equal=(x,y)=>JSON.stringify(x.sort())===JSON.stringify(y.sort())
  const nodes=[...svg.matchAll(/data-node="(G[0-9]+)"/g)].map(r=>r[1])
  const edge=(a,b,t)=>[a,b].sort().join('/')+t
  const drawn=[...svg.matchAll(/data-kind="([^"]+)" data-edge="(G[0-9]+) (G[0-9]+)"/g)].map(r=>edge(r[2],r[3],r[1]))
  if(!equal(nodes,m.groups.map(g=>g.id))||!equal(drawn,m.cells.map(c=>edge(m.groups[c.i].id,m.groups[c.j].id,c.type))))throw Error('导出主图与组团矩阵不符，已停止本次保存')
  if(!equal([...m.groups,...m.excluded].flatMap(g=>g.ids),p.rooms.map(r=>r.id)))throw Error('组团重复或遗漏，请核实归属')
  data['matrix.json']=json(m)
 }
 if(p.network)data['bubble-all.svg']=studioGraph(p,sheets(p).all,[],true)
 if(p.network?.presentation==='adaptive'){
  const ids=p.rooms.map(r=>r.id).sort().join(' ')
  for(const name of ['bubble.svg','bubble-all.svg']){
   const members=[...data[name].matchAll(/data-members="([^"]+)"/g)].flatMap(t=>t[1].split(' '))
   if(members.sort().join(' ')!==ids)throw Error('房间视图归属不完整')
  }
 }
 if(p.needs)data['needs.json']=json({version:p.version,...checkNeeds(p),reviews:p.network?.reviews||[]})
 if(p.requirements)data['requirements.json']=json({version:p.version,items:trace(p),verification:progress(p),reviews:p.network?.reviews||[]})
 return data
}
