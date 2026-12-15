#!/usr/bin/env python3
"""Extend the exact Beta1 DEX, preserving stock wrapper code and remapping all references.
No Android SDK is present. All new methods use public Android SDK APIs (API 21+).
"""
from pathlib import Path
import struct,hashlib,zlib,sys,zipfile
P=lambda f,*v:struct.pack('<'+f,*v)
U=lambda b,o:struct.unpack_from('<I',b,o)[0]
H=lambda b,o:struct.unpack_from('<H',b,o)[0]
def ul(n):
    out=bytearray()
    while n>=128:out.append((n&127)|128);n>>=7
    return bytes(out)+bytes([n])
def sl(n):
    out=bytearray()
    while True:
        x=n&127;n>>=7;done=(n==0 and not x&64) or (n==-1 and x&64);out.append(x if done else x|128)
        if done:return bytes(out)
def readleb(b,p,signed=False):
    n=0;shift=0
    while True:
        x=b[p];p+=1;n|=(x&127)<<shift;shift+=7
        if x<128:
            if signed and x&64:n-=1<<shift
            return n,p
        assert shift<35
V='V';Z='Z';I='I';S='Ljava/lang/String;';OBJ='Ljava/lang/Object;';A='Llocal/kin/shoppingmall/OfflineActivity;';C='Llocal/kin/shoppingmall/PickerChrome;';JOB='Llocal/kin/shoppingmall/BackupJob;';REPLY='Llocal/kin/shoppingmall/BackupReply;';ACT='Landroid/app/Activity;';CTX='Landroid/content/Context;';INT='Landroid/content/Intent;';URI='Landroid/net/Uri;';CR='Landroid/content/ContentResolver;';PREF='Landroid/content/SharedPreferences;';EDIT='Landroid/content/SharedPreferences$Editor;';DOC='Landroid/provider/DocumentsContract;';LIST='Ljava/util/List;';ITER='Ljava/util/Iterator;';PERM='Landroid/content/UriPermission;';JSP='Landroid/webkit/JsPromptResult;';JSON='Lorg/json/JSONObject;';EX='Ljava/lang/Exception;';IO='Ljava/io/IOException;';RUN='Ljava/lang/Runnable;';THREAD='Ljava/lang/Thread;';BYTES='[B'
strings=set();types=set();protos=set();methods=set();fields=set();defs={};classes={};classfields={}
def typ(t):types.add(t);strings.add(t);return t
def proto(r,p):
    typ(r);[typ(x) for x in p];pr=(r,tuple(p));protos.add(pr);strings.add(''.join('L' if x.startswith(('L','[')) else x for x in (r,*p)));return pr
def meth(c,n,r,*p):
    typ(c);strings.add(n);m=(c,n,proto(r,p));methods.add(m);return m
def fld(c,n,t,access=2):
    typ(c);typ(t);strings.add(n);f=(c,n,t);fields.add(f);classfields.setdefault(c,{})[f]=access;return f
