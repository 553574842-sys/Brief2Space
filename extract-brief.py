"""Text PDFs and UTF-8/plain text. Keep original order and cell boundaries."""
import sys,json,re,io
def clean(value):
 return re.sub(r'[\s\u3000]+',' ',value or '').strip()
def decode(data):
 for enc in ('utf-8-sig','gb18030'):
  try:return data.decode(enc)
  except UnicodeDecodeError:pass
 raise ValueError('无法识别文本编码')
def page_lines(p):
 result=[]
 # Treat ruled tables as a single region so cells are not counted twice.
 tables=[t for t in p.find_tables() if len(t.rows)>=2 and len(t.rows[0].cells)>=2]
 def inside(c,box):
  x,y=(c['x0']+c['x1'])/2,(c['top']+c['bottom'])/2
  return box[0]<=x<box[2] and box[1]<=y<box[3]
 ordinary=p.filter(lambda c:c.get('object_type')!='char' or not any(inside(c,t.bbox) for t in tables))
 for row in ordinary.extract_text_lines(return_chars=False):
  result.append((row['top'],clean(row['text'])))
 for t in tables:
  for i,row in enumerate(t.extract()):
   if any(clean(v) for v in row):result.append((t.rows[i].bbox[1],' | '.join(clean(v) for v in row)))
 return [s for _,s in sorted(result,key=lambda a:a[0]) if s]
def extract(raw):
 if raw.startswith(b'%PDF'):
  import pdfplumber
  with pdfplumber.open(io.BytesIO(raw)) as doc:
   pages=[page_lines(p) for p in doc.pages]
   if not any(pages):raise ValueError('未提取到文字，请提供带文字层的 PDF')
 else:
  if b'\0' in raw:raise ValueError('仅支持文字 PDF 和纯文本')
  pages=[[x.strip() for x in decode(raw).splitlines() if x.strip()]]
 lines=[]; offsets=[]
 for n,rows in enumerate(pages,1):
  offsets.append(dict(page=n,start=len(lines)+1 if rows else None,count=len(rows)))
  lines+=rows
 if not lines:raise ValueError('没有可读取的文字')
 return dict(text='\n'.join(lines),pages=offsets)
if __name__=='__main__':
 try:out=extract(sys.stdin.buffer.read())
 except Exception as e:out=dict(error=str(e)[:200])
 sys.stdout.buffer.write(json.dumps(out,ensure_ascii=False).encode('utf8'))
