'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path');
const input=process.argv[2],engine=process.argv[3];
const base=JSON.parse(fs.readFileSync(input,'utf8')).save;
// Full actual A9.1+A10+A11 source in the original engine, not a reimplementation of the old patch.
const elem=()=>({style:{},appendChild(){},removeChild(){},setAttribute(){},getAttribute(){return null},addEventListener(){},removeEventListener(){},getContext(){return null},canPlayType(){return ''},children:[]});const ctx={DOMParser:function(){},console,setTimeout:()=>1,clearTimeout, setInterval:()=>1,clearInterval,performance,TextEncoder,TextDecoder,btoa,atob,location:{href:'file:///android_asset/game/offline.html',protocol:'file:',search:'',host:'',hostname:''},navigator:{userAgent:'Android Chrome',language:'zh-TW'},document:{createElement:elem,createElementNS:elem,body:elem(),head:elem(),documentElement:elem(),addEventListener(){},removeEventListener(){},getElementsByTagName(){return [elem()]},getElementById(){return null},hidden:false},localStorage:{getItem(){return null},setItem(){},removeItem(){}},addEventListener(){},removeEventListener(){},XMLHttpRequest:function(){},Image:function(){},Audio:function(){},screen:{width:720,height:1280}};ctx.window=ctx;ctx.global=ctx;ctx.self=ctx;vm.createContext(ctx);
for(const n of ['promise.min.js','egret.min.js','egret.web.min.js','game.min.js','tween.min.js','assetsmanager.min.js','custom.js','main.min_b522e809.js'])vm.runInContext(fs.readFileSync(path.join(engine,n),'utf8'),ctx,{filename:n});ctx.conf=fs.readFileSync(path.join(engine,'total_config.json'),'utf8');ctx.saved=JSON.stringify({format:'kin-offline-save-1',save:base});const run=x=>vm.runInContext(x,ctx);
run(`var cfg=JSON.parse(conf);cfg.channel='web';var core=YHCoreConfigs.createFromJson(cfg);ConfigManager.instance.coreConfig=core;GamePlatform.instance.mTotalConfig=cfg;var save=JSON.parse(saved).save;var u=YHUserInfo.create(JSON.parse(JSON.stringify(save.data)));var pr=new YHDataProxyManager(new YHDataInfo(u,new YHTurnInfo()),core);var mem={local:JSON.stringify(save)};egret.localStorage.getItem=k=>mem[k]||null;var failKey=null;egret.localStorage.setItem=(k,v)=>{if(k===failKey)return false;mem[k]=v;return true};`);
let source=fs.readFileSync(path.join(__dirname,process.env.KIN_DAILY_SOURCE||'offline_release14.js'),'utf8').replace('  function installPanel(){','window.test11={shopState,credit,purchase,state,read,write,verifySave10,Kin11Core,Kin10Core,KinBeta1,liveStock11,applyStock11,staffPlan11,capture11,get8,robots8,rivals8,rank8,team8,friend8,store8,hhConfig,hhResponse,service8,repairPass,quietEmpty,benign,dayLifecycleB1,diag10,blockedCount,candidateB1,restoreSelected10,history10,welfareState,dailyResponse,KinBeta2,securityStatsB2,settleWithAnalyticsB2,extB2,enqueueExternalB2,drainExternalB2,finishExternalB2,refreshFolderB2,externalCatchUpB2,externalImportedB2,measureB2,b3World,b3Visit,b3Replay,b3Settle,b3Activity,b3Map,b3Rank,b3Mail,b3NPCScore,KinRelease1,replayPayload1,nativeReplay1,firstGiftDefinition11,firstGiftStatus11,ensureFirstGift11,claimFirstGift11,FIRST_GIFT_MAIL11,redeem};\n  function installPanel(){');vm.runInContext(source,ctx,{filename:'offline_reward_test.js'});