class Code:
    def __init__(self,c,n,r,p,regs,access=1,direct=False):
        self.m=meth(c,n,r,*p);self.regs=regs;self.ins=len(p)+1;self.access=access;self.direct=direct;self.ops=[];self.labels={};self.tries=[];self.outs=0;self.pc=0;defs[self.m]=self
    def emit(self,*w):self.ops.append((self.pc,list(w)));self.pc+=len(w)
    def label(self,l):assert l not in self.labels;self.labels[l]=self.pc
    def call(self,k,c,n,r,p,rr):
        m=meth(c,n,r,*p);assert len(rr)<=5 and max(rr,default=0)<16;self.outs=max(self.outs,len(rr));a=list(rr)+[0]*(5-len(rr));self.emit({'virtual':0x6e,'super':0x6f,'direct':0x70,'static':0x71,'interface':0x72}[k]|(len(rr)<<12)|(a[4]<<8),('m',m),a[0]|a[1]<<4|a[2]<<8|a[3]<<12)
    def result(self,a,obj=False):self.emit((0x0c if obj else 0x0a)|(a<<8))
    def exception(self,a):self.emit(0x0d|(a<<8))
    def ret(self,a=None,obj=False):self.emit(0x0e if a is None else (0x11 if obj else 0x0f)|(a<<8))
    def const(self,a,b):self.emit(0x14|(a<<8),b&65535,(b>>16)&65535)
    def string(self,a,s):strings.add(s);self.emit(0x1a|(a<<8),('s',s))
    def new(self,a,t):typ(t);self.emit(0x22|(a<<8),('t',t))
    def iget(self,a,b,f):
        if classfields.get(f[0],{}).get(f,0)&8:self.emit(0x63|(a<<8),('f',f))
        else:self.emit((0x55 if f[2]==Z else 0x54)|(a<<8)|(b<<12),('f',f))
    def iput(self,a,b,f):
        if classfields.get(f[0],{}).get(f,0)&8:self.emit(0x6a|(a<<8),('f',f))
        else:self.emit((0x5c if f[2]==Z else 0x5b)|(a<<8)|(b<<12),('f',f))
    def ifz(self,a,l,op=0x38):self.emit(op|(a<<8),('br',l,self.pc))
    def iff(self,a,b,l,op=0x32):self.emit(op|(a<<8)|(b<<12),('br',l,self.pc))
    def goto(self,l):self.emit(0x29,('br',l,self.pc))
    def catch(self,start,end,handler,t=EX):typ(t);self.tries.append((start,end,[(t,handler)],None))
    def throw(self,a):self.emit(0x27|(a<<8))
    def cast(self,a,t):typ(t);self.emit(0x1f|(a<<8),('t',t))
    def move(self,a,b,obj=True):self.emit((0x07 if obj else 0x01)|(a<<8)|(b<<12))
    def error(self,a,b,text):self.new(a,IO);self.string(b,text);self.call('direct',IO,'<init>',V,[S],[a,b]);self.throw(a)
    def concat(self,d,a,b):self.call('virtual',S,'concat',S,[S],[a,b]);self.result(d,True)
    def svalue(self,d,a):self.call('static',S,'valueOf',S,[I],[a]);self.result(d,True)
    def length(self,d,a):self.emit(0x21|(d<<8)|(a<<12))
    def addlit(self,d,a,n):self.emit(0xd8|(d<<8),a|(n&255)<<8)
    def remlit(self,d,a,n):self.emit(0xdc|(d<<8),a|(n&255)<<8)
    def andlit(self,d,a,n):self.emit(0xdd|(d<<8),a|(n&255)<<8)
# Load exact original DEX. All old symbol references are replaced by symbolic IDs; all old branch offsets retained.
with zipfile.ZipFile(sys.argv[1]) as z:old=z.read('classes.dex')
assert old[:8]==b'dex\n035\0' and hashlib.sha1(old[32:]).digest()==old[12:32]
ss=[]
for i in range(U(old,56)):
    o=U(old,U(old,60)+4*i);n,o=readleb(old,o);s=old[o:old.index(b'\0',o)].decode();assert len(s.encode('utf-16le'))//2==n;ss.append(s);strings.add(s)
ts=[ss[U(old,U(old,68)+4*i)] for i in range(U(old,64))];types.update(ts)
def tlist(o):return tuple(ts[H(old,o+4+2*i)] for i in range(U(old,o))) if o else ()
ps=[]
for i in range(U(old,72)):
    sh,r,off=struct.unpack_from('<III',old,U(old,76)+12*i);ps.append(proto(ts[r],tlist(off)))
fs=[]
for i in range(U(old,80)):
    c,t,n=struct.unpack_from('<HHI',old,U(old,84)+8*i);f=(ts[c],ss[n],ts[t]);fs.append(f);fields.add(f)
ms=[]
for i in range(U(old,88)):
    c,p,n=struct.unpack_from('<HHI',old,U(old,92)+8*i);m=(ts[c],ss[n],ps[p]);ms.append(m);methods.add(m)
# original wrapper uses a small known instruction subset. fail closed on unknown opcode.
w1={0,1,4,7,0x0a,0x0b,0x0c,0x0d,0x0e,0x0f,0x10,0x11,0x12,0x21,0x27,0x28}|set(range(0xb0,0xd0))
w2={0x13,0x15,0x16,0x19,0x1a,0x1c,0x1f,0x20,0x22,0x23,0x29}|set(range(0x32,0x3e))|set(range(0x44,0x6e))|set(range(0x90,0xb0))|set(range(0xd0,0xe3))
w3={0x14,0x17,0x1b,0x24,0x25,0x26,0x2a,0x2b,0x2c}|set(range(0x6e,0x73))|set(range(0x74,0x79))
def loadcode(m,access,direct,o):
    regs,ins,outs,ntries,debug,n=struct.unpack_from('<4H2I',old,o);assert debug==0
    x=Code(m[0],m[1],m[2][0],m[2][1],regs,access,direct);assert x.ins==ins;x.outs=outs;words=list(struct.unpack_from('<'+str(n)+'H',old,o+16));i=0
    while i<n:
        op=words[i]&255;w=1 if op in w1 else 2 if op in w2 else 3 if op in w3 else 0;assert w,(m,op);seq=words[i:i+w]
        if op==0x1a:seq[1]=('s',ss[seq[1]])
        elif op in (0x1c,0x1f,0x20,0x22,0x23,0x24,0x25):seq[1]=('t',ts[seq[1]])
        elif 0x52<=op<=0x6d:seq[1]=('f',fs[seq[1]])
        elif 0x6e<=op<=0x78:seq[1]=('m',ms[seq[1]])
        x.emit(*seq);i+=w
    assert i==n
    if ntries:
        to=o+16+2*n+(2 if n%2 else 0);ho=to+8*ntries;count,p=readleb(old,ho);handlers={}
        for _ in range(count):
            off=p-ho;k,p=readleb(old,p,True);arr=[]
            for _ in range(abs(k)):t,p=readleb(old,p);h,p=readleb(old,p);arr.append((ts[t],h))
            ca=None
            if k<=0:ca,p=readleb(old,p)
            handlers[off]=(arr,ca)
        for j in range(ntries):
            a,l,h=struct.unpack_from('<IHH',old,to+8*j);arr,ca=handlers[h];x.tries.append((a,a+l,arr,ca))
    return x
