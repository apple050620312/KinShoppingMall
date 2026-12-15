'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path');
const input=process.argv[2],engine=process.argv[3];
const base=JSON.parse(fs.readFileSync(input,'utf8')).save;
// Full actual A9.1+A10+A11 source in the original engine, not a reimplementation of the old patch.
const elem=()=>({style:{},appendChild(){},removeChild(){},setAttribute(){},getAttribute(){return null},addEventListener(){},removeEventListener(){},getContext(){return null},canPlayType(){return ''},children:[]});const ctx={DOMParser:function(){},console,setTimeout:()=>1,clearTimeout, setInterval:()=>1,clearInterval,performance,TextEncoder,TextDecoder,btoa,atob,location:{href:'file:///android_asset/game/offline.html',protocol:'file:',search:'',host:'',hostname:''},navigator:{userAgent:'Android Chrome',language:'zh-TW'},document:{createElement:elem,createElementNS:elem,body:elem(),head:elem(),documentElement:elem(),addEventListener(){},removeEventListener(){},getElementsByTagName(){return [elem()]},getElementById(){return null},hidden:false},localStorage:{getItem(){return null},setItem(){},removeItem(){}},addEventListener(){},removeEventListener(){},XMLHttpRequest:function(){},Image:function(){},Audio:function(){},screen:{width:720,height:1280}};ctx.window=ctx;ctx.global=ctx;ctx.self=ctx;vm.createContext(ctx);
for(const n of ['promise.min.js','egret.min.js','egret.web.min.js','game.min.js','tween.min.js','assetsmanager.min.js','custom.js','main.min_b522e809.js'])vm.runInContext(fs.readFileSync(path.join(engine,n),'utf8'),ctx,{filename:n});ctx.conf=fs.readFileSync(path.join(engine,'total_config.json'),'utf8');ctx.saved=JSON.stringify({format:'kin-offline-save-1',save:base});const run=x=>vm.runInContext(x,ctx);
run(`var cfg=JSON.parse(conf);cfg.channel='web';var core=YHCoreConfigs.createFromJson(cfg);ConfigManager.instance.coreConfig=core;GamePlatform.instance.mTotalConfig=cfg;var save=JSON.parse(saved).save;var u=YHUserInfo.create(JSON.parse(JSON.stringify(save.data)));var pr=new YHDataProxyManager(new YHDataInfo(u,new YHTurnInfo()),core);var mem={local:JSON.stringify(save)};egret.localStorage.getItem=k=>mem[k]||null;var failKey=null;egret.localStorage.setItem=(k,v)=>{if(k===failKey)return false;mem[k]=v;return true};`);


