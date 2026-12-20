"""Inspect actual image pixels. Vision-model prose is never an arrow detector."""
import sys,os,tempfile
from pathlib import Path
import numpy as np
def hollow(gray,words):
    """Match an outlined arrow only if its axis connects two nearby OCR boxes."""
    import cv2 as cv
    ink=np.uint8(gray<185)*255
    outlines,hierarchy=cv.findContours(ink,cv.RETR_TREE,cv.CHAIN_APPROX_SIMPLE)
    if hierarchy is None:return []
    template=np.zeros((41,41),np.uint8)
    cv.fillPoly(template,[np.int32([[13,0],[27,0],[27,19],[40,19],[20,40],[0,19],[13,19]])],1)
    found=[]
    for i,contour in enumerate(outlines):
        x,y,w,h=cv.boundingRect(contour)
        if min(w,h)<10 or max(w,h)>46 or min(w,h)/max(w,h)<.68:continue
        child=hierarchy[0,i,2]
        if child<0 or cv.contourArea(outlines[child])<w*h*.19:continue
        mask=np.zeros((h,w),np.uint8)
        cv.fillPoly(mask,[contour-np.int32([x,y])],1)
        mask=cv.resize(mask,(41,41),interpolation=cv.INTER_NEAREST)
        fit=sorted([(np.count_nonzero(mask & np.rot90(template,k))/np.count_nonzero(mask | np.rot90(template,k)),k) for k in range(4)],reverse=True)
        (score,k),(nextscore,_)=fit[:2]
        if score<.70 or score-nextscore<.10:continue
        dx,dy=[(0,1),(1,0),(0,-1),(-1,0)][k]
        cx,cy=x+w//2,y+h//2
        def endpoint(sign):
            matches=[]
            for word in words:
                if len(word['text'])<2 or word['score']<.70:continue
                a,b,c,d=word['box']
                if dx and not b-2<=cy<=d+2:continue
                if dy and not a-2<=cx<=c+2:continue
                gap=min(sign*((u-cx)*dx+(v-cy)*dy) for u,v in [(a,b),(c,d)])
                if min(w,h)*.3<=gap<=max(w,h)*3:matches.append((gap,word))
            return min(matches,key=lambda v:v[0])[1] if matches else None
        u,v=endpoint(-1),endpoint(1)
        if not u or not v or u['text']==v['text']:continue
        head=[cx+dx*(w//2),cy+dy*(h//2)]
        found.append(dict(a=u['text'],b=v['text'],kind='待核' if '人口' in (u['text'],v['text']) else '箭头',
            head=head,path=[[cx-dx*(w//2),cy-dy*(h//2)],head],shape=round(score,3),shaft='空心箭头',ocr=round(min(u['score'],v['score']),3)))
    return found
def inspect_crop(im,kb,legend=None):
    sys.path.insert(0,str(kb))
    packages=kb.parent.parent/'work'/'kb-ocr'/'Lib'/'site-packages'
    if packages.exists():sys.path.append(str(packages))
    import readfig
    with tempfile.TemporaryDirectory(prefix='b2s-ocr-') as scratch:
        readfig.CACHE=Path(scratch)
        gray=np.asarray(im.convert('L'))
        g=readfig.read(gray)
        words=readfig.ocr(gray)
        outlined=hollow(gray,words)
    nodes={n['id']:n for n in g['nodes']}
    edges=[]
    for link in g['links']:
        x=nodes.get(link.get('source')); y=nodes.get(link.get('target'))
        if not x or not y or any(n['score']<.62 or '未识别' in n['label'] for n in (x,y)):continue
        if x['label']==y['label']:continue
        key=dict(a=x['label'],b=y['label'],path=link['path'],ocr=round(min(x['score'],y['score']),3))
        if link['kind']=='无向联系':
            edges.append(dict(**key,kind='无向'))
        elif link.get('shapeScore',0)>=.66 and link.get('head') and link.get('gap',100)<=26:
            edges.append(dict(**key,kind='箭头',head=link['head'],shape=link['shapeScore'],shaft=link.get('shaft','未分型')))
        elif link.get('head'):
            edges.append(dict(**key,kind='待核'))
    if legend is not None:
        from legend import scan
        legend.extend(scan(gray,words,edges))
    return edges+outlined
def compact(edges):
    return '；'.join(e['a']+{'箭头':'→','无向':'—','待核':' ? '}[e['kind']]+e['b'] for e in edges)[:540] or '未检出可靠连接，不能据此赋予方向。'
