// Exercise the 1.8 frame-cost changes against the compiled engine; no WebGL device is involved.
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path');
const input=process.argv[2],engine=process.argv[3],base=JSON.parse(fs.readFileSync(input,'utf8')).save;
const elem=()=>({style:{},appendChild(){},removeChild(){},setAttribute(){},getAttribute(){return null},addEventListener(){},removeEventListener(){},getContext(){return null},canPlayType(){return ''},children:[]});
const ctx={DOMParser:function(){},console:{...console,log:(...a)=>{if(a[0]==='PASS')console.log(...a)}},setTimeout:()=>1,clearTimeout,setInterval:()=>1,clearInterval,performance,TextEncoder,TextDecoder,btoa,atob,location:{href:'file:///android_asset/game/offline.html',protocol:'file:',search:'',host:'',hostname:''},navigator:{userAgent:'Android Chrome',language:'zh-TW'},document:{createElement:elem,createElementNS:elem,body:elem(),head:elem(),documentElement:elem(),addEventListener(){},removeEventListener(){},getElementsByTagName(){return [elem()]},getElementById(){return null},hidden:false},localStorage:{getItem(){return null},setItem(){},removeItem(){}},addEventListener(){},removeEventListener(){},XMLHttpRequest:function(){},Image:function(){},Audio:function(){},screen:{width:720,height:1280}};
ctx.window=ctx;ctx.global=ctx;ctx.self=ctx;vm.createContext(ctx);
for(const n of ['promise.min.js','egret.min.js','egret.web.min.js','game.min.js','tween.min.js','assetsmanager.min.js','custom.js','main.min_b522e809.js'])vm.runInContext(fs.readFileSync(path.join(engine,n),'utf8'),ctx,{filename:n});
ctx.conf=fs.readFileSync(path.join(engine,'total_config.json'),'utf8');ctx.saved=JSON.stringify({format:'kin-offline-save-1',save:base});const run=x=>vm.runInContext(x,ctx);
run(`var cfg=JSON.parse(conf);cfg.channel='web';var core=YHCoreConfigs.createFromJson(cfg);ConfigManager.instance.coreConfig=core;GamePlatform.instance.mTotalConfig=cfg;var save=JSON.parse(saved).save;var mem={local:JSON.stringify(save)};egret.localStorage.getItem=k=>mem[k]||null;egret.localStorage.setItem=(k,v)=>{mem[k]=v;return true};`);
run(`egret.localStorage.removeItem=k=>{delete mem[k]};var reads=0;{const g=egret.localStorage.getItem;egret.localStorage.getItem=k=>{if(k==='local')reads++;return g(k)};}
var StockManager=function(){this.drawData=[];this.drawDataLen=0};Object.assign(StockManager.prototype,egret.web.WebGLDrawCmdManager.prototype);`);
const name=process.env.KIN_FRAME_SOURCE||'offline_release18.js';
let source=fs.readFileSync(path.join(__dirname,name),'utf8');
assert.equal(source.split('  function installPanel(){').length,2);
source=source.replace('  function installPanel(){','window.test18={read,get8,setTick(v){onlineTick8=v}};\n  function installPanel(){');
vm.runInContext(source,ctx,{filename:name});
run(`var t=test18,clone=x=>JSON.parse(JSON.stringify(x)),base=JSON.parse(saved).save,clock=Date.UTC(2026,11,22,5);
Date.now=()=>clock;var ok=(v,n)=>{if(!v)throw Error(n);console.log('PASS',n)};
var gift=new YHOnlineGiftMananger(null),left=()=>gift.getOnlineLeftTime();
// Reference: the exact 1.7 formula, parsing on every call.
var tick=clock;t.setTick(tick);
var reference=()=>{const s=JSON.parse(mem.local||'null');if(!s)return null;const w=t.get8(s);return w.onlineClaims>=4?null:Math.max(0,(w.onlineClaims+1)*300-w.online-(document.hidden?0:Math.max(0,Math.min(10,Math.floor((Date.now()-tick)/1000)))));};
var store=(online,claims)=>{const s=clone(base),w=t.get8(s);w.online=online;w.onlineClaims=claims;egret.localStorage.setItem('local',JSON.stringify(s));};`);
run(`store(0,0);reads=0;for(let i=0;i<1000;i++)left();ok(reads<=1,'1000 countdown calls read the save at most once');
var same=true;for(const claims of [0,1,2,3,4])for(const online of [0,299,300,301,1199,5000]){store(online,claims);if(left()!==reference())same=false;}
ok(same,'every saved claim/online state matches the 1.7 formula immediately after a write');
store(100,0);same=true;for(let i=0;i<26;i++){clock+=700;if(left()!==reference())same=false;}ok(same&&left()===190,'countdown stays live between saves and keeps the ten-second bound');
document.hidden=true;ok(left()===reference()&&left()===200,'hidden page grants no foreground seconds');document.hidden=false;
store(250,2);left();clock+=86400000;ok(left()===reference(),'UTC day rollover is recomputed');
store(0,0);left();{const s=clone(base),w=t.get8(s);w.online=120;mem.local=JSON.stringify(s);}clock+=1000;ok(left()===reference(),'a write that bypasses the wrapper is noticed within one second');
clock-=3600000;ok(left()===reference(),'a clock moved backwards does not freeze the cached state');
store(10,1);var bytes=mem.local;left();ok(mem.local===bytes,'reading the countdown never modifies the save');
egret.localStorage.removeItem('local');ok(left()===null,'missing save returns null');
var threw=0;egret.localStorage.setItem('other','x');mem.local='{broken';clock+=1000;for(let i=0;i<2;i++)try{left();}catch(e){threw++;}ok(threw===2,'a corrupt save still raises on every call instead of being cached');
store(60,0);ok(left()===reference(),'countdown recovers after the save is valid again');`);
run(`var Manager=egret.web.WebGLDrawCmdManager,tex=i=>texs[i],texs=[{},{},{}];
var tint=(r,add=0)=>{const f=new egret.ColorMatrixFilter();f.matrix=[r,0,0,0,add,0,1,0,0,0,0,0,1,0,0,0,0,0,1,0];return f;};
// Expand to one record per primitive so that batching must preserve order, count and every GPU input.
var key=f=>f?f.type+JSON.stringify(f.$uniforms):'';
var expand=m=>{const out=[];for(let i=0;i<m.drawDataLen;i++){const d=m.drawData[i];if(d.type!==0){out.push([d.type,d.value,d.x,d.count]);continue;}for(let n=0;n<d.count;n++)out.push([0,texs.indexOf(d.texture),key(d.filter),d.filter?d.textureWidth:0,d.filter?d.textureHeight:0]);}return JSON.stringify(out);};
var both=f=>{const a=new StockManager(),b=new Manager();f(a);f(b);return [a,b,expand(a)===expand(b)];};
var one=tint(.5),r=both(m=>{for(let i=0;i<9;i++)m.pushDrawTexture(tex(0),2,one,64,64)});ok(r[2]&&r[0].drawDataLen===9&&r[1].drawDataLen===1&&r[1].drawData[0].count===18,'a tinted nine-slice becomes one draw call');
r=both(m=>{m.pushDrawTexture(tex(0),2,tint(.5),64,64);m.pushDrawTexture(tex(0),undefined,tint(.5),64,64)});ok(r[2]&&r[1].drawDataLen===1&&r[1].drawData[0].count===4,'separate filters with equal colours are merged');
var apart=(f,n)=>{const r=both(f);ok(r[2]&&r[0].drawDataLen===r[1].drawDataLen,n)};
apart(m=>{m.pushDrawTexture(tex(0),2,tint(.5),64,64);m.pushDrawTexture(tex(0),2,tint(.6),64,64)},'different colour matrices are kept apart');
apart(m=>{m.pushDrawTexture(tex(0),2,tint(.5),64,64);m.pushDrawTexture(tex(0),2,tint(.5,20),64,64)},'different colour offsets are kept apart');
apart(m=>{m.pushDrawTexture(tex(0),2,one,64,64);m.pushDrawTexture(tex(1),2,one,64,64)},'different textures are kept apart');
apart(m=>{m.pushDrawTexture(tex(0),2,one,64,64);m.pushDrawTexture(tex(0),2,one,32,64)},'different texture sizes are kept apart');
apart(m=>{m.pushDrawTexture(tex(0),2,one,64,64);m.pushSetBlend('lighter');m.pushDrawTexture(tex(0),2,one,64,64)},'a blend change still separates draws');
apart(m=>{m.pushDrawTexture(tex(0),2,one,64,64);m.pushEnableScissor(1,2,3,4);m.pushDrawTexture(tex(0),2,one,64,64)},'a scissor change still separates draws');
apart(m=>{m.pushDrawTexture(tex(0),2);m.pushDrawTexture(tex(0),2,one,64,64);m.pushDrawTexture(tex(0),2)},'filtered and plain draws are not mixed');
for(const f of [new egret.GlowFilter(),new egret.CustomFilter('v','f',{})])apart(m=>{m.pushDrawTexture(tex(0),2,f,64,64);m.pushDrawTexture(tex(0),2,f,64,64)},f.type+' filter keeps the stock path');
var seed=7,rnd=n=>(seed=(seed*1103515245+12345)&0x7fffffff)%n,filters=[null,one,tint(.5),tint(.6),tint(.5,20)],stock=0,merged=0,equal=true;
for(let c=0;c<200;c++){const ops=Array.from({length:80},()=>[rnd(12),rnd(3),rnd(5),1+rnd(5),rnd(2)]);const r=both(m=>{for(const [k,x,f,n,b] of ops){if(k===0)m.pushSetBlend(b?'lighter':'source-over');else if(k===1)m.pushDrawRect();else if(filters[f])m.pushDrawTexture(tex(x),n,filters[f],64,64);else m.pushDrawTexture(tex(x),n);}});equal=equal&&r[2];stock+=r[0].drawDataLen;merged+=r[1].drawDataLen;r[1].clear();equal=equal&&r[1].drawDataLen===0;}
ok(equal&&merged<stock,'200 random command streams keep the exact primitive order and GPU inputs');`);
console.log('PASS 1.8 frame performance suite');