const selected=process.env.KIN_MAKEUP_SOURCE||'offline_release16.js';
const hooks="window.makeupTest16={read,write,Kin10Core,KinBeta1,verifySave10,candidateB1,pointAdjust15,pointMakeup16:typeof pointMakeup16==='function'?pointMakeup16:null,pointMakeup16Estimate:typeof pointMakeup16Estimate==='function'?pointMakeup16Estimate:null,backup16:typeof POINT_MAKEUP16_BACKUP==='undefined'?null:POINT_MAKEUP16_BACKUP};\n  function installPanel(){";
let source=fs.readFileSync(path.join(__dirname,selected),'utf8').replace('  function installPanel(){',hooks);
vm.runInContext(source,ctx,{filename:selected});
ctx.setTimeout=(fn,ms)=>ms===0?setImmediate(fn):1;
run(`NotifyCenter.sendNotification=()=>{};Yield.once=async()=>{};GamePlatform.instance.openWait=()=>{};GamePlatform.instance.closeWait=()=>{};
var t=makeupTest16,failures=[],handler=new NetLocalHandler(),copy=x=>JSON.parse(JSON.stringify(x));
var check=(name,value)=>{if(value)console.log('PASS '+name);else{console.error('FAIL '+name);failures.push(name)}};
var today=Math.floor(Date.now()/86400000);
var reset=(points=-60)=>{let x=JSON.parse(saved).save;x.point=points;x.lastPointRestore=Math.floor(Date.now()/1000);x.kinAssist.welfare.createdDay=today-5;x.kinAssist.welfare.dailyDay=today;x.kinAssist.welfare.daily={1:1};x.kinAssist.pointAdjust15={v:1,count:3,deducted:6,day:x.data.dayCount,at:1};x.__unknown16={keep:'yes'};mem.local=JSON.stringify(x);return x;};
var call=async(node,data={})=>{let cmd=new NetCommand(node,data);cmd.isWaitShow=false;cmd.callFinishFun=()=>{};await handler.sendAsync(cmd);return cmd.result;};
`);
(async()=>{await run(`(async()=>{
let original=reset(),raw=mem.local;
check('makeup estimator and one-time credit are available',typeof t.pointMakeup16Estimate==='function'&&typeof t.pointMakeup16==='function');
if(t.pointMakeup16Estimate&&t.pointMakeup16){
 let estimate=t.pointMakeup16Estimate(t.read());
 check('estimate uses recorded welfare start and excludes current UTC day',estimate?.days===5&&estimate.slots===10&&estimate.points===400);
 check('estimate reads the actual configured reward amount',estimate?.perSlot===40);
 let advanced=copy(original);advanced.data.dayCount+=10000;let advancedEst=t.pointMakeup16Estimate(advanced);
 check('fast-forwarded in-game days do not affect elapsed real-day estimate',advancedEst?.days===5&&advancedEst.slots===10);
 check('estimate does not modify the save',mem.local===raw);
 let missing=copy(original);delete missing.kinAssist.welfare;check('missing welfare start yields no invented estimate',t.pointMakeup16Estimate(missing)===null);
 let future=copy(original);future.kinAssist.welfare.createdDay=today+1;check('future welfare start yields no estimate',t.pointMakeup16Estimate(future)===null);
 let same=copy(original);same.kinAssist.welfare.createdDay=today;let sameEst=t.pointMakeup16Estimate(same);
 check('current UTC day is not included in suggested past slots',sameEst?.days===0&&sameEst.slots===0);
 let r=t.pointMakeup16(10),after=t.read();
 check('ten specified missed windows credit exactly 400 against negative points',r.granted===400&&after.point===340);
 check('one-time receipt and prior 1.5 correction receipt both persist',after.kinAssist?.pointMakeup16?.slots===10&&after.kinAssist.pointMakeup16.granted===400&&after.kinAssist.pointAdjust15.count===3);
 check('credit preserves unknown fields, welfare claims, game data, pending operations and restore time',after.__unknown16.keep==='yes'&&JSON.stringify(after.data)===JSON.stringify(original.data)&&JSON.stringify(after.userOps)===JSON.stringify(original.userOps)&&JSON.stringify(after.kinAssist.welfare)===JSON.stringify(original.kinAssist.welfare)&&after.lastPointRestore===original.lastPointRestore);
 check('verified pre-credit backup preserves previous save',JSON.stringify(t.verifySave10(mem[t.backup16]))===raw);
 let once=mem.local,duplicate=false;try{t.pointMakeup16(10)}catch(_){duplicate=true}
 check('repeating credit does not duplicate the compensation',duplicate&&mem.local===once);
 check('credited save survives encode/import and startup candidate',t.verifySave10(t.Kin10Core.encode(after)).point===340&&t.candidateB1(mem.local).point===340);
 let noWelfare=reset();delete noWelfare.kinAssist.welfare;mem.local=JSON.stringify(noWelfare);t.pointMakeup16(1);
 check('manual compensation works when old save has no welfare start record',t.read().point===-20);
 let stale=reset(-20);stale.lastPointRestore=Math.floor(Date.now()/1000)-600;mem.local=JSON.stringify(stale);t.pointMakeup16(2);
 check('credit first accounts for accrued natural recovery',t.read().point===62);
 reset(990);t.pointMakeup16(2);
 check('one-time full compensation preserves amount above ordinary point cap',t.read().point===1070);
 for(const n of [0,-1,1.5,Number.NaN,Number.MAX_SAFE_INTEGER]){
  reset();let prior=mem.local,failed=false;try{t.pointMakeup16(n)}catch(_){failed=true}
  check('invalid missed-window count cannot modify the save',failed&&mem.local===prior);
 }
 reset();let prior=mem.local;failKey=t.backup16;let failed=false;try{t.pointMakeup16(1)}catch(_){failed=true}failKey=null;
 check('backup failure prevents any compensation',failed&&mem.local===prior);
 reset();prior=mem.local;failKey='local';failed=false;try{t.pointMakeup16(1)}catch(_){failed=true}failKey=null;
 check('save write failure does not consume compensation receipt',failed&&mem.local===prior);
 reset();t.pointMakeup16(1);let res=await call(NetGetArchives.cmd);
 check('credited save reloads normally from the local archive',res.ret===0&&res.point===-20&&t.read().point===-20);
}
})()`);
if(run('failures.length')){console.error('FAILED CASES:',run('failures.join(", ")'));process.exitCode=1;}
else console.log('Estimated missed-point makeup regression suite passed.');
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