for i in range(U(old,96)):
    c,acc,sup,ints,source,ann,off,static=struct.unpack_from('<8I',old,U(old,100)+32*i);assert not ann and not static;cl=ts[c];classes[cl]=(ts[sup],acc,tlist(ints));nums=[];p=off
    for _ in range(4):v,p=readleb(old,p);nums.append(v)
    assert nums[0]==0
    idx=0
    for j in range(nums[1]):d,p=readleb(old,p);idx+=d;ac,p=readleb(old,p);classfields.setdefault(cl,{})[fs[idx]]=ac
    for group,n in enumerate(nums[2:]):
        idx=0
        for j in range(n):
            d,p=readleb(old,p);idx+=d;ac,p=readleb(old,p);co,p=readleb(old,p);assert co;loadcode(ms[idx],ac,group==0,co)
# Prefix original callbacks. Original code remains byte-for-byte same aside from remapped references / translated try positions.
def prepend(m,prefix):
    x=defs[m];assert x.regs==prefix.regs and x.ins==prefix.ins
    shift=prefix.pc
    x.ops=prefix.ops+[(pc+shift,w) for pc,w in x.ops];x.labels={**prefix.labels,**{k:v+shift for k,v in x.labels.items()}};x.tries=prefix.tries+[(a+shift,b+shift,[(t,h+shift) for t,h in arr],None if ca is None else ca+shift) for a,b,arr,ca in x.tries];x.pc+=shift;x.outs=max(x.outs,prefix.outs)
def prefix_for(m):
    oldx=defs[m];x=Code(*[m[0],m[1],m[2][0],m[2][1],oldx.regs,oldx.access,oldx.direct]);defs[m]=oldx;return x
