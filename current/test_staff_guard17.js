// Exercise 1.7 against the real compiled game engine on disposable fixtures.
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path');
const input=process.argv[2],engine=process.argv[3],base=JSON.parse(fs.readFileSync(input,'utf8')).save;
const elem=()=>({style:{},appendChild(){},removeChild(){},setAttribute(){},getAttribute(){return null},addEventListener(){},removeEventListener(){},getContext(){return null},canPlayType(){return ''},children:[]});
const ctx={DOMParser:function(){},console:{...console,log:(...a)=>{if(a[0]==='PASS')console.log(...a)}},setTimeout:()=>1,clearTimeout,setInterval:()=>1,clearInterval,performance,TextEncoder,TextDecoder,btoa,atob,location:{href:'file:///android_asset/game/offline.html',protocol:'file:',search:'',host:'',hostname:''},navigator:{userAgent:'Android Chrome',language:'zh-TW'},document:{createElement:elem,createElementNS:elem,body:elem(),head:elem(),documentElement:elem(),addEventListener(){},removeEventListener(){},getElementsByTagName(){return [elem()]},getElementById(){return null},hidden:false},localStorage:{getItem(){return null},setItem(){},removeItem(){}},addEventListener(){},removeEventListener(){},XMLHttpRequest:function(){},Image:function(){},Audio:function(){},screen:{width:720,height:1280}};
ctx.window=ctx;ctx.global=ctx;ctx.self=ctx;vm.createContext(ctx);
for(const n of ['promise.min.js','egret.min.js','egret.web.min.js','game.min.js','tween.min.js','assetsmanager.min.js','custom.js','main.min_b522e809.js'])vm.runInContext(fs.readFileSync(path.join(engine,n),'utf8'),ctx,{filename:n});
ctx.conf=fs.readFileSync(path.join(engine,'total_config.json'),'utf8');ctx.saved=JSON.stringify({format:'kin-offline-save-1',save:base});const run=x=>vm.runInContext(x,ctx);
run(`var cfg=JSON.parse(conf);cfg.channel='web';var core=YHCoreConfigs.createFromJson(cfg);ConfigManager.instance.coreConfig=core;GamePlatform.instance.mTotalConfig=cfg;var save=JSON.parse(saved).save;var mem={local:JSON.stringify(save)};egret.localStorage.getItem=k=>mem[k]||null;egret.localStorage.setItem=(k,v)=>{mem[k]=v;return true};`);
let source=fs.readFileSync(path.join(__dirname,'offline_release17.js'),'utf8');
assert.equal(source.split('  function installPanel(){').length,2);
source=source.replace('  function installPanel(){','window.test17={read,auto13Run,auto13Plan,auto13Completed,auto17SalaryRaise,auto17PlanSettlement,Kin10Core,AUTO13_BACKUP,dayLifecycleB1};\n  function installPanel(){');
vm.runInContext(source,ctx,{filename:'offline_release17.js'});
ctx.setTimeout=(fn,ms)=>ms===0?setImmediate(fn):1;ctx.location.reload=()=>{};
run(`NotifyCenter.sendNotification=()=>{};Yield.once=async()=>{};GamePlatform.instance.openWait=()=>{};GamePlatform.instance.closeWait=()=>{};
var t=test17,base=JSON.parse(saved).save,clone=x=>JSON.parse(JSON.stringify(x));
var assert17=(v,n)=>{if(!v)throw Error(n);console.log('PASS',n)};
var reset=()=>{let x=clone(base);x.point=72;x.lastPointRestore=Math.floor(Date.now()/1000);mem.local=JSON.stringify(x);document.hidden=false;};
var risk=()=>{let s=t.read();for(const c of s.data.clerks){c.mood=-50000;c.moodActions=[];}mem.local=JSON.stringify(s);};
var handler=new NetLocalHandler(),call=async(node,data={})=>{let cmd=new NetCommand(node,data);cmd.isWaitShow=false;cmd.callFinishFun=()=>{};await handler.sendAsync(cmd);return cmd.result;};`);

