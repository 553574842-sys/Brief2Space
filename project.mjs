import fs from 'node:fs'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {prepare,modify,diff,check} from './modify.mjs'
import {outputs} from './render.mjs'
const join=path.join, read=file=>JSON.parse(fs.readFileSync(file,'utf8'))
export const home=()=>join(process.cwd(),'Brief2Space')
const file=(root,v)=>v?join(root,'history',v+'.json'):join(root,'project.json')
export function load(root=home(),v){
 if(v!=null&&(!Number.isSafeInteger(v)||v<1))throw Error('版本号无效')
 const p=read(file(root,v))
 if(p.schema!==6)throw Error('请先导入旧版 JSON')
 return p
}
export function history(root){
 const p=load(root)
 return fs.readdirSync(join(root,'history')).filter(n=>/^\d+\.json$/.test(n)&&parseInt(n)<=p.version)
 .map(n=>{const {version,time,message,changes}=load(root,parseInt(n));return {version,time,message,changes}}).sort((a,b)=>b.version-a.version)
}
export function commit(root,p,base,message,changes,delivery){
 fs.mkdirSync(root,{recursive:true})
 const lock=join(root,'.writing')
 const fd=fs.openSync(lock,'wx')
 const dir=join(root,'.save-'+randomUUID())
 try{
  const current=fs.existsSync(file(root))?load(root):null
  if((current?.version||0)!==base||current&&current.id!==p.id)throw Error('版本冲突，请重新打开项目')
  delete p.delivery
  if(delivery)p.delivery=delivery
  Object.assign(p,{version:base+1,time:new Date().toISOString(),message,changes})
  const data=outputs(p),json=JSON.stringify(p,null,2)
  if(!base&&Object.keys(data).some(f=>fs.existsSync(join(root,f))))throw Error('目标目录已含文件，拒绝覆盖')
  fs.mkdirSync(dir)
  fs.mkdirSync(join(root,'history'),{recursive:true})
  const files={...data,['history/'+p.version+'.json']:json,'project.json':json}
  fs.mkdirSync(join(dir,'history'))
  for(const [n,t] of Object.entries(files))fs.writeFileSync(join(dir,n),t)
  const done=[]
  try{
   for(const n of Object.keys(files)){
    const dest=join(root,n),bak=join(dir,'bak'+done.length)
    if(fs.existsSync(dest))fs.copyFileSync(dest,bak)
    fs.renameSync(join(dir,n),dest)
    done.push([dest,bak])
    if(fs.readFileSync(dest,"utf8")!==files[n])throw Error("写入回读不一致 "+n)
   }
   return summary(load(root),root)
  }catch(e){
   for(const [dest,bak] of done.reverse())if(fs.existsSync(bak))fs.renameSync(bak,dest);else fs.unlinkSync(dest)
   throw e
  }
 }finally{fs.closeSync(fd);fs.unlinkSync(lock);fs.rmSync(dir,{force:true,recursive:true})}
}
export function create(input,root=home(),delivery){
 const p=prepare(input)
 p.id=randomUUID();p.schema=6
 return commit(root,p,0,'初稿',{created:p.units.length},delivery)
}
export function update({version,ops,preview=false,message='修改',restore,id},root=home(),delivery){
 const old=load(root)
 if(version!==old.version||id&&id!==old.id)throw Error('版本冲突，当前为 v'+old.version+'，请重新读取')
 if(restore!=null&&restore>old.version)throw Error('没有该版本')
 const p=restore!=null?load(root,restore):modify(old,ops)
 const changes=diff(old,p)
 if(preview)return {...summary(p,root),preview:true,changes}
 return commit(root,p,version,restore!=null?'恢复 v'+restore:String(message).slice(0,300),changes,delivery)
}
export function summary(p,root,detail=false){
 const report=check(p)
 return {path:root,id:p.id,version:p.version,changes:p.changes,blocks:p.units.length,...report,
 ...(detail?{zones:p.groups,rooms:p.rooms.map(r=>[r.id,r.name,r.n,r.a,r.min,r.max,[...new Set(p.units.filter(u=>u.type===r.id).map(u=>u.floor))]]),
 columns:'类型ID 名称 数量 合计 单间下限 上限 楼层',locked:p.units.filter(u=>Object.values(u.lock).some(Boolean)).map(u=>[u.id,u.lock]),entrances:p.entrances,links:p.links.map(l=>[l.from,l.to,l.flow||l.type])}:{})}
}
