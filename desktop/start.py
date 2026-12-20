"""Isolated DeepSeek Harness Desktop session for Brief2Space."""
import os,re,sys,yaml,json,subprocess,secrets,threading,requests,time,shutil
from pathlib import Path
from datetime import datetime,timezone
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
base=Path(__file__).resolve().parent
plugin=base.parent

case=sys.argv[1] if len(sys.argv)>1 else '日常'
if case not in ('日常','小学','文化','百货'):raise ValueError('unknown profile')
root=base/case

runtime=base/'.runtime'/case
home=runtime/'home'
profile=home/'profiles'/'desktop'
exe=Path(os.getenv('BRIEF2SPACE_HARNESS_EXE','D:/DeepSeek_Harness/DeepSeek Harness.exe'))
url='https://ark.cn-beijing.volces.com/api/plan/v3/chat/completions'
def read_key():
 cfg=yaml.safe_load((Path.home()/'.arkcli/config.yaml').read_text('utf8'))
 a=cfg['profiles'][cfg['default_profile']]
 if a['type']!='agent-plan' or a['region']!='cn-beijing' or len(a['api_key'])<15 or a['api_key']==os.getenv('DEEPSEEK_API_KEY'):raise ValueError('Ark Agent Plan required')
 return a['api_key']
def audit(**data):
 with (root/'方舟请求.jsonl').open('a',encoding='utf8') as f:
  print(json.dumps(dict(time=datetime.now(timezone.utc).isoformat(),**data)),file=f)
class Relay(BaseHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_POST(self):
  if self.path!='/v1/chat/completions' or not secrets.compare_digest(self.headers.get('Authorization',''),'Bearer '+ticket):return self.send_error(403)
  n=int(self.headers.get('Content-Length',0))
  if n<=0 or n>16*1024*1024:return self.send_error(400)
  b=self.rfile.read(n)
  m=json.loads(b).get('model')
  visual=self.headers.get('x-b2s-vision')=='1'
  if m!=('doubao-seed-2.1-lite' if visual else 'deepseek-v4-flash'):return self.send_error(403)
  sent=False
  try:
   with requests.Session() as s:
    s.trust_env=False
    with s.post(url,headers={'Authorization':'Bearer '+key,'Content-Type':'application/json','Accept-Encoding':'identity'},data=b,stream=True,timeout=(12,240),allow_redirects=False) as r:
     audit(kind="vision" if visual else "area" if self.headers.get("x-b2s-area")=="1" else "review" if self.headers.get("x-b2s-review")=="1" else "harness",model=m,destination=url,status=r.status_code,request=r.headers.get('X-Request-Id') or r.headers.get('X-Tt-Logid'))
     self.send_response(r.status_code)
     self.send_header('Content-Type',r.headers.get('Content-Type','application/json'))
     self.send_header('Connection','close')
     self.end_headers()
     sent=True
     for chunk in r.iter_content(512):
      if chunk:self.wfile.write(chunk);self.wfile.flush()
  except Exception as e:
   audit(error=type(e).__name__)
   if not sent:self.send_error(502)
if __name__=='__main__':
 import msvcrt
 runtime.mkdir(parents=True,exist_ok=True)
 guard=open(runtime/'desk.lock','a+b')
 msvcrt.locking(guard.fileno(),msvcrt.LK_NBLCK,1)
 key=read_key()
 ticket=secrets.token_urlsafe(32)
 relay=ThreadingHTTPServer(('127.0.0.1',0),Relay)
 threading.Thread(target=relay.serve_forever,daemon=True).start()
 for d in [profile,home/'roaming',home/'local',runtime/'electron']:d.mkdir(parents=True,exist_ok=True)
 cfg=yaml.safe_load((base/'ark.yml').read_text('utf8'))
 cfg[0]['config']['providers']['ark-only']['baseURL']=f'http://127.0.0.1:{relay.server_port}/v1'
 name='dsh-plugin-brief2space'
 dest=profile/'node_modules'/name
 dest.mkdir(parents=True,exist_ok=True)
 for filename in ['package.json',*json.loads((plugin/'package.json').read_text('utf8'))['files']]:
  shutil.copyfile(plugin/filename,dest/filename)
 cfg[2]['insert'][0]['name']=name
 (profile/'cordis.patch.yml').write_text(yaml.safe_dump(cfg,allow_unicode=True,sort_keys=False),'utf8')
 env={k:v for k,v in os.environ.items()if not re.search('API_KEY|TOKEN|SECRET|PROXY|DEEPSEEK|DSH_|ARKCLI|VOLCENGINE|ANTHROPIC|NODE_OPTIONS|OPENAI|ELECTRON',k,re.I)}
 env.update(DSH_HOME=str(home),USERPROFILE=str(home),HOME=str(home),APPDATA=str(home/'roaming'),LOCALAPPDATA=str(home/'local'),DSH_TOOLS_MODE='native',BRIEF2SPACE_KB=os.getenv('BRIEF2SPACE_KB',str(base.parent/'Brief2Space-KB')))
 root.mkdir(exist_ok=True)
 env.update(BRIEF2SPACE_PYTHON=sys.executable,ARK_TEST_KEY=ticket,B2S_REVIEW_URL=f'http://127.0.0.1:{relay.server_port}/v1/chat/completions',B2S_DESKTOP='1',B2S_PROJECTS=str(root),B2S_AUDIT=str(root/'插件事件.jsonl'))

 try:
  with open(runtime/'desktop.log','ab') as log:
   app=subprocess.Popen([str(exe),'--user-data-dir='+str(runtime/'electron')],env=env,cwd=root,stdout=log,stderr=log)
   print('Brief2Space v0.30.0 | Harness',app.pid,flush=True)
   print('Exit',app.wait(),flush=True)
 finally:
  relay.shutdown()
