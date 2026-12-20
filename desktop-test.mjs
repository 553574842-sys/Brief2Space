import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {latestFiles,mount} from './desktop.mjs'

const folder=mkdtempSync(join(tmpdir(),'b2s-desk-'))
process.env.B2S_PROJECTS=folder
process.env.B2S_AUDIT=join(folder,'test.log')
const message=(text,kind='user')=>({type:'user/message',data:{source:{kind},content:[{type:'text',text}]}})
const session=(id,...list)=>({header:{id},snapshotEvents:()=>list})
const path=String.raw`D:\study notes\任务书.pdf`
const file=message('@"'+path+'"')
assert.equal(latestFiles(session('a',file,message('test','time-context')))[0].desktopPath,path)
for(const m of ['@./test.pdf','@https://example.org/x.pdf','@D:/a.exe','@"D:/a.pdf:ads.txt"','@//share/x.pdf','@D:/x.pdf 解释一下']){
 assert.deepEqual(latestFiles(session('a',file,message(m))),[])
}
assert.deepEqual(latestFiles(session('a',message('@D:/abc.pdf','tool'))),[])
const tools=new Map(),cleanup=[]
let route
const ctx={tools:{register:t=>tools.set(t.name,t)},systemPrompt:{section(){}},effect(fn){cleanup.push(fn())},
 attachments:{async *readFileStream(){yield Buffer.from('总建筑面积1000㎡\n画室100㎡\n库房20㎡')}},
 webServer:{register(r){route=r}}}
const attachment=id=>({type:'user/message',data:{source:{kind:'user'},content:[{type:'file',attachment:{name:'test.txt',attachmentId:id}}]}})
const A=session('a',attachment('first')),B=session('b')
const call=async(s,name,args={})=>JSON.parse(await tools.get('brief2space_'+name).execute(args,{agent:{session:s},signal:new AbortController().signal}))
const view=async(s,kind='owner')=>(await route.resource(new Request('http://localhost/brief2space/v1/view?session='+s.header.id),{principal:{kind}})).json()
try{
 mount(ctx)
 assert.equal(route.auth,'required')
 assert.deepEqual(await view(A),{})
 assert.equal((await call(B,'import',{path})).ok,false)
 assert.equal((await call(A,'import')).ok,true)
 assert.equal((await call(B,'open',{data:{}})).ok,false)
 assert.equal((await call(session('a',attachment('second')),'parse',{data:{}})).ok,false)
 await call(A,'evidence',{data:{section:'network',text:'美术馆 画室 库房'}})
 const built=await call(A,'build',{requestId:'sample',data:{basis:'net',k:.8,groups:[{name:'工作',target:120}],rooms:[{name:'画室',zone:'工作',line:2,n:1,a:100},{name:'库房',zone:'工作',line:3,n:1,a:20}]}})
 assert.equal(built.ok,true,JSON.stringify(built.error))
 assert.deepEqual(await view(A,'guest'),{})
 assert.deepEqual(await view(B),{})
 const page=await view(A)
 assert.deepEqual(await view(A),page)
 assert.ok(page.url.endsWith('#auto'))
 const u=new URL(page.url)
 const get=async name=>(await fetch(new URL(name,u))).json()
 assert.equal((await fetch(u.origin+'/state')).status,409)
 assert.equal((await fetch(u)).status,200)
 const state=await get('state')
 assert.equal(state.version,built.version)
 const send=(body,origin=u.origin)=>fetch(new URL('edit',u),{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)})
 const edit={action:'modify',requestId:'from-board',projectId:built.projectId,version:built.version,data:{ops:[{group:'工作',rename:'创作'}]}}
 assert.equal((await send(edit,'https://example.org')).status,409)
 const saved=await (await send(edit)).json()
 assert.equal(saved.ok,true,JSON.stringify(saved.error))
 const opened=await call(A,'open',{data:{}})
 assert.equal(opened.version,built.version+1)
 assert.ok(JSON.stringify(opened).includes('创作'))
 const changed=await call(A,'modify',{requestId:'from-chat',projectId:built.projectId,version:opened.version,data:{ops:[{group:'创作',rename:'工作区'}]}})
 assert.equal(changed.ok,true,JSON.stringify(changed.error))
 const after=await get('state')
 assert.equal(after.version,built.version+2)
 assert.ok(JSON.stringify(after).includes('工作区'))
 assert.equal((await send({...edit,requestId:'stale'})).status,409)
 assert.equal((await call(A,'import')).existing,after.version)
 const grouped=await call(A,'groups',{data:{groups:[{name:'工作区',ids:['T1'],basis:'工作使用'},{name:'配套区',ids:['T2'],basis:'储藏配套'}]}})
 assert.ok(grouped.ok,JSON.stringify(grouped.error))
 const net=await call(A,'network',{data:{edges:[{from:'G0',to:'G1',type:'一般',reason:'存取物品',anchors:['T1','T2']}]}})
 assert.ok(net.ok,JSON.stringify(net.error))
 assert.equal(net.data.review,false)
 const result=await call(A,'validate',{data:{}})
 assert.deepEqual(result.data.graph.ties,[['G0','G1','一般']])
 assert.equal((await get('state')).version,net.version)
 console.log('desktop tests passed: attachment, session isolation, sidebar, board <-> tools, stale writes, reopen')
}finally{
 for(const f of cleanup)if(typeof f==='function')f()
 rmSync(folder,{recursive:true,force:true})
}