owner=next(f for f in fs if f[0]==C and f[1]=='owner');busy=fld(A,'backupBusy',Z,0x0a)
mp=next(m for m in ms if m[0]==C and m[1]=='onJsPrompt');x=prefix_for(mp);assert x.regs==11;x.iget(0,5,owner);x.call('virtual',A,'handleBackupPrompt',Z,[S,S,S,JSP],[0,7,8,9,10]);x.result(0);x.ifz(0,'oldPrompt');x.const(0,1);x.ret(0);x.label('oldPrompt');prepend(mp,x)
mr=next(m for m in ms if m[0]==A and m[1]=='onActivityResult');x=prefix_for(mr);assert x.regs==9;x.call('virtual',A,'handleDirectoryResult',Z,[I,I,INT],[5,6,7,8]);x.result(0);x.ifz(0,'oldResult');x.call('super',ACT,'onActivityResult',V,[I,I,INT],[5,6,7,8]);x.ret();x.label('oldResult');prepend(mr,x)
# Helpers: preferences and persisted tree permission validation.
x=Code(A,'backupPrefs',PREF,[],3,2,True);x.string(0,'kin_backup_v2');x.const(1,0);x.call('virtual',CTX,'getSharedPreferences',PREF,[S,I],[2,0,1]);x.result(0,True);x.ret(0,True)
x=Code(A,'backupTree',URI,[],7,2,True);x.call('direct',A,'backupPrefs',PREF,[],[6]);x.result(0,True);x.string(1,'tree');x.const(2,0);x.call('interface',PREF,'getString',S,[S,S],[0,1,2]);x.result(1,True);x.ifz(1,'none');x.call('static',URI,'parse',URI,[S],[1]);x.result(1,True);x.call('static',DOC,'isTreeUri',Z,[URI],[1]);x.result(0);x.ifz(0,'none');x.call('virtual',ACT,'getContentResolver',CR,[],[6]);x.result(0,True);x.call('virtual',CR,'getPersistedUriPermissions',LIST,[],[0]);x.result(0,True);x.call('interface',LIST,'iterator',ITER,[],[0]);x.result(0,True);x.label('loop');x.call('interface',ITER,'hasNext',Z,[],[0]);x.result(2);x.ifz(2,'none');x.call('interface',ITER,'next',OBJ,[],[0]);x.result(2,True);x.cast(2,PERM);x.call('virtual',PERM,'getUri',URI,[],[2]);x.result(3,True);x.call('virtual',URI,'equals',Z,[OBJ],[1,3]);x.result(3);x.ifz(3,'loop');x.call('virtual',PERM,'isReadPermission',Z,[],[2]);x.result(3);x.ifz(3,'none');x.call('virtual',PERM,'isWritePermission',Z,[],[2]);x.result(3);x.ifz(3,'none');x.ret(1,True);x.label('none');x.const(0,0);x.ret(0,True)
# choose directory (native persisted tree). Caller owns UI lock; no file operations performed here.
x=Code(A,'beginDirectory',V,[],5,2,True);x.iget(0,4,busy);x.ifz(0,'start');x.error(0,1,'Backup already running');x.label('start');x.new(0,INT);x.string(1,'android.intent.action.OPEN_DOCUMENT_TREE');x.call('direct',INT,'<init>',V,[S],[0,1]);x.const(1,195);x.call('virtual',INT,'addFlags',INT,[I],[0,1]);x.const(2,9003);x.call('virtual',ACT,'startActivityForResult',V,[INT,I],[4,0,2]);x.ret()
# Handle directory response. Keep prior configured URI on cancel or failure. No deleting user files.
x=Code(A,'handleDirectoryResult',Z,[I,I,INT],11);x.const(0,9003);x.iff(8,0,'ours');x.const(0,0);x.ret(0);x.label('ours');x.label('try');x.const(0,-1);x.iff(9,0,'cancel',0x33);x.ifz(10,'cancel');x.call('virtual',INT,'getData',URI,[],[10]);x.result(0,True);x.ifz(0,'cancel');x.call('static',DOC,'isTreeUri',Z,[URI],[0]);x.result(1);x.ifz(1,'invalid');x.call('virtual',INT,'getFlags',I,[],[10]);x.result(1);x.andlit(1,1,3);x.const(2,3);x.iff(1,2,'invalid',0x33);x.call('direct',A,'backupTree',URI,[],[7]);x.result(5,True);x.call('virtual',ACT,'getContentResolver',CR,[],[7]);x.result(2,True);x.call('virtual',CR,'takePersistableUriPermission',V,[URI,I],[2,0,1]);x.call('direct',A,'backupPrefs',PREF,[],[7]);x.result(2,True);x.call('interface',PREF,'edit',EDIT,[],[2]);x.result(2,True);x.string(3,'tree');x.call('virtual',URI,'toString',S,[],[0]);x.result(4,True);x.call('interface',EDIT,'putString',EDIT,[S,S],[2,3,4]);x.call('interface',EDIT,'commit',Z,[],[2]);x.result(3);x.ifz(3,'prefFail');x.ifz(5,'deliverDir');x.call('virtual',URI,'equals',Z,[OBJ],[0,5]);x.result(3);x.ifz(3,'deliverDir',0x39);x.call('direct',A,'releaseBackupTree',V,[URI],[7,5]);x.label('deliverDir');x.string(1,'backup_dir');x.call('direct',A,'deliver',V,[S,S],[7,1,4]);x.goto('done');x.label('cancel');x.string(1,'backup_dir_cancel');x.string(2,'');x.call('direct',A,'deliver',V,[S,S],[7,1,2]);x.goto('done');x.label('invalid');x.error(1,2,'Folder must grant read and write access');x.label('prefFail');x.error(1,2,'Could not save folder permission');x.label('end');x.label('done');x.const(0,1);x.ret(0);x.label('fail');x.exception(0);x.call('virtual',EX,'toString',S,[],[0]);x.result(2,True);x.string(1,'backup_dir_error');x.call('direct',A,'deliver',V,[S,S],[7,1,2]);x.const(0,1);x.ret(0);x.catch('try','end','fail')
# Revoke the previous SAF grant after changing/clearing configuration; do not delete files.
x=Code(A,'releaseBackupTree',V,[URI],4,2,True);x.ifz(3,'done');x.label('try');x.call('virtual',ACT,'getContentResolver',CR,[],[2]);x.result(0,True);x.const(1,3);x.call('virtual',CR,'releasePersistableUriPermission',V,[URI,I],[0,3,1]);x.label('end');x.label('done');x.ret();x.label('fail');x.exception(0);x.ret();x.catch('try','end','fail')
x=Code(A,'clearBackupFolder',V,[],5,2,True);x.iget(0,4,busy);x.ifz(0,'go');x.error(0,1,'Backup already running');x.label('go');x.call('direct',A,'backupTree',URI,[],[4]);x.result(3,True);x.call('direct',A,'backupPrefs',PREF,[],[4]);x.result(0,True);x.call('interface',PREF,'edit',EDIT,[],[0]);x.result(0,True);x.string(1,'tree');x.call('interface',EDIT,'remove',EDIT,[S],[0,1]);x.call('interface',EDIT,'commit',Z,[],[0]);x.result(1);x.ifz(1,'fail');x.call('direct',A,'releaseBackupTree',V,[URI],[4,3]);x.ret();x.label('fail');x.error(0,1,'Could not clear folder setting')
# worker launch, guard against concurrent native writes. Job never touches WebView directly.
for c in (JOB,REPLY):typ(c);typ(OBJ);typ(RUN);classes[c]=(OBJ,1,(RUN,))
jo=fld(JOB,'owner',A);jp=fld(JOB,'payload',S);ro=fld(REPLY,'owner',A);rk=fld(REPLY,'kind',S);rt=fld(REPLY,'text',S)
x=Code(A,'startBackup',V,[S],7,2,True);x.iget(0,5,busy);x.ifz(0,'go');x.error(0,1,'Backup already running');x.label('go');x.const(0,1);x.iput(0,5,busy);x.label('try');x.new(1,JOB);x.call('direct',JOB,'<init>',V,[A,S],[1,5,6]);x.new(2,THREAD);x.call('direct',THREAD,'<init>',V,[RUN],[2,1]);x.call('virtual',THREAD,'start',V,[],[2]);x.label('end');x.ret();x.label('fail');x.exception(1);x.const(0,0);x.iput(0,5,busy);x.throw(1);x.catch('try','end','fail')
# Route only exact local origin / four exact command names. All prior prompts go through untouched.
x=Code(A,'handleBackupPrompt',Z,[S,S,S,JSP],11);x.string(0,'file:///android_asset/game/offline.html');x.call('virtual',S,'equals',Z,[OBJ],[0,7]);x.result(1);x.ifz(1,'no');
# p0=6,url=7,message=8,payload=9,result=10
for msg,label in [('kin.backup.status','status'),('kin.backup.directory','directory'),('kin.backup.write','write'),('kin.backup.clear','clear')]:
    x.string(0,msg);x.call('virtual',S,'equals',Z,[OBJ],[0,8]);x.result(1);x.ifz(1,label,0x39)
