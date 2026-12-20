import assert from 'node:assert/strict'
import {apply} from './index.mjs'
import {attach} from './network-kb.mjs'
import {reference} from './match.mjs'
import {planCheck} from './planning.mjs'
import {diagram} from './diagrams.mjs'
const tools={}
apply({tools:{register:t=>tools[t.name]=t}})
assert.throws(()=>attach({}),/network/)
for(const [text,from,to] of [['中学 实验室 仪器室','实验室','仪器准备室'],['办公楼 会议','办公室','大会议室'],['学生公寓','A座一层普通公寓','A座一层交通空间'],['高校图书馆 门厅','门厅','多功能厅']]){
 const kb=JSON.parse(await tools.brief2space_evidence.execute({data:{section:'network',text}})).data
 assert.equal(kb.rules.length,0)
 const l={from,to,type:'联系',ref:kb.figures[0].id}
 assert.ok(reference(l,kb))
 assert.ok(!reference({...l,type:'分离'},kb))
 assert.ok(!reference({...l,ref:kb.style.id},kb))
 assert.ok(!reference({...l,to:'B座二层交通空间'},kb))
 const p={brief:text,rooms:[from,to,'附属空间'].map((name,i)=>({name,id:'T'+i,zone:'x',scope:'net',a:10})),links:[l],kb}
 planCheck(p)
 assert.equal(l.proof,'reference')
 const svg=diagram(p,'bubble')
 assert.equal(svg.match(/data-room="/g).length,3)
 assert.equal(svg.match(/data-proof="reference"/g).length,1)
}
import {prepare} from './modify.mjs'
const trial=prepare({brief:'会议室与办公室',planning:true,basis:'net',rooms:['办公室','会议室'].map(name=>({name,n:1,a:15})),links:[{from:'会议室',to:'办公室',proposed:true}]})
assert.equal(trial.links[0].flow,'')
console.log('实查图示目录、拒绝漏查、端点、错图、跨栋与独立节点通过')
import {shapePlanning} from './planning.mjs'
const test={brief:'|配置名称|面积（㎡）|数量（间）|小计|\n|交通空间|32||500|',rooms:[{name:'交通空间',n:1,unitArea:32,line:2}]}
shapePlanning(test)
assert.deepEqual([test.rooms[0].n,test.rooms[0].unitArea,test.rooms[0].groupArea],[null,null,32])
const inside={brief:'前厅 含服务台',rooms:[{name:'前厅',scope:'net',line:1},{name:'服务台',scope:'included',parent:'前厅',line:1}],links:[]}
planCheck(inside);planCheck(inside)
assert.deepEqual(inside.links.map(l=>l.proof),['brief'])
