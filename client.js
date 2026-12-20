window.__ModuleLoader__.load({id:'dsh-plugin-brief2space',factory:require=>{
 function apply(ctx){
  ctx.effect(()=>{
   const current=ctx.uiSession.adapter.current
   let running=false,closed=false,error=''
   const displayed=new Map()
   const tick=async()=>{
    if(running||closed||document.hidden)return
    running=true
    try{
     const sid=current.getSnapshot().key
     const query=new URLSearchParams({session:sid||'',seen:displayed.get(sid)||'',error})
     const r=await fetch('/brief2space/v1/view?'+query,{cache:'no-store',credentials:'same-origin'})
     if(!r.ok)return
     const info=await r.json()
     if(closed||current.getSnapshot().key!==sid||!info.url||!info.key)return
     const u=new URL(info.url)
     if(u.protocol!=='http:'||u.hostname!=='127.0.0.1'||!u.port||u.username||u.password)return
     if(displayed.get(sid)===info.key)return
     // Only replace an exact tab previously created by this plugin in this session.
     const side=ctx.sidebarRight
     const viewId=side.mounted?.getSnapshot?.()
     const tabs=()=>viewId==null?[]:(side.tabsIn?.(viewId)||[]).filter(t=>t.kind==='browser')
     const storageKey='brief2space.v1.tab.'+sid
     let own
     try{own=JSON.parse(localStorage.getItem(storageKey))}catch{}
     const before=tabs()
     const prior=before.find(t=>own?.id===t.id&&own?.content===t.contentId)
     await side.openTab('browser',{params:{url:u.href},...(prior?{replaceTab:prior.id}:{})})
     try{
      const added=tabs().filter(t=>!before.some(old=>old.id===t.id&&old.contentId===t.contentId))
      if(added.length===1)localStorage.setItem(storageKey,JSON.stringify({id:added[0].id,content:added[0].contentId}))
     }catch{}
     displayed.set(sid,info.key)
     error=''
    }catch(e){error=String(e.name||'ClientError').slice(0,45)}
    finally{running=false}
   }
   const timer=setInterval(tick,1200)
   const unsubscribe=current.subscribe(tick)
   tick()
   return ()=>{closed=true;clearInterval(timer);unsubscribe()}
  },'Brief2Space desktop session')
 }
 return {inject:['sidebarRight','uiSession'],apply}
}})