x.label('no');x.const(0,0);x.ret(0);x.label('status');x.label('try');x.call('direct',A,'backupTree',URI,[],[6]);x.result(0,True);x.ifz(0,'unset');x.call('virtual',URI,'toString',S,[],[0]);x.result(0,True);x.goto('reply');x.label('unset');x.string(0,'unconfigured');x.goto('reply');x.label('directory');x.call('direct',A,'beginDirectory',V,[],[6]);x.string(0,'started');x.goto('reply');x.label('write');x.call('direct',A,'startBackup',V,[S],[6,9]);x.string(0,'started');x.goto('reply');x.label('clear');x.call('direct',A,'clearBackupFolder',V,[],[6]);x.string(0,'cleared');x.label('reply');x.label('end');x.call('virtual',JSP,'confirm',V,[S],[10,0]);x.const(0,1);x.ret(0);x.label('fail');x.exception(1);x.string(0,'error: ');x.call('virtual',EX,'toString',S,[],[1]);x.result(1,True);x.concat(0,0,1);x.call('virtual',JSP,'confirm',V,[S],[10,0]);x.const(0,1);x.ret(0);x.catch('try','end','fail')
# Write new external document, verify exact contents, then commit ring metadata and retire tracked old file.
# p0=v14,p1=v15. No path concatenation or access to unselected directory. DocumentsContract handles URI.
x=Code(A,'writeAutoBackup',S,[S],16);x.call('direct',A,'backupTree',URI,[],[14]);x.result(1,True);x.ifz(1,'noFolder');x.call('direct',A,'backupPrefs',PREF,[],[14]);x.result(0,True);x.call('virtual',URI,'toString',S,[],[1]);x.result(2,True);x.new(3,JSON);x.call('direct',JSON,'<init>',V,[S],[3,15]);x.string(12,'name');x.call('virtual',JSON,'getString',S,[S],[3,12]);x.result(4,True);x.string(12,r'KinShoppingMall_Beta2_D[0-9]{1,10}_[0-9]{13}_[0-9a-f]{8}\.json');x.call('virtual',S,'matches',Z,[S],[4,12]);x.result(12);x.ifz(12,'invalid');x.string(12,'text');x.call('virtual',JSON,'getString',S,[S],[3,12]);x.result(5,True);x.string(12,'UTF-8');x.call('virtual',S,'getBytes',BYTES,[S],[5,12]);x.result(12,True);x.length(12,12);x.const(13,4194304);x.iff(12,13,'large',0x36);x.call('virtual',ACT,'getContentResolver',CR,[],[14]);x.result(6,True);x.call('static',DOC,'getTreeDocumentId',S,[URI],[1]);x.result(7,True);x.call('static',DOC,'buildDocumentUriUsingTree',URI,[URI,S],[1,7]);x.result(7,True)
# prefs key = tree URI + marker; rotation is per authorized tree and per install.
x.string(12,'#next');x.concat(3,2,12);x.const(12,0);x.call('interface',PREF,'getInt',I,[S,I],[0,3,12]);x.result(8);x.ifz(8,'slotZero',0x3a);x.const(12,30);x.iff(8,12,'slotZero',0x35);x.goto('slot');x.label('slotZero');x.const(8,0);x.label('slot');x.string(12,'#slot');x.concat(9,2,12);x.svalue(12,8);x.concat(9,9,12);x.string(12,'');x.call('interface',PREF,'getString',S,[S,S],[0,9,12]);x.result(10,True);x.string(12,'application/json');x.call('static',DOC,'createDocument',URI,[CR,URI,S,S],[6,7,12,4]);x.result(11,True);x.ifz(11,'createFail');x.call('virtual',URI,'toString',S,[],[11]);x.result(12,True);x.call('virtual',S,'equals',Z,[OBJ],[12,10]);x.result(12);x.ifz(12,'verifyTry');x.error(12,13,'Provider reused previous document; no write performed');
x.label('verifyTry');x.call('direct',A,'writeJson',V,[URI,S],[14,11,5]);x.call('direct',A,'readJson',S,[URI],[14,11]);x.result(12,True);x.call('virtual',S,'equals',Z,[OBJ],[5,12]);x.result(12);x.ifz(12,'mismatch');x.goto('verified');x.label('mismatch');x.error(12,13,'External JSON read-back differs');x.label('verifyEnd');
x.label('verified');x.label('metaTry');x.call('interface',PREF,'edit',EDIT,[],[0]);x.result(0,True);x.call('virtual',URI,'toString',S,[],[11]);x.result(12,True);x.call('interface',EDIT,'putString',EDIT,[S,S],[0,9,12]);x.addlit(8,8,1);x.remlit(8,8,30);x.call('interface',EDIT,'putInt',EDIT,[S,I],[0,3,8]);x.call('interface',EDIT,'commit',Z,[],[0]);x.result(12);x.ifz(12,'metaWarn');x.label('metaEnd');x.ifz(10,'ok');x.call('virtual',S,'isEmpty',Z,[],[10]);x.result(12);x.ifz(12,'cleanupTry',0x38);x.goto('ok');
x.label('cleanupTry');x.call('static',URI,'parse',URI,[S],[10]);x.result(12,True);x.call('virtual',URI,'equals',Z,[OBJ],[11,12]);x.result(13);x.ifz(13,'deleteOld');x.goto('ok');x.label('deleteOld');x.call('static',DOC,'deleteDocument',Z,[CR,URI],[6,12]);x.result(13);x.ifz(13,'cleanupWarn');x.label('cleanupEnd');x.label('ok');x.string(12,'OK|');x.concat(0,12,4);x.ret(0,True)
x.label('metaWarn');x.string(12,'WARN|Verified JSON; rotation metadata not saved: ');x.concat(0,12,4);x.ret(0,True);x.label('cleanupWarn');x.string(12,'WARN|Verified JSON; old tracked backup could not be deleted: ');x.concat(0,12,4);x.ret(0,True)
x.label('verifyFail');x.exception(13);x.label('partialTry');x.call('static',DOC,'deleteDocument',Z,[CR,URI],[6,11]);x.label('partialEnd');x.throw(13);x.label('partialFail');x.exception(12);x.throw(13)
x.label('metaFail');x.exception(12);x.goto('metaWarn');x.label('cleanupFail');x.exception(12);x.goto('cleanupWarn')
for label,msg in [('noFolder','No persisted read/write folder permission'),('invalid','Invalid generated backup filename'),('large','JSON exceeds 4 MiB; no file changed'),('createFail','Document provider did not create a file')]:x.label(label);x.error(12,13,msg)
x.catch('verifyTry','verifyEnd','verifyFail');x.catch('metaTry','metaEnd','metaFail');x.catch('cleanupTry','cleanupEnd','cleanupFail');x.catch('partialTry','partialEnd','partialFail')
# Worker and UI reply. onUiThread completion resets native lock and calls original safe JSON-quoted callback.
# Correlate callbacks to the generated filename, even after WebView reload/Activity recreation.
x=Code(A,'backupRequestName',S,[S],5);x.label('try');x.new(0,JSON);x.call('direct',JSON,'<init>',V,[S],[0,4]);x.string(1,'name');x.call('virtual',JSON,'getString',S,[S],[0,1]);x.result(0,True);x.label('end');x.ret(0,True);x.label('fail');x.exception(0);x.string(0,'unknown');x.ret(0,True);x.catch('try','end','fail')
x=Code(JOB,'<init>',V,[A,S],3,0x10001,True);x.call('direct',OBJ,'<init>',V,[],[0]);x.iput(1,0,jo);x.iput(2,0,jp);x.ret()
x=Code(JOB,'run',V,[],7);x.iget(0,6,jo);x.iget(1,6,jp);x.label('try');x.call('virtual',A,'writeAutoBackup',S,[S],[0,1]);x.result(2,True);x.string(3,'backup_done');x.label('end');x.goto('post');x.label('fail');x.exception(2);x.call('virtual',EX,'toString',S,[],[2]);x.result(2,True);x.call('virtual',A,'backupRequestName',S,[S],[0,1]);x.result(4,True);x.string(5,'|');x.concat(4,4,5);x.concat(2,4,2);x.string(3,'backup_error');x.label('post');x.new(4,REPLY);x.call('direct',REPLY,'<init>',V,[A,S,S],[4,0,3,2]);x.call('virtual',ACT,'runOnUiThread',V,[RUN],[0,4]);x.ret();x.catch('try','end','fail')
x=Code(REPLY,'<init>',V,[A,S,S],4,0x10001,True);x.call('direct',OBJ,'<init>',V,[],[0]);x.iput(1,0,ro);x.iput(2,0,rk);x.iput(3,0,rt);x.ret()
x=Code(REPLY,'run',V,[],4);x.iget(0,3,ro);x.iget(1,3,rk);x.iget(2,3,rt);x.call('virtual',A,'replyBackup',V,[S,S],[0,1,2]);x.ret()
x=Code(A,'replyBackup',V,[S,S],4);x.const(0,0);x.iput(0,1,busy);x.call('direct',A,'deliver',V,[S,S],[1,2,3]);x.ret()
# Reassemble DEX sorted IDs, code items, catch handler lists, class data, type lists, map, checksums.
ss=sorted(strings);si={s:i for i,s in enumerate(ss)};ts=sorted(types,key=si.get);ti={s:i for i,s in enumerate(ts)};ps=sorted(protos,key=lambda p:(ti[p[0]],tuple(ti[t] for t in p[1])));pi={p:i for i,p in enumerate(ps)};fs=sorted(fields,key=lambda f:(ti[f[0]],si[f[1]],ti[f[2]]));fi={f:i for i,f in enumerate(fs)};ms=sorted(methods,key=lambda m:(ti[m[0]],si[m[1]],pi[m[2]]));mi={m:i for i,m in enumerate(ms)};cs=sorted(classes,key=ti.get);idx={'s':si,'t':ti,'m':mi,'f':fi}
so=0x70;to=so+4*len(ss);po=to+4*len(ts);fo=po+12*len(ps);mo=fo+8*len(fs);co=mo+8*len(ms);dataoff=co+32*len(cs);b=bytearray(dataoff);maps=[]
def align():b.extend(b'\0'*((-len(b))%4))
def addmap(t,n,o):
    if n:maps.append((t,n,o))
