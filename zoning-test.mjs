import {modify} from './modify.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import {join} from 'node:path'
import {apply} from './index.mjs'
import {desktopWire} from './desktop-wire.mjs'
import {load} from './project.mjs'
import {design,compact} from './design-tools.mjs'
import {partition,draft,summary,reviewInput,revise,flags} from './zoning.mjs'
import {clusterReview} from './cluster-review.mjs'
const dir=fs.mkdtempSync(join(os.tmpdir(),'b2s-stage-')),root=join(dir,'project')
try{
 const rooms=['甲活动区','甲配套','乙活动区','丙区'].map((name,i)=>({name,n:1,line:i+1,unitArea:50,zone:'区'+i}))
 fs.writeFileSync(join(dir,'brief.txt'),rooms.map(r=>r.name+' 50㎡').join('\n'))
 const tools={},run=desktopWire()
 apply({tools:{register:t=>tools[t.name]=t}},undefined,root)
 const call=async(k,data={})=>compact(root,await run(root,tools['brief2space_'+k]||{name:'brief2space_'+k},{data},{signal:new AbortController().signal}))
 await call('evidence',{section:'network',text:'活动空间',buildingType:'活动空间'})
 const built=await call('build',{basis:'gross',rooms})
 assert.ok(built.ok,JSON.stringify(built.error));assert.equal(built.data.rooms.length,4)
 const p=load(root),groups=[{name:'甲',ids:['T1','T2'],basis:'主功能与配套'},{name:'乙',ids:['T3'],basis:'对外活动'},{name:'丙',ids:['T4'],basis:'未定'}]
 assert.throws(()=>partition(p,groups.slice(1)),/漏项/)
 assert.throws(()=>partition(p,[...groups,{...groups[0],name:'丁'}]),/重复/)
 await call('groups',{groups})
 const fixed=load(root)
 const edge={from:'G0',to:'G1',type:'密切',anchors:['T2','T3'],reason:'初审独有理由'}
 const weak=draft(fixed,[edge])
 assert.equal(weak.network.ties[0].type,'一般')
 const strong={...edge,impact:'核心交接涉及全组，局部调整无效',dependency:'持续交接'}
 const local=draft(fixed,[{...edge,from:'T2',to:'T3'}])
 assert.equal(local.network.ties.length,0)
 assert.equal(local.links.length,1)
 const a=await call('network',{edges:[strong]})
 assert.equal(a.data.review,true)
 const first=load(root)
 assert.equal(first.network.ties[0].type,'密切')
 assert(!JSON.stringify(reviewInput(first)).includes(edge.reason))
 first.network.clusters[2].decision={action:'keep',reason:'保留组团'}
 assert(clusterReview(first).issues.some(x=>x.group==='丙'))
 const byId=modify(first,[{link:{from:'T1',to:'T4',reason:'持续协作',type:'一般'}}])
 assert.equal(byId.links.find(l=>l.fromId==='T1').to,'丙区')
 assert.throws(()=>modify(first,[{link:{from:'T1',to:'T99',type:'一般'}}]),/端点/)
 assert.deepEqual(modify(byId,[{removeLink:{from:'丙区',to:'T1'}}]).links,first.links)
 const revised=revise(first,{changes:[{from:'G0',to:'G2',type:'分离',reason:'取消原分离线'}],rooms:[{from:'T1',to:'T4',type:'一般',reason:'反复交接'}],isolated:[],note:'复核'})
 assert.equal(revised.network.ties.length,first.network.ties.length)
 assert.equal(revised.links.length,first.links.length+1)
 const delta={changes:[{from:'G0',to:'G1',type:'局部',reason:'移动配套即可'},{from:'G0',to:'G2',type:'一般',reason:'定期协作'}],isolated:[{id:'G1',status:'independent',reason:'只有单个配套需求'}],note:'局部修正'}
 const expected=revise(first,delta)
 assert.equal(expected.network.ties.length,1)
 assert.equal(expected.links[0].scope,'local')
 assert(!clusterReview(expected).issues.some(x=>x.group==='乙'))
 assert.deepEqual(flags(draft(fixed,[{...edge,type:'一般'},{from:'G1',to:'G2',type:'一般',anchors:['T3','T4'],reason:'共同活动'}])),[['G0',['T1'],'核实房间服务或交接，不为连通补线']])
 await design(root,'review',{},null,async()=>({answer:delta,inputSHA:'offline'}))
 assert.deepEqual(summary(load(root)),summary(expected))
 assert.deepEqual(load(root).rooms,p.rooms)
 assert.deepEqual(load(root,3).network.ties,first.network.ties)
 const result=await call('validate')
 assert(result.ok,JSON.stringify(result.error))
 assert.equal(result.data.graph.ties.length,1)
 assert(fs.readFileSync(join(root,'bubble-groups.svg'),'utf8').includes('data-edge="G0 G2"'))
 console.log('0.25 fixed stages: grouping / local scope / strength / independent delta / unchanged areas / rendering passed')
}finally{fs.rmSync(dir,{recursive:true,force:true})}
