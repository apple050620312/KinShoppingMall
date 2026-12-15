#!/usr/bin/env python3
"""Execute the *assembled* DEX's native bridge bytecode with a fake Android provider.
This is a bounded opcode interpreter, not ART verification or Android UI testing.
"""
import struct,hashlib,zlib,json,re,sys
from pathlib import Path
from types import SimpleNamespace as NS
B=Path(sys.argv[1]).read_bytes();U=lambda o:struct.unpack_from('<I',B,o)[0];H=lambda o:struct.unpack_from('<H',B,o)[0]
assert B[:8]==b'dex\n035\0' and U(32)==len(B) and B[12:32]==hashlib.sha1(B[32:]).digest() and U(8)==zlib.adler32(B[12:])&0xffffffff

def leb(p,signed=False):
 n=0;sh=0
 while True:
  v=B[p];p+=1;n|=(v&127)<<sh;sh+=7
  if v<128:return n-(1<<sh) if signed and v&64 else n,p
ss=[]
for i in range(U(56)):
 n,o=leb(U(U(60)+4*i));s=B[o:B.index(b'\0',o)].decode();assert len(s.encode('utf-16le'))//2==n;ss.append(s)
ts=[ss[U(U(68)+i*4)] for i in range(U(64))]
def tlist(o):return tuple(ts[H(o+4+2*i)] for i in range(U(o))) if o else ()
ps=[(ts[U(U(76)+i*12+4)],tlist(U(U(76)+i*12+8))) for i in range(U(72))]
fs=[(ts[H(U(84)+i*8)],ss[U(U(84)+i*8+4)],ts[H(U(84)+i*8+2)]) for i in range(U(80))]
ms=[(ts[H(U(92)+i*8)],ss[U(U(92)+i*8+4)],ps[H(U(92)+i*8+2)]) for i in range(U(88))]
assert ss==sorted(ss) and len(set(ss))==len(ss);assert ts==sorted(ts,key=ss.index)
methods={};static={};classnames=[]
for i in range(U(96)):
 c,ac,sup,interfaces,source,ann,o,sv=struct.unpack_from('<8I',B,U(100)+i*32);classnames.append(ts[c]);nums=[]
 for _ in range(4):v,o=leb(o);nums.append(v)
 for g,n in enumerate(nums[:2]):
  j=0
  for _ in range(n):d,o=leb(o);j+=d;a,o=leb(o);assert fs[j][0]==ts[c];assert bool(a&8)==(g==0);static[fs[j]]=0 if g==0 else None
 for group,n in enumerate(nums[2:]):
  j=0
  for _ in range(n):
   d,o=leb(o);j+=d;a,o=leb(o);co,o=leb(o);assert ms[j][0]==ts[c] and co%4==0
   regs,ins,outs,nt,debug,nw=struct.unpack_from('<4H2I',B,co);w=list(struct.unpack_from('<'+str(nw)+'H',B,co+16));tries=[]
   if nt:
    to=co+16+2*nw+2*(nw%2);ho=to+8*nt;nn,p=leb(ho);handlers={}
    for _ in range(nn):
     h=p-ho;k,p=leb(p,True);arr=[]
     for _ in range(abs(k)):t,p=leb(p);v,p=leb(p);arr.append((ts[t],v))
     ca=None
     if k<=0:ca,p=leb(p)
     handlers[h]=(arr,ca)
    for j2 in range(nt):start,count,h=struct.unpack_from('<IHH',B,to+8*j2);tries.append((start,start+count,*handlers[h]))
   methods[ms[j]]=(regs,ins,outs,w,tries,a,group)
A='Llocal/kin/shoppingmall/OfflineActivity;';C='Llocal/kin/shoppingmall/PickerChrome;';S='Ljava/lang/String;';URI='Landroid/net/Uri;';EX='Ljava/lang/Exception;';IO='Ljava/io/IOException;';V='V';Z='Z';I='I';T='Ljava/lang/Throwable;'
def ok(v,n):assert v,n;print('PASS',n)
class JErr(Exception):pass
class J:
 def __init__(self,t,**kw):self.t=t;self.fields={};self.__dict__.update(kw)
 def __repr__(self):return f'<{self.t}>'
