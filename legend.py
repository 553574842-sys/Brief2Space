"""Infer local legend semantics from labelled strokes only, independently of arrowheads."""
import re,itertools,numpy as np
def style(p):
    s=''.join('1' if b else '0' for b in p).strip('0')
    if len(s)<15 or s.count('1')/len(s)<.48:return ''
    if '0' not in s:return '连续'
    runs=[len(list(g)) for c,g in itertools.groupby(s) if c=='1']
    if len(runs)>=3 and min(runs[1:-1])<=3 and max(runs)>=7:return '点划'
    if len(runs)<3:return ''
    return '长虚' if np.median(runs[1:-1])>=7.5 else '短虚'
def scan(gray,words,edges):
    keys=[]
    for word in words:
        if word['score']<.7 or not re.search('流线|路线|通道|动线|路径',word['text']):continue
        x,y,u,v=word['box'];cy=(y+v)//2
        a=max(0,x-max(45,int(6*(v-y))));b=x-2
        if b-a<20:continue
        band=gray[max(0,cy-4):cy+5,a:b]<182
        profile=''.join('1' if z else '0' for z in band.any(axis=0)).rstrip('0')
        stops=list(re.finditer('0{6,}',profile))
        if stops:
            cut=stops[-1].end()
            band=band[:,cut:];a+=cut
        if b-a<20:continue
        if not band.size or np.max(band.sum(1))<.40*(b-a):continue
        profile=band.any(axis=0);typ=style(profile)
        if not typ:continue
        keys.append(dict(label=word['text'],style=typ,box=[a,cy-4,b,cy+5],runs=''.join('1' if x else '0' for x in profile)))
    keys=[x for x in keys if any(x is not y and abs(x['box'][2]-y['box'][2])<=10 and abs(x['box'][1]-y['box'][1])<65 for y in keys)]
    for e in edges:
        if not keys or e.get('shaft')=='空心箭头' or len(e['path'])!=2:continue
        (x,y),(r,b)=e['path']
        if x==r:band=gray[min(y,b):max(y,b)+1,max(0,x-2):x+3].T
        elif y==b:band=gray[max(0,y-2):y+3,min(x,r):max(x,r)+1]
        else:continue
        if band.shape[1]<18:continue
        key=style((band<182).any(axis=0))
        hits=[v['label'] for v in keys if v['style']==key]
        if len(hits)==1 and not (key=='连续' and band.shape[1]<40):
            e['legendCandidate']=hits[0];e['stroke']=key
    return keys
