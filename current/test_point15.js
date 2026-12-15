'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path');
const input=process.argv[2],engine=process.argv[3];
const base=JSON.parse(fs.readFileSync(input,'utf8')).save;
// Full actual A9.1+A10+A11 source in the original engine, not a reimplementation of the old patch.
const elem=()=>({style:{},appendChild(){},removeChild(){},setAttribute(){},getAttribute(){return null},addEventListener(){},removeEventListener(){},getContext(){return null},canPlayType(){return ''},children:[]});const ctx={DOMParser:function(){},console,setTimeout:()=>1,clearTimeout, setInterval:()=>1,clearInterval,performance,TextEncoder,TextDecoder,btoa,atob,location:{href:'file:///android_asset/game/offline.html',protocol:'file:',search:'',host:'',hostname:''},navigator:{userAgent:'Android Chrome',language:'zh-TW'},document:{createElement:elem,createElementNS:elem,body:elem(),head:elem(),documentElement:elem(),addEventListener(){},removeEventListener(){},getElementsByTagName(){return [elem()]},getElementById(){return null},hidden:false},localStorage:{getItem(){return null},setItem(){},removeItem(){}},addEventListener(){},removeEventListener(){},XMLHttpRequest:function(){},Image:function(){},Audio:function(){},screen:{width:720,height:1280}};ctx.window=ctx;ctx.global=ctx;ctx.self=ctx;vm.createContext(ctx);
for(const n of ['promise.min.js','egret.min.js','egret.web.min.js','game.min.js','tween.min.js','assetsmanager.min.js','custom.js','main.min_b522e809.js'])vm.runInContext(fs.readFileSync(path.join(engine,n),'utf8'),ctx,{filename:n});ctx.conf=fs.readFileSync(path.join(engine,'total_config.json'),'utf8');ctx.saved=JSON.stringify({format:'kin-offline-save-1',save:base});const run=x=>vm.runInContext(x,ctx);
run(`var cfg=JSON.parse(conf);cfg.channel='web';var core=YHCoreConfigs.createFromJson(cfg);ConfigManager.instance.coreConfig=core;GamePlatform.instance.mTotalConfig=cfg;var save=JSON.parse(saved).save;var u=YHUserInfo.create(JSON.parse(JSON.stringify(save.data)));var pr=new YHDataProxyManager(new YHDataInfo(u,new YHTurnInfo()),core);var mem={local:JSON.stringify(save)};egret.localStorage.getItem=k=>mem[k]||null;var failKey=null;egret.localStorage.setItem=(k,v)=>{if(k===failKey)return false;mem[k]=v;return true};`);