class Vm:
 def __init__(self):self.prefs={};self.grants={};self.files={};self.jobs=[];self.events=[];self.pickers=[];self.static=dict(static);self.failWrite=False;self.failReadback=False;self.failCommit=False;self.failDelete=False;self.failCreate=False;self.created=0;self.activity=J(A);self.web=J('Landroid/webkit/WebView;');self.activity.fields[(A,'web','Landroid/webkit/WebView;')]=self.web
 def method(self,cl,n,*args):
  m,= [m for m in methods if m[0]==cl and m[1]==n and len(m[2][1])+1==len(args)];return self.run(m,list(args))
 def run(self,m,args):
  regs,ins,outs,w,tries,acc,group=methods[m];assert len(args)==ins;reg=[None]*regs;reg[regs-ins:]=args;pc=0;res=None;err=None;steps=0
  def sx(v,b):return v-(1<<b) if v&(1<<(b-1)) else v
  while pc<len(w):
   steps+=1;assert steps<100000,(m,'loop');q=pc;v=w[pc];op=v&255;a=(v>>8)&15;bb=v>>12;aa=v>>8
   try:
    if op in (0x01,0x07):reg[a]=reg[bb];pc+=1
    elif op in (0x0a,0x0c):reg[aa]=res;pc+=1
    elif op==0x0d:reg[aa]=err;pc+=1
    elif op==0x0e:return None
    elif op in (0x0f,0x11):return reg[aa]
    elif op==0x14:reg[aa]=sx(w[pc+1]|w[pc+2]<<16,32);pc+=3
    elif op==0x1a:reg[aa]=ss[w[pc+1]];pc+=2
    elif op==0x1f:assert isinstance(reg[aa],J) and reg[aa].t==ts[w[pc+1]],(m,reg[aa],ts[w[pc+1]]);pc+=2
    elif op==0x21:reg[a]=len(reg[bb]);pc+=1
    elif op==0x22:reg[aa]=J(ts[w[pc+1]]);pc+=2
    elif op==0x23:reg[a]=bytearray(reg[bb]);pc+=2
    elif op==0x27:raise JErr(getattr(reg[aa],'value',str(reg[aa]))) if not isinstance(reg[aa],JErr) else reg[aa]
    elif op==0x29:pc+=sx(w[pc+1],16)
    elif 0x32<=op<=0x37:
     x,y=reg[a],reg[bb];z=[lambda:x==y,lambda:x!=y,lambda:x<y,lambda:x>=y,lambda:x>y,lambda:x<=y][op-0x32]();pc+=sx(w[pc+1],16) if z else 2
    elif 0x38<=op<=0x3d:
     x=reg[aa];zero=x is None or x==0;z=[lambda:zero,lambda:not zero,lambda:x<0,lambda:x>=0,lambda:x>0,lambda:x<=0][op-0x38]();pc+=sx(w[pc+1],16) if z else 2
    elif op in (0x54,0x55):reg[a]=reg[bb].fields.get(fs[w[pc+1]],0);pc+=2
    elif op in (0x5b,0x5c):reg[bb].fields[fs[w[pc+1]]]=reg[a];pc+=2
    elif op==0x63:reg[aa]=self.static.get(fs[w[pc+1]],0);pc+=2
    elif op==0x6a:self.static[fs[w[pc+1]]]=reg[aa];pc+=2
    elif op in range(0x6e,0x73) or op in range(0x74,0x79):
     target=ms[w[pc+1]];n=bb if op<0x74 else aa
     if op<0x74:rr=[(w[pc+2]>>(i*4))&15 for i in range(4)]+[a];rr=rr[:n]
     else:rr=list(range(w[pc+2],w[pc+2]+n))
     assert len(rr)==len(target[2][1])+(op not in (0x71,0x77)) and n<=outs,(m,target,rr)
     argv=[reg[i] for i in rr];res=self.run(target,argv) if target in methods else self.api(target,argv,op in (0x71,0x77));pc+=3
    elif op==0xb0:reg[a]+=reg[bb];pc+=1
    elif op in (0xd8,0xdc,0xdd):x=reg[w[pc+1]&255];y=sx(w[pc+1]>>8,8);reg[aa]=x+y if op==0xd8 else x%y if op==0xdc else x&y;pc+=2
    else:raise AssertionError((m,hex(op),pc))
   except JErr as e:
    handler=None
    for a0,b0,arr,ca in tries:
     if a0<=q<b0:handler=arr[0][1] if arr else ca;break
    if handler is None:raise
    err=e;pc=handler
  raise AssertionError((m,'fell off'))
 def api(self,m,a,st):
  c,n,(r,p)=m;obj=None if st else a[0];v=a if st else a[1:]
  if n=='<init>':
   if c=='Ljava/lang/StringBuilder;':obj.value=''
   elif c=='Ljava/io/ByteArrayOutputStream;':obj.value=bytearray()
   elif c=='Lorg/json/JSONObject;':
    try:obj.value=json.loads(v[0])
    except Exception as e:raise JErr(str(e))
   elif c=='Landroid/content/Intent;':obj.action=v[0];obj.flags=0;obj.extras={};obj.data=None
   elif c=='Ljava/lang/Thread;':obj.job=v[0]
   elif c==IO:obj.value=v[0]
   return None
  if c==S:
   if n=='equals':return obj==v[0]
   if n=='concat':return obj+v[0]
   if n=='matches':return re.fullmatch(v[0],obj) is not None
   if n=='valueOf':return str(v[0])
   if n=='getBytes':return obj.encode('utf8')
   if n=='isEmpty':return obj==''
  if c=='Lorg/json/JSONObject;':
   if n=='quote':return json.dumps(v[0],ensure_ascii=False)
   if n=='getString':
    if v[0] not in obj.value:raise JErr('missing field')
    return str(obj.value[v[0]])
  if c=='Ljava/lang/StringBuilder;':
   if n=='append':obj.value+=v[0];return obj
   if n=='toString':return obj.value
  if c==EX and n=='toString':return str(obj)
  if c==URI:
   if n=='parse':return J(URI,value=v[0])
   if n=='equals':return isinstance(v[0],J) and obj.value==v[0].value
   if n=='toString':return obj.value
  if n=='getSharedPreferences':return J('prefs')
  if c=='Landroid/content/SharedPreferences;':
   if n in ('getInt','getString'):return self.prefs.get(v[0],v[1])
   if n=='edit':return J('editor',set={},remove=[])
  if c=='Landroid/content/SharedPreferences$Editor;':
   if n in ('putInt','putString'):obj.set[v[0]]=v[1];return obj
   if n=='remove':obj.remove.append(v[0]);return obj
   if n=='commit':
    if self.failCommit:return False
    self.prefs.update(obj.set)
    for k in obj.remove:self.prefs.pop(k,None)
    return True
  if n=='getContentResolver':return J('resolver')
  if n=='getPersistedUriPermissions':return [J('Landroid/content/UriPermission;',value=k,flags=f) for k,f in self.grants.items()]
  if n=='takePersistableUriPermission':self.grants[v[0].value]=v[1];return None
  if n=='releasePersistableUriPermission':self.grants.pop(v[0].value,None);return None
  if n=='iterator':return J('iterator',values=list(obj),i=0)
  if n=='hasNext':return obj.i<len(obj.values)
  if n=='next':r=obj.values[obj.i];obj.i+=1;return r
  if n=='getUri':return J(URI,value=obj.value)
  if n=='isReadPermission':return bool(obj.flags&1)
  if n=='isWritePermission':return bool(obj.flags&2)
  if c=='Landroid/provider/DocumentsContract;':
   if n=='isTreeUri':return '/tree/' in v[0].value
   if n=='getTreeDocumentId':return v[0].value.split('/tree/')[1].split('/')[0]
   if n=='buildDocumentUriUsingTree':return J(URI,value=v[0].value+'/document/'+v[1])
   if n=='createDocument':
    if self.failCreate:raise JErr('create failure')
    self.created+=1;u=v[1].value+'/'+str(self.created)+':'+v[3];self.files[u]=b'';return J(URI,value=u)
   if n=='deleteDocument':
    if self.failDelete:raise JErr('delete failure')
    return self.files.pop(v[1].value,None) is not None
  if c=='Landroid/content/Intent;':
   if n=='addFlags':obj.flags|=v[0];return obj
   if n=='getFlags':return obj.flags
   if n=='getData':return obj.data
   if n in ('addCategory','setType','putExtra'):return obj
  if n=='startActivityForResult':self.pickers.append((v[0],v[1]));return None
  if n=='openOutputStream':return J('out',uri=v[0].value)
  if n=='openInputStream':
   if v[0].value not in self.files:raise JErr('missing file')
   return J('in',value=self.files[v[0].value]+(b'bad' if self.failReadback else b''),pos=0)
  if c=='Ljava/io/OutputStream;':
   if n=='write':
    self.files[obj.uri]=v[0][:10] if self.failWrite else v[0]
    if self.failWrite:raise JErr('write failure')
    return None
   if n in ('close','flush'):return None
  if c=='Ljava/io/InputStream;':
   if n=='close':return None
   if n=='read':
    if obj.pos>=len(obj.value):return -1
    data=obj.value[obj.pos:obj.pos+len(v[0])];v[0][:len(data)]=data;obj.pos+=len(data);return len(data)
  if c=='Ljava/io/ByteArrayOutputStream;':
   if n=='write':obj.value.extend(v[0][v[1]:v[1]+v[2]]);return None
   if n=='toString':return obj.value.decode('utf8')
  if n=='confirm':obj.value=v[0];return None
  if n=='evaluateJavascript':self.events.append(v[0]);return None
  if n=='start' and c=='Ljava/lang/Thread;':self.jobs.append(obj.job);return None
  if n=='runOnUiThread':self.method(v[0].t,'run',v[0]);return None
  if n=='onActivityResult':return None
  if n=='onJsPrompt':return False
  raise AssertionError(('unknown Android mock API',m,a))
 def prompt(self,name,payload='',url='file:///android_asset/game/offline.html'):
  result=J('prompt');chrome=J(C);chrome.fields[(C,'owner',A)]=self.activity
  r=self.method(C,'onJsPrompt',chrome,self.web,url,name,payload,result)
  return result.value if r else None
 def pick(self,tree,flags=195,code=-1):
  intent=J('Landroid/content/Intent;',data=J(URI,value=tree),flags=flags);self.method(A,'onActivityResult',self.activity,9003,code,intent)
 def write(self,i,text=None):
  data=json.dumps({'name':f'KinShoppingMall_Beta2_D{i}_1797277000000_{i:08x}.json','text':text or json.dumps({'day':i,'text':'繁體中文 🐈'},ensure_ascii=False)},ensure_ascii=False)
  return self.prompt('kin.backup.write',data)
 def complete(self):self.method(self.jobs[0].t,'run',self.jobs.pop(0));return self.events[-1]
