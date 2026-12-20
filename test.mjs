import assert from 'node:assert/strict'
import {readFileSync,mkdtempSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {normalize,parse,split,sum,csv} from './core.mjs'
import {apply,lookup,publish} from './index.mjs'
const [a,b]=JSON.parse(readFileSync(new URL('samples.json',import.meta.url))).map(normalize)
assert.deepEqual([sum(a.rooms),sum(b.rooms)],[11150,8000])
assert.equal(a.cap-sum(a.rooms),3350)
assert.equal(b.cap-sum(b.rooms),1000)
assert.deepEqual(b.refs.filter(e=>e.status==='排除').map(e=>e.id),['X1','X2'])
const s=split(a,0,4,45)
assert.equal(s.rooms[1].a/s.rooms[1].n,85);assert.equal(sum(s.rooms),11150)
assert.throws(()=>split(a,0,6,20));assert.throws(()=>split(a,0,4,90))
assert.throws(()=>normalize({rooms:[{name:'错',n:-1,a:22}]}))
const sample=parse('题目：社区馆\n总建筑面积 3000 ㎡\n名称 数量 总面积\n阅览室 2 180\n研讨室 3间 × 45㎡\n天井面积另计')
assert.equal(sample.rooms.length,2);assert.equal(sum(sample.rooms),315);assert.equal(sample.skipped.length,1)
assert.equal(parse('名称,数量,单间面积\n活动室,3,60').rooms[0].a,180)
assert.throws(()=>parse('总建筑面积9000㎡\n总建筑面积14500㎡'))
assert.match(csv(a),/中小会议室/)
const tools=new Map()
apply({tools:{register:t=>tools.set(t.name,t)}});assert.deepEqual([...tools.keys()].sort(),['build','evidence','history','lookup','modify','needs','network','open','parse','receipt','requirements','resume','review','validate'].map(n=>'brief2space_'+n))
const offline=await lookup(null,{kind:'小学',room:'教室'});assert.ok(offline.results[0].error)
const fake={search:async()=>({sources:[{url:'https://example.org',snippet:'推荐性 废止'}]})}
assert.match((await lookup(fake,{kind:'小学',code:'DB4401/T 278'})).results[0].sources[0].status,/暂不采用/)
const dir=process.env.TEST_OUT||mkdtempSync(join(tmpdir(),'b2s-check-'))
for(const p of [a,b,s]){
 const result=await publish(p,dir)
 const files=readdirSync(result.path)
 assert.deepEqual(files,[...result.files].sort())
 assert.ok(!files.some(f=>/\.(dxf|dwg)$/i.test(f)))
 for(const f of ['index.html','project.json','budget.json','joint.json','joint.svg','rooms.csv','areas.svg','flow.svg','bubble.svg'])assert.ok(files.includes(f),f)
 console.log(p.title,result.sum,result.blocks,result.path)
 const html=readFileSync(join(result.path,'index.html'),'utf8')
 assert.doesNotMatch(html,/试排 DXF|导出本项 DXF|全部图块 · DXF|cadPlan|\.dxf\b/i)
 assert.ok(html.includes('id="initial">{"title"'))
}
console.log('OK')




