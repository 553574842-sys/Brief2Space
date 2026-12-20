"""Offline semantic candidates. A text hit alone never authorizes a diagram link."""
import sys, json, importlib.util
from pathlib import Path
def run():
    base=Path(sys.argv[1])
    spec=importlib.util.spec_from_file_location('b2s_vector',base/'vector.py')
    lib=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(lib)
    engine=lib.Search()
    args=json.load(sys.stdin)
    def lookup(text):
        hits=engine.find(text[:240],k=14)
        return [dict(page=r['page'],id=r['id'],chapter=r['chapter'],score=r['score'],snippet=' '.join(r['text'].split())[:85])
                for r in hits if 14<=r['page']<552][:5]
    output={'primary':lookup(args['primary']+' 功能组成 空间关系'),'local':[]}
    for group in args['groups'][:4]:
        output['local'].append({'query':group,'hits':lookup(group+' 功能关系')[:2]})
    print(json.dumps(output,ensure_ascii=False))
if __name__=='__main__':run()