vm=Vm();ok(vm.prompt('kin.backup.status')=='unconfigured','unconfigured native folder status');ok(vm.prompt('kin.backup.status',url='https://evil.test/') is None,'new bridge rejects nonlocal URL');ok(vm.prompt('kin.backup.directory')=='started' and vm.pickers[-1][0].action=='android.intent.action.OPEN_DOCUMENT_TREE' and vm.pickers[-1][0].flags==195,'native OPEN_DOCUMENT_TREE request and flags');tree='content://provider/tree/local';vm.pick(tree,code=0);ok('backup_dir_cancel' in vm.events[-1] and vm.prompt('kin.backup.status')=='unconfigured','directory cancellation preserves configuration');vm.pick(tree,flags=1);ok('backup_dir_error' in vm.events[-1] and not vm.grants,'read-only grant rejected');vm.pick(tree);ok(vm.prompt('kin.backup.status')==tree and vm.grants[tree]==3 and 'backup_dir' in vm.events[-1],'native directory persisted authorization');vm.activity=J(A);vm.activity.fields[(A,'web','Landroid/webkit/WebView;')]=vm.web;ok(vm.prompt('kin.backup.status')==tree,'new Activity loads persisted tree');
for i in range(30):assert vm.write(i)=='started';assert 'OK|' in vm.complete()
ok(len(vm.files)==30 and vm.prefs[tree+'#next']==0,'30 native external files and ring wraps');old=dict(vm.files);vm.failWrite=True;ok(vm.write(31)=='started' and 'backup_error' in vm.complete() and vm.files==old,'failed write removes partial file, preserves prior 30');vm.failWrite=False;vm.failReadback=True;ok(vm.write(32)=='started' and 'backup_error' in vm.complete() and vm.files==old,'readback mismatch keeps all prior files');vm.failReadback=False;vm.failCreate=True;ok(vm.write(33)=='started' and 'backup_error' in vm.complete() and vm.files==old,'provider create failure preserves old files');vm.failCreate=False;ok(vm.write(34)=='started' and vm.write(35).startswith('error:') and 'OK|' in vm.complete(),'one worker process lock rejects parallel writes');ok(len(vm.files)==30 and len(set(old)-set(vm.files))==1 and vm.prefs[tree+'#next']==1,'verified new document retires exactly one tracked old file');vm.failCommit=True;old=dict(vm.files);ok(vm.write(36)=='started' and 'WARN|' in vm.complete() and set(old)<=set(vm.files),'metadata commit failure never deletes old file');vm.failCommit=False;vm.failDelete=True;old=dict(vm.files);ok(vm.write(37)=='started' and 'WARN|' in vm.complete() and set(old)<=set(vm.files),'rotation delete failure reports warning and preserves verified new JSON');vm.failDelete=False;ok(vm.write(38,'a'*(4*1024*1024+1))=='started' and 'backup_error' in vm.complete(),'oversized JSON rejected before file creation');ok(vm.prompt('kin.backup.write',json.dumps({'name':'../../file.json','text':'{}'}))=='started' and 'backup_error' in vm.complete(),'non-generated filename rejected');vm.grants.clear();ok(vm.prompt('kin.backup.status')=='unconfigured' and vm.write(39)=='started' and 'backup_error' in vm.complete(),'revoked permission refuses new write');vm.pick(tree);old=dict(vm.files);ok(vm.prompt('kin.backup.clear')=='cleared' and vm.prompt('kin.backup.status')=='unconfigured' and not vm.grants and vm.files==old,'clear folder revokes grant and preserves external files');vm.pick(tree);vm.pick('content://provider/tree/other');ok(tree not in vm.grants and vm.prompt('kin.backup.status')=='content://provider/tree/other','changing folder releases prior grant');
# Old picker still reached after new prefix and rejects untrusted origin.
ok(vm.prompt('kin.import.json')=='started' and vm.pickers[-1][1]==9001,'legacy import prompt unchanged');ok(vm.prompt('kin.export.json','{\"a\":1}')=='started' and vm.pickers[-1][1]==9002,'legacy export prompt unchanged');uri=J(URI,value='content://manual/json');intent=J('Landroid/content/Intent;',data=uri,flags=3);vm.method(A,'onActivityResult',vm.activity,9002,-1,intent);ok(vm.files[uri.value]==b'{"a":1}' and 'exported' in vm.events[-1],'legacy export result writes selected file');vm.method(A,'onActivityResult',vm.activity,9001,-1,intent);ok('imported' in vm.events[-1] and '\\"a\\"' in vm.events[-1],'legacy import returns selected text');print('DEX bridge mock tests complete; not ART/device verification.')
# Cross-layer regression: accept the exact name generated by the Beta 3 JS scheduler.
if len(sys.argv)>2:
 name=sys.argv[2]
 assert vm.prompt('kin.backup.write',json.dumps({'name':name,'text':'{"beta3":true}'}))=='started'
 ok('OK|'+name in vm.complete(),'native provider accepts actual Beta 3 scheduler filename')