for t,n,o in [(0,1,0),(1,len(ss),so),(2,len(ts),to),(3,len(ps),po),(4,len(fs),fo),(5,len(ms),mo),(6,len(cs),co)]:addmap(t,n,o)
lists={};start=len(b)
for a in [p[1] for p in ps]+[v[2] for v in classes.values()]:
    if a and a not in lists:align();lists[a]=len(b);b.extend(P('I',len(a))+b''.join(P('H',ti[x]) for x in a));align()
addmap(0x1001,len(lists),start);start=len(b)
for i,s in enumerate(ss):struct.pack_into('<I',b,so+4*i,len(b));b.extend(ul(len(s.encode('utf-16le'))//2)+s.encode('utf8')+b'\0')
addmap(0x2002,len(ss),start);align();start=len(b);offset={}
for m,x in sorted(defs.items(),key=lambda a:mi[a[0]]):
    align();offset[m]=len(b);words=[];boundaries={pc for pc,w in x.ops}|{x.pc}
    for pc,seq in x.ops:
        assert pc==len(words),(m,pc,len(words))
        for v in seq:
            if isinstance(v,tuple):
                if v[0]=='br':dest=x.labels[v[1]];assert dest in boundaries and dest!=pc;v=(dest-v[2])&65535
                else:v=idx[v[0]][v[1]]
            words.append(v)
    assert len(words)==x.pc
    b.extend(P('4H2I',x.regs,x.ins,x.outs,len(x.tries),0,len(words)));b.extend(b''.join(P('H',w) for w in words))
    if x.tries:
        if len(words)%2:b.extend(b'\0\0')
        at=lambda k:x.labels[k] if isinstance(k,str) else k
        tries=sorted([(at(a),at(e),[(t,at(h)) for t,h in arr],None if ca is None else at(ca)) for a,e,arr,ca in x.tries]);hl=bytearray(ul(len(tries)));items=[];last=-1
        for a,e,arr,ca in tries:
            assert last<=a<e<=len(words) and a in boundaries and e in boundaries;last=e;ho=len(hl);hl.extend(sl(-len(arr) if ca is not None else len(arr)))
            for t,h in arr:assert h in boundaries;hl.extend(ul(ti[t])+ul(h))
            if ca is not None:hl.extend(ul(ca))
            items.append(P('IHH',a,e-a,ho))
        b.extend(b''.join(items)+hl)
addmap(0x2001,len(defs),start);start=len(b);classoffs={}
for c in cs:
    classoffs[c]=len(b);f=sorted(classfields.get(c,{}),key=fi.get);dm=sorted((m for m in defs if m[0]==c and defs[m].direct),key=mi.get);vm=sorted((m for m in defs if m[0]==c and not defs[m].direct),key=mi.get);static=[q for q in f if classfields[c][q]&8];inst=[q for q in f if not classfields[c][q]&8];b.extend(ul(len(static))+ul(len(inst))+ul(len(dm))+ul(len(vm)))
    for group in [static,inst]:
        last=0
        for q in group:b.extend(ul(fi[q]-last)+ul(classfields[c][q]));last=fi[q]
    for group in [dm,vm]:
        last=0
        for m in group:b.extend(ul(mi[m]-last)+ul(defs[m].access)+ul(offset[m]));last=mi[m]
addmap(0x2000,len(cs),start);align();mapoff=len(b);addmap(0x1000,1,mapoff);maps.sort(key=lambda x:x[2]);b.extend(P('I',len(maps))+b''.join(P('HHII',t,0,n,o) for t,n,o in maps))
for i,t in enumerate(ts):struct.pack_into('<I',b,to+4*i,si[t])
for i,(r,p) in enumerate(ps):struct.pack_into('<III',b,po+12*i,si[''.join('L' if x.startswith(('L','[')) else x for x in (r,*p))],ti[r],lists.get(p,0))
for i,(c,n,t) in enumerate(fs):struct.pack_into('<HHI',b,fo+8*i,ti[c],ti[t],si[n])
for i,(c,n,p) in enumerate(ms):struct.pack_into('<HHI',b,mo+8*i,ti[c],pi[p],si[n])
for i,c in enumerate(cs):sup,ac,interfaces=classes[c];struct.pack_into('<8I',b,co+32*i,ti[c],ac,ti[sup],lists.get(interfaces,0),0xffffffff,0,classoffs[c],0)
b[:8]=b'dex\n035\0';struct.pack_into('<20I',b,32,len(b),0x70,0x12345678,0,0,mapoff,len(ss),so,len(ts),to,len(ps),po,len(fs),fo,len(ms),mo,len(cs),co,len(b)-dataoff,dataoff);b[12:32]=hashlib.sha1(b[32:]).digest();struct.pack_into('<I',b,8,zlib.adler32(b[12:])&0xffffffff)
Path(sys.argv[2]).write_bytes(b);print('DEX',len(b),'classes',len(cs),'methods',len(ms),'implemented',len(defs),'old',len(old))