const selected=process.env.KIN_POINT_SOURCE||'offline_release15.js';
const hooks="window.pointTest15={read,write,Kin10Core,KinBeta1,verifySave10,candidateB1,auto13Run,auto13Completed,auto13StopNow,dayLifecycleB1,auto13Commands,pointAdjust15:typeof pointAdjust15==='function'?pointAdjust15:null,pointAdjust15Backup:typeof POINT_ADJUST15_BACKUP==='undefined'?null:POINT_ADJUST15_BACKUP};\n  function installPanel(){";
let source=fs.readFileSync(path.join(__dirname,selected),'utf8').replace('  function installPanel(){',hooks);
vm.runInContext(source,ctx,{filename:selected});
ctx.setTimeout=(fn,ms)=>ms===0?setImmediate(fn):1;
run(`NotifyCenter.sendNotification=()=>{};Yield.once=async()=>{};GamePlatform.instance.openWait=()=>{};GamePlatform.instance.closeWait=()=>{};
var t=pointTest15,handler=new NetLocalHandler(), failures=[];
var check=(name,value)=>{if(value)console.log('PASS '+name);else{console.error('FAIL '+name);failures.push(name)}};
var copy=x=>JSON.parse(JSON.stringify(x));
var reset=(points=5)=>{let x=JSON.parse(saved).save;x.point=points;x.lastPointRestore=Math.floor(Date.now()/1000);x.__unknown15={keep:'unchanged'};mem.local=JSON.stringify(x);return x;};
var call=async(node,data={})=>{let cmd=new NetCommand(node,data);cmd.isWaitShow=false;cmd.callFinishFun=()=>{};await handler.sendAsync(cmd);return cmd.result;};
`);
(async()=>{await run(`(async()=>{
reset();
check('one-time correction script is available',typeof t.pointAdjust15==='function');
let negative=copy(t.read());negative.point=-5;let accepted=false;
try{accepted=t.Kin10Core.parse(JSON.stringify(negative)).point===-5}catch(_){}
check('negative point balance is a valid save',accepted);
let fractional=copy(t.read());fractional.point=1.5;accepted=false;try{accepted=t.Kin10Core.parse(JSON.stringify(fractional)).point===1.5}catch(_){}
check('previously valid finite fractional balance remains readable',accepted);
if(t.pointAdjust15){
 let original=reset(5),originalRaw=mem.local;
 let result=t.pointAdjust15(3),after=t.read();
 check('three specified offline days deduct exactly six points and allow debt',after.point===-1&&result.count===3&&result.deducted===6);
 check('one-time record is stored with the adjusted save',after.kinAssist?.pointAdjust15?.count===3&&after.kinAssist.pointAdjust15.deducted===6);
 check('correction preserves game data, user operations, unknown fields and time',JSON.stringify(after.data)===JSON.stringify(original.data)&&JSON.stringify(after.userOps)===JSON.stringify(original.userOps)&&after.__unknown15.keep==='unchanged'&&after.lastPointRestore===original.lastPointRestore);
 check('verified pre-correction backup preserves previous save',JSON.stringify(t.verifySave10(mem[t.pointAdjust15Backup]))===originalRaw);
 let savedRaw=mem.local,duplicate=false;try{t.pointAdjust15(3)}catch(_){duplicate=true}
 check('repeating the script cannot deduct twice',duplicate&&mem.local===savedRaw);
 check('negative save can be encoded, imported and used as a startup candidate',t.verifySave10(t.Kin10Core.encode(after)).point===-1&&t.candidateB1(mem.local).point===-1);
 let snapshot=t.Kin10Core.snapshot(after,'negative test');check('negative balance survives a validated history snapshot',t.Kin10Core.checkSnapshot(snapshot).point===-1);
 let recovered=copy(after);recovered.point=-6;recovered.lastPointRestore=10000;t.KinBeta1.pointRecovery(recovered,10600,300,100);
 check('negative balance recovers at the existing natural rate',recovered.point===-4&&recovered.lastPointRestore===10600);
 let stale=reset(5);stale.lastPointRestore=Math.floor(Date.now()/1000)-600;mem.local=JSON.stringify(stale);t.pointAdjust15(3);
 check('correction first accounts for accumulated natural recovery',t.read().point===1);
 for(const n of [0,-1,1.5,Number.NaN,Number.MAX_SAFE_INTEGER]){
  reset();let raw=mem.local,threw=false;try{t.pointAdjust15(n)}catch(_){threw=true}
  check('invalid correction count is refused without modifying the save',threw&&mem.local===raw);
 }
 reset();let raw=mem.local;failKey=t.pointAdjust15Backup;let refused=false;try{t.pointAdjust15(2)}catch(_){refused=true}failKey=null;
 check('backup failure prevents correction',refused&&mem.local===raw);
 reset();raw=mem.local;failKey='local';refused=false;try{t.pointAdjust15(2)}catch(_){refused=true}failKey=null;
 check('active-save failure does not consume the one-time correction',refused&&mem.local===raw);
 reset(5);t.pointAdjust15(3);let archive=await call(NetGetArchives.cmd);
 check('startup archive accepts and preserves negative balance',archive.ret===0&&archive.point===-1&&t.read().point===-1);
 let scene={mIsLoadFromLocal:true};await TestDayScene.prototype.loadFromLocal.call(scene);
 check('original startup path loads negative save without resetting it',scene.mIsLoadFromLocal===false&&t.read().point===-1&&t.read().kinAssist.pointAdjust15.count===3);
 let sessionProbe={refreshPoint:GameSession.prototype.refreshPoint};
 GameSession.prototype.setServerPoint.call(sessionProbe,{point:-7,lastPointRestore:GamePlatform.instance.serverTime});
 check('original session point synchronization keeps negative displayed balance',GameData.getInstance().serverPoint===-7&&GameData.getInstance().totalPoint===-7);
 check('original native gate does not open a day with negative points',(GameData.getInstance().totalPoint=-1,GameData.getInstance().isPointEnough()===false));
}
let closed=reset(12);closed.tTime=-1;closed.financials[String(closed.data.dayCount)]={};mem.local=JSON.stringify(closed);
let day=await call(NetDayStart.cmd);
check('new manual day costs twelve points',day.ret===0&&t.read().point===0);
closed=reset(11);closed.tTime=-1;closed.financials[String(closed.data.dayCount)]={};mem.local=JSON.stringify(closed);let raw=mem.local;
let low=await call(NetDayStart.cmd);
check('eleven points cannot open a new day',low.ret!==0&&mem.local===raw);
closed=reset(-1);closed.tTime=-1;closed.financials[String(closed.data.dayCount)]={};mem.local=JSON.stringify(closed);raw=mem.local;
let target=t.auto13Completed(closed)+1,sim=await t.auto13Run(target,{backup:false});
check('fast-forward stops safely while in debt',sim.count===0&&mem.local===raw);
})()`);
if(run('failures.length')){console.error('FAILED CASES:',run('failures.join(", ")'));process.exitCode=1;}else console.log('Point correction and 12-point regression suite passed.');
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