ctx.setTimeout=(fn,ms)=>ms===0?setImmediate(fn):1;
run(`egret.localStorage.removeItem=k=>delete mem[k];GamePlatform.instance.openWait=()=>{};GamePlatform.instance.closeWait=()=>{};NotifyCenter.sendNotification=()=>{};
var t=test11, handler=new NetLocalHandler();
var call=async(n,data={})=>{let c=new NetCommand(n,data);c.callFinishFun=()=>{};await handler.sendAsync(c);return c.result;};
var view={proxyMgr:pr,configMgr:pr.configMgr,isInit:()=>true,resHelper:{getPropIcon:()=>'',getPropName:()=>''},lanConfigMgr:{getLanguageText:()=>''}};
var main={storeView:view,isEnd:()=>false,isChase:false,game:{isFinish:()=>false},getUserInfo:()=>u};
var displayedPoint=null,refreshes=0,notices=[];
var session={storeView:view,mTodayGame:main,isRunning:()=>true,setServerPoint:r=>{displayedPoint=r.point;}};
Object.defineProperty(GameManager.getInstance(),'session',{value:session,configurable:true});
GameManager.getInstance().isRunning=()=>true;
FloatingManager.instance.addFloating=x=>notices.push(x);
view.redDotHandler={clickTarget:()=>{}};view.addUserOp=(x,cb)=>{if(cb)cb.execute();};
view.viewControl={checkPointGet:(gifts,callback)=>callback.execute()};
var pendingClick=null,lastCommand=null;NetMgr.instance.send=cmd=>{lastCommand=cmd;pendingClick=handler.sendAsync(cmd);};
pr.allConditionFactoryCheck=()=>true;
var hour=12;Tools.getUnixOclock=()=>hour;
var prep=(point=0)=>{let s=JSON.parse(saved).save;s.point=point;s.lastPointRestore=Math.floor(Date.now()/1000);s.__unknown14={keep:'unchanged'};t.welfareState(s).daily={};t.write(s);GameData.getInstance().dailyData.dailyReward={};return s;};
var ui=Object.create(YHMallPropUI.prototype);ui.mStoreView=view;ui.mRewardId=1;
ui._initProp=()=>{refreshes++;};
var item={mLoader:{},mNameTF:{},mTypeCtrl:{},mRedDot:{},touchable:false};
var failures=[];function check(name,ok){if(ok)console.log('PASS '+name);else{console.error('FAIL '+name);failures.push(name);}}
`);
(async()=>{
await run(`(async()=>{
  prep();pr.checkMapOpen=id=>id===MapType.In_Vip_Center;
  YHMallPropItem.prototype.giftRefresh.call(item,ui,1);
  check('available gift restores touchability after a disabled list item',item.touchable===true);
  YHMallPropItem.prototype.giftRefresh.call(item,ui,-1);
  check('unavailable gift disables the reused list item',item.touchable===false);
  YHMallPropItem.prototype.giftRefresh.call(item,ui,1);
  check('original mall recognizes configured reward in its time window',ui._checkAcceptCondition(1,true,false));
  let start=t.read(),originalData=JSON.stringify(start.data),originalOps=JSON.stringify(start.userOps),originalCredit=t.credit(t.shopState(start)),originalDiamonds=JSON.stringify(t.state(start).diamond);
  YHMallPropItem.prototype._onClick.call(item);if(pendingClick)await pendingClick;
  let r=lastCommand?.result||{};
  check('mall reward can be claimed when mall is open and welfare tab is locked',r.ret===0&&t.read().point===40&&t.welfareState(t.read()).daily[1]===1);
  if(r.ret===0){
    check('native click and callback keep exactly one displayed claim',GameData.getInstance().dailyData.dailyReward[1]===1&&displayedPoint===40&&refreshes===1);
    let savedAfter=t.read();check('claim preserves unknown fields, operations, game data, vouchers and diamonds',savedAfter.__unknown14.keep==='unchanged'&&JSON.stringify(savedAfter.data)===originalData&&JSON.stringify(savedAfter.userOps)===originalOps&&t.credit(t.shopState(savedAfter))===originalCredit&&JSON.stringify(t.state(savedAfter).diamond)===originalDiamonds);
    let raw=mem.local,again=await call(NetDailyReward.cmd,{id:1});
    check('duplicate claim is rejected without another save change',again.ret!==0&&mem.local===raw);
  }else check('native mall callback and duplicate check require successful claim',false);
  prep(70);hour=17;let r2=await call(NetDailyReward.cmd,{id:2});
  check('second original time window awards only remaining room up to the regular cap',r2.ret===0&&t.read().point===100&&t.welfareState(t.read()).daily[2]===1);
  prep(0);hour=10;let raw=mem.local;let early=await call(NetDailyReward.cmd,{id:1});
  check('outside the original time window is rejected without writing',early.ret!==0&&mem.local===raw);
  prep(0);hour=17;raw=mem.local;let ended=await call(NetDailyReward.cmd,{id:1});
  check('first window ends exclusively at 17:00',ended.ret!==0&&mem.local===raw);
  prep(0);hour=22;raw=mem.local;let ended2=await call(NetDailyReward.cmd,{id:2});
  check('second window ends exclusively at 22:00',ended2.ret!==0&&mem.local===raw);
  prep(0);hour=12;pr.checkMapOpen=()=>false;raw=mem.local;let locked=await call(NetDailyReward.cmd,{id:1});
  check('reward refused if both mall and welfare entrances are locked',locked.ret!==0&&mem.local===raw);
  pr.checkMapOpen=id=>id===MapType.In_Daily_Reward;prep(0);let welfare=await call(NetDailyReward.cmd,{id:1});
  check('existing welfare-centre entry remains usable',welfare.ret===0&&t.read().point===40);
  prep(0);GameManager.getInstance().isRunning=()=>false;let paused=await call(NetDailyReward.cmd,{id:1});let refreshBefore=refreshes;ui._netHandler(paused);
  check('paused original view synchronizes points and claim exactly once',paused.ret===0&&displayedPoint===40&&GameData.getInstance().dailyData.dailyReward[1]===1&&refreshes===refreshBefore+1);
  GameManager.getInstance().isRunning=()=>true;
  pr.checkMapOpen=id=>id===MapType.In_Vip_Center;prep(100);raw=mem.local;let full=await call(NetDailyReward.cmd,{id:1});
  check('full points do not consume the reward or write the save',full.ret!==0&&mem.local===raw);
  notices=[];ui._netHandler(full);check('failed native claim shows a reason',notices.length>0);
  prep(0);raw=mem.local;failKey='local';let failed=await call(NetDailyReward.cmd,{id:1});failKey=null;
  check('storage write failure does not grant points or consume the reward',failed.ret!==0&&mem.local===raw);
})()`);
if(run('failures.length')){console.error('FAILED CASES:',run('failures.join(", ")'));process.exitCode=1;}
else console.log('Daily resource-store regression suite passed.');
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
