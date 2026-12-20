// Lexical correspondences are candidates. Only literal matches and narrow synonyms can inherit an arrow.
const plain=s=>String(s||'').normalize('NFKC').replace(/[\s、，,（）()]/g,'')
const synonyms=[['卫生间','洗手间','厕所'],['电梯厅','候梯厅'],['停车场','停车区'],['问询台','问讯台'],['售票处','售票点'],['行李寄存处','行李寄存室']]
const families=[['陈列展示','陈列展区','展览','展厅','展示区','展区'],['库房','仓库','储藏','贮藏','库区'],['办公','行政管理','科研管理','研究','业务管理'],['门厅','序厅','前厅','序言厅','综合大厅','入口区'],['教育区','报告厅','讲座','教室'],['小卖','商店','售卖','零售'],['咖啡','餐厅','餐饮','休息'],['修复','修理','维修']]
export function mapName(a,b){
 a=plain(a);b=plain(b)
 if(!a||!b)return 0
 if(a===b)return 4
 if(synonyms.some(g=>g.includes(a)&&g.includes(b)))return 3
 const core=s=>s.replace(/(?:单元|组团|用房|部分|区域|区)$/,'')
 if(Math.min(core(a).length,core(b).length)>=2&&(core(a).includes(core(b))||core(b).includes(core(a))))return 2
 return families.some(f=>f.some(w=>a.includes(w))&&f.some(w=>b.includes(w)))?1:0
}
export const level=['未对应','功能类比','上下位候选','同义','同名']
export function classify(link){
 const t=link.type||''
 if(/分离|分开|隔离|分流|远离|避免交叉|不相邻|避让/.test(t))return '分离'
 if(/独立出入|独立入口|独立出口/.test(t))return '独立出入口'
 if(/缓冲|过渡/.test(t))return '缓冲'
 if(/包含|隶属/.test(t))return '包含'
 if(/控制|受控|门禁/.test(t))return '受控联系'
 if(/双向|往返/.test(t))return '双向通行'
 if(/直接连通|直接相通|直通/.test(t))return '直接连通'
 if(/相邻|靠近|邻近|接近|毗邻|贴邻/.test(t))return '相邻'
 return link.flow?'单向通行':'联系'
}
export function align(a,b,edges){
 let best=0,sample=null
 for(const e of edges)for(const reversed of [false,true]){
  const first=mapName(a,reversed?e.b:e.a),second=mapName(b,reversed?e.a:e.b)
  const score=Math.min(first,second)
  if(score>best){best=score;sample={a:e.a,b:e.b,kind:e.kind,first:level[first],second:level[second],reversed,legend:e.legendCandidate||''}}
 }
 return sample
}
