"""Local area evidence retrieval. No project names, page numbers or ratios are built in."""
from pathlib import Path
import base64,sys,os,json,re,sqlite3,subprocess,unicodedata,collections
def norm(s):
 return re.sub(r'\s+','',unicodedata.normalize('NFKC',s or '')).replace('㎡','m2')
def grid(page,box):
 import cv2 as cv, numpy as np
 img=cv.imdecode(np.fromfile(page,dtype=np.uint8),0)
 x,y,u,v=box
 img=img[max(y-9,0):v+8,max(x-6,0):u+6]
 h,w=img.shape
 bw=cv.threshold(img,160,255,cv.THRESH_BINARY_INV)[1]
 vx=cv.morphologyEx(bw,cv.MORPH_OPEN,np.ones((max(22,h//6),1),np.uint8))
 hy=cv.morphologyEx(bw,cv.MORPH_OPEN,np.ones((1,max(35,w//12)),np.uint8))
 def bars(mat,axis):
  ids=np.flatnonzero((mat>0).mean(axis=axis)>.38)
  return [int(np.median(t)) for t in np.split(ids,np.where(np.diff(ids)>6)[0]+1) if len(t)]
 xx=[0]+[a for a in bars(vx,0) if 10<a<w-10]+[w]
 yy=bars(hy,1)
 if len(xx)<5 or len(yy)<4:return []
 if yy[0]>26:yy.insert(0,0)
 if yy[-1]<h-25:yy.append(h)
 cleaned=img.copy()
 cleaned[cv.dilate(vx|hy,np.ones((3,3),np.uint8))>0]=255
 factor=min(3.6,3650/max(w,h))
 scaled=cv.resize(cleaned,None,fx=factor,fy=factor,interpolation=cv.INTER_CUBIC)
 payload=base64.b64encode(cv.imencode('.png',scaled)[1])+b'\n'
 cmd=['powershell.exe','-NoProfile','-NonInteractive','-File',str(Path(__file__).with_name('area-ocr.ps1'))]
 resp=subprocess.run(cmd,input=payload,capture_output=True,timeout=15,check=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
 tokens=json.loads(base64.b64decode(resp.stdout.strip()))
 rows=[]
 for a,b in zip(yy,yy[1:]):
  row=[]
  for l,r in zip(xx,xx[1:]):
   item=norm(''.join(t['t'] for t in tokens if l<t['x']/factor<r and a<t['y']/factor<b))
   row.append(item)
  rows.append(row)
 # Accept only a labelled recommendation row and a complete 100% partition.
 for i,row in enumerate(rows):
  if not re.search('推荐|宜用|建议|参考|标准|比例',row[0]):continue
  start=next((k for k,s in enumerate(row) if re.fullmatch(r'\d+(?:\.\d+)?%?',s)),len(row))
  vals=row[start:]
  if len(vals)<3 or not all(re.fullmatch(r'\d+(?:\.\d+)?%?',s) for s in vals):continue
  if abs(sum(float(s.rstrip('%')) for s in vals)-100)>.02:continue
  for header in rows[:min(3,i)]:
   names=header[start:]
   if len(set(names))==len(names) and all(re.fullmatch('[一-鿿]{2,12}',n) for n in names):
    return [[k,float(z.rstrip('%'))] for k,z in zip(names,vals)]
 if os.getenv('B2S_OCR_DEBUG'):print(xx,yy,rows,file=sys.stderr)
 return []
def guide(file):
 # Make a second, alignment-aware view of a ruled table for the visual reader.
 import cv2 as cv,numpy as np
 img=cv.imdecode(np.fromfile(file,dtype=np.uint8),0)
 h,w=img.shape
 bw=cv.threshold(img,164,255,cv.THRESH_BINARY_INV)[1]
 hor=cv.morphologyEx(bw,cv.MORPH_OPEN,np.ones((1,max(40,w//6)),np.uint8))
 ver=cv.morphologyEx(bw,cv.MORPH_OPEN,np.ones((max(40,h//12),1),np.uint8))
 def centers(v):
  pts=np.flatnonzero(v)
  return [int(np.median(t)) for t in np.split(pts,np.where(np.diff(pts)>6)[0]+1) if len(t)]
 yy=centers((hor>0).mean(1)>.31)
 xx=centers((ver>0).mean(0)>.22)
 if len(yy)<6 or len(xx)<3:return None
 out=cv.cvtColor(img,cv.COLOR_GRAY2BGR)
 for j,(a,b) in enumerate(zip(yy,yy[1:])):
  if b-a<12:continue
  band=out[a:b]
  if j%2:band[:]=cv.multiply(band,(1,.91,.79,1))
  for l,r in zip(xx,xx[1:]):
   if r-l<22:continue
   cell=bw[a+5:b-5,l+5:r-5]
   if cell.size and (cell>0).mean()<.003 and min((hor[max(0,y-5):y+6,l:r]>0).any(0).mean() for y in (a,b))>.85 and min((ver[a:b,max(0,x-5):x+6]>0).any(1).mean() for x in (l,r))>.85:
    cv.line(out,(l+6,a+6),(r-6,b-6),(45,45,215),2)
    cv.line(out,(l+6,b-6),(r-6,a+6),(45,45,215),2)
 return base64.b64encode(cv.imencode('.jpg',out,[cv.IMWRITE_JPEG_QUALITY,90])[1]).decode('ascii')
def grams(s):
 return {s[i:i+2] for i in range(len(s)-1) if re.fullmatch('[一-鿿]{2}',s[i:i+2])}
def search(root,req):
 db=sqlite3.connect((root/'library.sqlite3').resolve().as_uri()+'?mode=ro',uri=True)
 meta=root/'vector-v4'/'chunks.jsonl'
 pics=root/'visual-v4'/'pages'
 chapters={}
 if meta.exists():
  for line in meta.read_text('utf8').splitlines():
   o=json.loads(line);chapters.setdefault(o['page'],o['chapter'])
 doc=json.loads(next(pics.glob('*.json')).read_text('utf8'))['doc'] if pics.is_dir() else ''
 title=grams(req['title']+' '+req.get('topic',''))
 rooms=[grams(s) for s in req['rooms']]
 words=set.union(title,*rooms)-set('用房 面积 建筑 设计 中心 活动 空间 管理 其他'.split())
 anchors=collections.Counter(req['chapters'])
 ranked=[]
 for key,n,body in db.execute('select doc,n,body from pages'):
  text=norm(body)
  if not re.search(r'(?:[\d.]+(?:m2|平方米|平米|%|㎡)|面积系数|面积比例)',text):continue
  chapter=chapters.get(n,'') if key==doc else ''
  hits=sum(1 for w in words if w in text)
  sim=len(title&grams(chapter))
  relevance=sim*5+min(anchors[chapter],2)*2+(2 if key==doc else 0)
  if not (sim or anchors[chapter] or hits>=3):continue
  k=re.search(r'(?:使用面积系数|使用系数|得房率|使用面积比率)(?:宜为|为|取|宜取|约为|一般为)?(\d{2}(?:\.\d+)?%|0\.\d+)',text)
  ratio=bool(re.search('面积比例|面积分配|面积占比|用房比例',text))
  spots=[]
  for m in re.finditer(r'(\d+(?:\.\d+)?(?:m2|平方米|平米)|使用面积系数|面积比例)',text):
   a,b=max(0,m.start()-55),m.end()+25
   if spots and a<=spots[-1][1]:spots[-1][1]=b
   else:spots.append([a,b])
  if not spots:continue
  def score(pair):
   s=text[slice(*pair)]
   return sum(1 for w in words if w in s)+3*bool(re.search('每人|每班|每间|人均|每座|使用面积|面积系数',s))
  best=sorted(spots,key=score,reverse=True)[:3]
  excerpt=' … '.join(text[a:b] for a,b in best)[:490]
  rank=relevance+min(8,hits)+score(best[0])+min(3,len(spots))
  if rank<7:continue
  ranked.append(dict(doc=key,page=n,chapter=chapter,excerpt=excerpt,k=(float(k[1][:-1])/100 if '%' in k[1] else float(k[1])) if k else None,ratio=ratio,rank=rank,relevance=relevance))
 chosen=[]
 def take(data,count):
  for o in data:
   if o in chosen:continue
   chosen.append(o);count-=1
   if count<=0:break
 ranked.sort(key=lambda o:-o['rank'])
 take([v for v in ranked if v['k'] and v['relevance']>=4],3)
 take([v for v in ranked if v['ratio'] and v['relevance']>=4],3)
 take(ranked,8)
 for g in rooms:
  cand=sorted([v for v in ranked if any(s in v['excerpt'] for s in g) and v['relevance']>=4],key=lambda v:-(v['rank']+4*sum(s in v['excerpt'] for s in g)))
  if cand and cand[0] not in chosen and len(chosen)<20:chosen.append(cand[0])
 titles={r[0]:r[1] for r in db.execute('select * from docs')}
 attempts=0
 for i,a in enumerate(chosen):
  a['id']='E'+str(i+1);a['book']=titles.get(a['doc'],'');a['weights']=[]
  if a['doc']==doc and a['ratio'] and attempts<3:
   info=pics/(str(a['page'])+'.json')
   if not info.exists():continue
   for t in json.loads(info.read_text('utf8'))['blocks']:
    if t['label']!=5 or attempts>=3:continue
    attempts+=1
    try:a['weights']=grid(info.with_suffix('.jpg'),t['box'])
    except Exception as ex:a['tableError']=type(ex).__name__
    if a['weights']:break
 # Seek large numeric room schedules in the same chapter even if OCR lost its units.
 candidates=[]
 for chap in set([v['chapter'] for v in chosen if v['weights'] or v['k']]+req['chapters'][:3]):
  if not chap:continue
  for n,group in chapters.items():
   if group!=chap:continue
   info=pics/(str(n)+'.json')
   if not info.is_file() or not info.with_suffix('.jpg').is_file():continue
   meta=json.loads(info.read_text('utf8'))
   w,h=meta['size']
   cover=max([0]+[(x[2]-x[0])*(x[3]-x[1])/w/h for x in [t['box'] for t in meta['blocks'] if t['label']==5]])
   if cover<.12:continue
   row=db.execute('select body from pages where doc=? and n=?',(doc,n)).fetchone()
   if not row:continue
   body=norm(row[0])
   hits=sum(any(g in body for g in gs) for gs in rooms)
   score=cover*10+hits*2+min(9,len(re.findall(r'为宜|m2|每间|每人|面积控制',body)))
   candidates.append((score,n,chap,body))
 for chap in {v[2] for v in candidates}:
  for score,n,_,body in sorted([x for x in candidates if x[2]==chap],reverse=True)[:2]:
   a=next((v for v in chosen if v['doc']==doc and v['page']==n),None)
   if a is None:
    a=dict(doc=doc,page=n,chapter=chap,excerpt=body[:490],k=None,weights=[],id='E'+str(len(chosen)+1),book=titles[doc])
    chosen.append(a)
   a['sheetRank']=round(score,2);a['ocrText']=body[:6000]
 for a in chosen:
  if a['doc']==doc and (pics/(str(a['page'])+'.jpg')).is_file():a['hasScan']=True
 anchor=next((v for v in chosen if v['weights'] and v['k']),None) or next((v for v in chosen if v['k']),None) or next((v for v in chosen if v.get('sheetRank')),None)
 if anchor:
  for a in sorted([v for v in chosen if v.get('sheetRank') and not v['weights'] and v['chapter']==anchor['chapter']],key=lambda v:-v['sheetRank'])[:2]:
   try:a['guide']=guide(pics/(str(a['page'])+'.jpg'))
   except Exception:a['guide']=None
 return {'query':req,'pages':chosen,'candidates':len(ranked),'tablesTried':attempts}
if __name__=='__main__':
 print(json.dumps(search(Path(os.environ['BRIEF2SPACE_KB']),json.load(sys.stdin)),ensure_ascii=False))

