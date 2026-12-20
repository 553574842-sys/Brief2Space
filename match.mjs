import {apart} from './direction.mjs'
const has=(s,words)=>words.split('|').some(w=>s.includes(w))
export function reference(l,kb,net){
 if(!kb||apart(l)||l.flow||/内含|包含|必须|直达|直通|禁止|独立|不宜|避免|不应|不需/.test(l.type))return
 const keys=String(l.ref||'').toUpperCase().split(/[\s,，、;；]+/).filter(x=>/^K\d+/.test(x))
 const tags=s=>[s.match(/[AB甲乙丙](?=座|栋|楼)/i)?.[0],s.match(/[一二三四五六七八九十0-9]+(?=层|楼)/)?.[0]]
 const b=tags(l.to)
 if(tags(l.from).some((v,i)=>v&&b[i]&&v!==b[i]))return
 if(net&&keys.length!==1)return
 const mapped=(s,words)=>has(s,words)?{role:s}:net?.roles.find(m=>m.names.includes(s)&&words.split('|').includes(m.role))
 for(const f of kb.figures){
  if(keys.length&&!keys.includes(f.id))continue
  for(const pair of f.pairs)for(const [u,v] of [pair,[pair[1],pair[0]]]){
   const x=mapped(l.from,u),y=mapped(l.to,v)
   if(x&&y){
    if(x.reason||y.reason)l.mappingReason=[x.reason,y.reason].filter(Boolean).join(' / ')
    return f
   }
  }
 }
}
export function cards(kb,pictures){
 if(!kb)return ''
 const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 return '<details style="padding:14px;background:#eef5f1;margin-bottom:10px"><summary style="cursor:pointer;color:#175950"><b>查看资料集原图与检索依据</b>　'+escape(kb.topic)+' · 功能图 '+kb.figures.length+' 张 · 画法参考 1 张 · 适用规范候选 '+kb.rules.length+' 条</summary><p>按房间功能类比，连线不代表强制相邻。'+(kb.figures.length?'':'未找到本类型功能图。')+'未命中的规范不作引用。</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(315px,100%),1fr));gap:14px">'+[...kb.figures,kb.style].map(f=>'<article style="padding:12px;background:white"><b>'+escape(f.id+' · '+(f.id===kb.style.id?'画法参考':'功能参考')+' · 第'+f.volume+'册 PDF '+f.page)+'</b><p>'+escape(f.title)+'</p>'+(pictures[f.id]?'<img style="width:100%;height:auto" src="'+pictures[f.id]+'">':'<p>本机未加载原图，请按页码查阅原书。</p>')+'<p>'+escape(f.notes)+'</p></article>').join('')+'</div>'+[...kb.rules,...kb.paragraphs,...kb.graphs].map(f=>'<p>'+escape([f.id,f.book,'PDF '+f.page,f.excerpt,'候选待核'].join(' · '))+'</p>').join('')+'</details>'
}