# 1.0 codec leaves the native SAF wrapper unchanged; test exact large packed JSON byte transport.
if len(sys.argv)>3:
 from pathlib import Path
 text=Path(sys.argv[3]).read_text(encoding='utf8');outer=json.loads(text)
 assert outer['format']=='kin-offline-packed-1' and outer['bytes']>4*1024*1024 and len(text.encode('utf8'))<=4*1024*1024
 assert vm.prompt('kin.backup.write',json.dumps({'name':'KinShoppingMall_Beta2_D90_1797277000000_12345678.json','text':text}))=='started'
 ok('OK|' in vm.complete() and any(v==text.encode('utf8') for v in vm.files.values()),'native backup exact 1.0 packed JSON bytes and read-back')
 uri=J(URI,value='content://manual/large-packed');intent=J('Landroid/content/Intent;',data=uri,flags=3)
 assert vm.prompt('kin.export.json',text)=='started';vm.method(A,'onActivityResult',vm.activity,9002,-1,intent)
 ok(vm.files[uri.value]==text.encode('utf8') and 'exported' in vm.events[-1],'manual SAF export carries 1.0 packed data exactly')
 assert vm.prompt('kin.import.json')=='started';vm.method(A,'onActivityResult',vm.activity,9001,-1,intent)
 callback=vm.events[-1];args=callback.split('window.kinFileResult(')[-1].rstrip(';').removesuffix(')')
 ok(json.loads('['+args+']')==['imported',text],'manual SAF import preserves exact packed JSON text')