(async()=>{await run(`(async()=>{
  reset();risk();let previous=mem.local,original=YHClerk.prototype._doClerkRun;
  let stopped=await t.auto13Run(91,{backup:true});
  assert17(stopped.count===0&&stopped.reason.includes('員工')&&stopped.reason.includes('心情過低'),'real-engine low-mood departure stops fast-forward');
  assert17(mem.local===previous,'active day and pending operations remain byte-for-byte unchanged');
  assert17(JSON.stringify(t.Kin10Core.parse(mem[t.AUTO13_BACKUP]))===previous,'pre-run recovery backup keeps the original save');
  assert17(YHClerk.prototype._doClerkRun===original,'original clerk behavior is restored after guard stops');

  let before=JSON.parse(previous),normal=await call(NetDayEnd.cmd,{guideRecord:before.guideRecord,redDots:before.redDots});
  let after=t.read(),retired=before.data.clerks.some(c=>!after.data.clerks.some(d=>d.id===c.id&&d.state!==ClerkWorkState.FIRE));
  assert17(normal.ret===0&&retired,'ordinary settlement retains the original low-mood departure rule');

  reset();let first=await t.auto13Run(91,{backup:false});assert17(first.count===1,'safe original-engine day still commits normally');
  risk();previous=mem.local;let closed=t.read(),next=t.auto13Completed(closed)+1;
  stopped=await t.auto13Run(next,{backup:false});
  assert17(stopped.count===0&&stopped.reason.includes('員工')&&mem.local===previous,'new day at risk rolls back the complete transaction');
  assert17(t.read().point===closed.point&&t.read().data.dayCount===closed.data.dayCount,'failed new day neither charges points nor advances the date');
  assert17(YHClerk.prototype._doClerkRun===original,'original clerk behavior is restored after a second guard stop');

  reset();previous=mem.local;let runStore=YHLogicContext.prototype.runStore;
  YHLogicContext.prototype.runStore=()=>{throw Error('synthetic engine failure')};
  try{stopped=await t.auto13Run(91,{backup:false});}finally{YHLogicContext.prototype.runStore=runStore;}
  assert17(stopped.count===0&&mem.local===previous,'engine exception leaves the save unchanged');
  assert17(YHClerk.prototype._doClerkRun===original,'original clerk behavior is restored after an engine exception');

  reset();let manual=t.read();
  let user=YHUserInfo.create(clone(manual.data)),pr=new YHDataProxyManager(new YHDataInfo(user,new YHTurnInfo()),core);
  let target=manual.data.clerks.find(c=>c.id!==0&&pr.getClerkState(c.id)<0);
  assert17(!!target,'synthetic manual-dismissal scenario has an available employee');
  let op=new YHUserFireClerkOp();op.clerkId=target.id;op.gameTime=0;op.tTime=0;op.order=0;op.uid='guard17-test-manual-fire';
  manual.userOps.push(YHUserOp.ToNetData(op));mem.local=JSON.stringify(manual);
  let dismissed=await t.auto13Run(91,{backup:false}),final=t.read();
  assert17(dismissed.count===1&&!final.data.clerks.some(c=>c.id===target.id&&c.state!==ClerkWorkState.FIRE),'player-issued dismissal remains an original operation');
  assert17(YHClerk.prototype._doClerkRun===original,'original clerk behavior is restored after successful settlement');

  let fake=(salary,targetSalary,extraTargetSalary=0)=>({clerkInfo:{salary,targetSalary,extraTargetSalary},store:{YHConfigs:pr.configMgr}});
  assert17(t.auto17SalaryRaise(fake(84,100))===1&&t.auto17SalaryRaise(fake(85,100))===0,'salary threshold includes exactly 85 percent');
  assert17(t.auto17SalaryRaise(fake(85,101))===1,'fractional minimum rounds up to the next whole salary');
  assert17(t.auto17SalaryRaise(fake(300,100))===0,'already acceptable wages are never reduced');
  assert17(t.auto17SalaryRaise(fake(84,90,10))===1,'extra expected salary contributes to the threshold');

  reset();let ready=t.read();user=YHUserInfo.create(clone(ready.data));pr=new YHDataProxyManager(new YHDataInfo(user,new YHTurnInfo()),core);
  target=ready.data.clerks.find(c=>c.id!==0&&pr.getClerkState(c.id)<0&&!pr.clerkConfigMgr.isClerkLvMax(c.level));
  assert17(!!target,'synthetic promotion scenario has an eligible employee');
  target.exp=pr.getClerk(target.id).expLimit;target.salary=1;target.mood=300;target.moodActions=[];
  let oldLevel=target.level;mem.local=JSON.stringify(ready);
  let promoted=await t.auto13Run(91,{backup:false});final=t.read();let updated=final.data.clerks.find(c=>c.id===target.id);
  assert17(promoted.count===1&&updated&&updated.level===oldLevel+1,'eligible employee is promoted through the original engine');
  assert17(updated.salary>1&&t.auto17SalaryRaise({clerkInfo:updated,store:{YHConfigs:pr.configMgr}})===0,'promotion adjusts salary to an acceptable original-game range');
  assert17(t.auto17SalaryRaise({clerkInfo:{...updated,salary:updated.salary-1},store:{YHConfigs:pr.configMgr}})===1,'automatic salary is the lowest acceptable whole amount');

  reset();ready=t.read();user=YHUserInfo.create(clone(ready.data));pr=new YHDataProxyManager(new YHDataInfo(user,new YHTurnInfo()),core);
  let candidates=ready.data.clerks.filter(c=>c.id!==0&&pr.getClerkState(c.id)<0&&!pr.clerkConfigMgr.isClerkLvMax(c.level)).slice(0,2);
  assert17(candidates.length===2,'synthetic multi-employee promotion scenario available');
  for(const c of candidates){c.exp=pr.getClerk(c.id).expLimit;c.salary=1;c.mood=300;c.moodActions=[];}
  let oldLevels=candidates.map(c=>c.level);mem.local=JSON.stringify(ready);promoted=await t.auto13Run(91,{backup:false});final=t.read();
  assert17(promoted.count===1&&candidates.every((c,i)=>final.data.clerks.find(x=>x.id===c.id)?.level===oldLevels[i]+1),'multiple eligible employees are promoted without duplicate operations');
  assert17(candidates.every(c=>t.auto17SalaryRaise({clerkInfo:final.data.clerks.find(x=>x.id===c.id),store:{YHConfigs:pr.configMgr}})===0),'multiple promoted employees receive acceptable wages');

  reset();ready=t.read();user=YHUserInfo.create(clone(ready.data));pr=new YHDataProxyManager(new YHDataInfo(user,new YHTurnInfo()),core);
  candidates=ready.data.clerks.filter(c=>c.id!==0&&pr.getClerkState(c.id)<0&&!pr.clerkConfigMgr.isClerkLvMax(c.level)&&Object.values(c.workTypes||{}).some(v=>v===1));
  assert17(candidates.length>0,'synthetic mid-day promotion scenario has working employees');
  for(const c of candidates){c.exp=pr.getClerk(c.id).expLimit-1;c.mood=300;c.moodActions=[];}
  ready.tTime=0;let draft=t.auto13Plan(ready),ops=clone(ready.userOps);if(draft)ops.push(draft.op);
  let logic=new YHLogicContext();logic.setCoreConfigs(core);let planned=t.auto17PlanSettlement(logic,ops,ready.data,ready.tTime);
  let middle=planned.generated.find(o=>o.type===YHUserOpType.PROMOTE_CLERK&&candidates.some(c=>c.id===o.clerkId)&&o.gameTime>YHGameConfig.getInstance().openStoreTime);
  assert17(!!middle,'experience earned during business schedules a native promotion');
  mem.local=JSON.stringify(ready);promoted=await t.auto13Run(91,{backup:false});final=t.read();
  let midBefore=candidates.find(c=>c.id===middle.clerkId),midAfter=final.data.clerks.find(c=>c.id===middle.clerkId);
  assert17(promoted.count===1&&midAfter&&midAfter.level===midBefore.level+1,'mid-day promotion replays and commits successfully');

  reset();ready=t.read();user=YHUserInfo.create(clone(ready.data));pr=new YHDataProxyManager(new YHDataInfo(user,new YHTurnInfo()),core);
  target=ready.data.clerks.find(c=>c.id!==0&&pr.getClerkState(c.id)<0&&!pr.clerkConfigMgr.isClerkLvMax(c.level));
  target.exp=pr.getClerk(target.id).expLimit;target.salary=1;target.mood=300;target.moodActions=[];
  ready.tTime=YHGameConfig.getInstance().openStoreTime+3000;logic=new YHLogicContext();logic.setCoreConfigs(core);
  planned=t.auto17PlanSettlement(logic,ready.userOps,ready.data,ready.tTime);
  assert17(planned.generated.some(o=>o.clerkId===target.id&&o.type===YHUserOpType.PROMOTE_CLERK)&&planned.generated.every(o=>o.gameTime>=ready.tTime),'active-day automatic operations never rewrite the already-played past');

  reset();ready=t.read();user=YHUserInfo.create(clone(ready.data));pr=new YHDataProxyManager(new YHDataInfo(user,new YHTurnInfo()),core);
  target=ready.data.clerks.find(c=>c.id!==0&&pr.getClerkState(c.id)<0&&!pr.clerkConfigMgr.isClerkLvMax(c.level));
  target.exp=pr.getClerk(target.id).expLimit;target.salary=1;target.mood=300;target.moodActions=[];target.state=ClerkWorkState.TRAIN;
  logic=new YHLogicContext();logic.setCoreConfigs(core);draft=t.auto13Plan(ready);ops=clone(ready.userOps);if(draft)ops.push(draft.op);
  planned=t.auto17PlanSettlement(logic,ops,ready.data,ready.tTime);
  assert17(!planned.generated.some(o=>o.clerkId===target.id&&o.type===YHUserOpType.PROMOTE_CLERK),'special-state employee is not promoted while the original UI prohibits it');

  reset();ready=t.read();user=YHUserInfo.create(clone(ready.data));pr=new YHDataProxyManager(new YHDataInfo(user,new YHTurnInfo()),core);
  target=ready.data.clerks.find(c=>c.id!==0&&pr.getClerkState(c.id)<0&&!pr.clerkConfigMgr.isClerkLvMax(c.level));
  target.exp=pr.getClerk(target.id).expLimit;target.salary=1;target.mood=300;target.moodActions=[];mem.local=JSON.stringify(ready);previous=mem.local;
  let addUserOp=YHStoreGame.prototype.addUserOp;YHStoreGame.prototype.addUserOp=function(op){let result=addUserOp.apply(this,arguments);if(op.type===YHUserOpType.PROMOTE_CLERK&&op.clerkId===target.id)this.clerkMgr.getClerkById(target.id).setWorkState(ClerkWorkState.TRAIN);return result;};
  try{stopped=await t.auto13Run(91,{backup:false});}finally{YHStoreGame.prototype.addUserOp=addUserOp;}
  assert17(stopped.count===0&&mem.local===previous,'staff changing into a restricted state before promotion rejects the complete day');

  reset();ready=t.read();user=YHUserInfo.create(clone(ready.data));pr=new YHDataProxyManager(new YHDataInfo(user,new YHTurnInfo()),core);
  target=ready.data.clerks.find(c=>c.id!==0&&pr.getClerkState(c.id)<0&&!pr.clerkConfigMgr.isClerkLvMax(c.level));
  target.exp=pr.getClerk(target.id).expLimit;target.salary=1;target.mood=300;target.moodActions=[];
  let userPromotion=new YHUserPromoteClerkOp();userPromotion.clerkId=target.id;userPromotion.gameTime=0;userPromotion.order=0;userPromotion.uid='guard17-user-promotion';
  let userSalary=new YHUserChangeSalaryOp();userSalary.clerkId=target.id;userSalary.addSalary=3;userSalary.gameTime=0;userSalary.order=1;userSalary.uid='guard17-user-salary';
  ready.userOps.push(YHUserOp.ToNetData(userPromotion),YHUserOp.ToNetData(userSalary));draft=t.auto13Plan(ready);ops=clone(ready.userOps);if(draft)ops.push(draft.op);
  logic=new YHLogicContext();logic.setCoreConfigs(core);planned=t.auto17PlanSettlement(logic,ops,ready.data,ready.tTime);
  assert17(!planned.generated.some(o=>o.clerkId===target.id&&(o.type===YHUserOpType.PROMOTE_CLERK||o.type===YHUserOpType.CHANGE_SALARY_CLERK)),'existing manual promotion and salary operations are not duplicated or overwritten');

  reset();ready=t.read();user=YHUserInfo.create(clone(ready.data));pr=new YHDataProxyManager(new YHDataInfo(user,new YHTurnInfo()),core);
  target=ready.data.clerks.find(c=>c.id!==0&&pr.getClerkState(c.id)<0&&!pr.clerkConfigMgr.isClerkLvMax(c.level));
  target.exp=pr.getClerk(target.id).expLimit;target.salary=1;target.mood=300;target.moodActions=[];mem.local=JSON.stringify(ready);previous=mem.local;
  runStore=YHLogicContext.prototype.runStore;let calls=0;YHLogicContext.prototype.runStore=function(){let result=runStore.apply(this,arguments);if(++calls===2&&result.userInfo?.clerks?.length)result.userInfo.clerks[0].mood++;return result;};
  try{stopped=await t.auto13Run(91,{backup:false});}finally{YHLogicContext.prototype.runStore=runStore;}
  assert17(calls===2&&stopped.count===0&&stopped.reason.includes('重播結果不一致')&&mem.local===previous,'replay mismatch stops atomically before committing the day');
})()`);})().catch(e=>{console.error(e);process.exitCode=1});
