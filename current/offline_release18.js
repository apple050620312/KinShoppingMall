// Offline adaptation of the original local test scene. No external services.
(function(){
  Object.assign(custom,{scene:'local',fileName:'offline_start',lanType:'hk',channel:'web',isApp:false,isUseWxRes:false,areaUrl:'resource/',gateUrl:'resource/',resUrl:'resource/',pvpUrl:'resource/',payUrl:'resource/',isDebugMode:false});
  YMScene.prototype.sendLog=function(){};
  GamePlatform.prototype.initPlatform=async function(){
    egret.ImageLoader.crossOrigin=null; this.buildWait(); this.mConfigVerCtrl={fullResPath:'config/'}; this.mLanType=LanType.hk; this.setServerTime(Math.floor(Date.now()/1000)); this.startLoop();
  };
  // The APK already contains the individually unpacked assets.
  GamePlatform.prototype.loadMainResZip=async function(){};
  GamePlatform.prototype.loadMainRes2Zip=async function(){};
  const originalLoadLocal=TestDayScene.prototype.loadFromLocal;
  TestDayScene.prototype.loadFromLocal=async function(){
    const fresh = !egret.localStorage.getItem('local');
    await originalLoadLocal.call(this);
    const save=JSON.parse(egret.localStorage.getItem('local'));
    if(!save)throw Error('Local save was not initialized');
    if(fresh) save.point = 60; // APK init_config point
    if(!save.uniqueId)save.uniqueId='kin-offline';
    if(!save.name)save.name='我的百貨店';
    if(!save.userOps)save.userOps=[];
    if(!save.allSales)save.allSales={};
    if(!save.sales)save.sales={};
    if(!save.guideRecord)save.guideRecord=[];
    if(!save.redDots)save.redDots={};
    egret.localStorage.setItem('local',JSON.stringify(save));
  };
  YHGuideManager.prototype.guideClose=function(){};
  ConfigManager.prototype.loadConfigImpl=async function(name){
    const all=GamePlatform.instance.getAllDefaultConfig();
    const localized=name.indexOf('language')>=0?name+GamePlatform.instance.lanPostfix:name;
    const result=all[localized]||all[name];
    if(result==null) throw Error('Missing config '+name);
    return result;
  };
  GamePlatform.prototype.loadConfigsInRes=async function(){
    this.mTotalConfig=await YmRes.instance.getResByUrl('resource/test/total_config.json');
    await this.loadPlatformConfig();
  };
  YMImageLoader.prototype.loadWebp=async function(){return null;};
  const originalSoundLoad=YMSoundLoader.prototype.load;
  YMSoundLoader.prototype.load=async function(host,res){
    try{return await originalSoundLoad.call(this,host,res);}catch(e){console.warn('Offline audio fallback',res.url);const sound=new egret.Sound();sound.play=function(){const ch=new egret.EventDispatcher();ch.stop=function(){};ch.volume=0;ch.position=0;return ch;};return sound;}
  };
  GamePlatform.prototype.loadOtherData=async function(){};
  GamePlatform.prototype.errorHandle=function(e){console.error('GAME ERROR',e);};
  TestDayScene.prototype.postLoad=async function(){
    GamePlatform.instance.setState(GameState.logined);
    try {await this.postLoadImpl(); Tools.safeRemoveChild(this.mLoadingUI); this.mLoadingUI=null;}catch(e){console.error('LOCAL INIT ERROR',e.stack||e);throw e;}
  };
  YMLogManager.prototype.sendElkLog=function(){};
})();

// Alpha 2: purely local rewarded-ad service, using the original config and UI.
(function () {
  'use strict';
  const SUPPORTED = new Set([120,121,122,125,132,134,137,140,142]);
  const BACKUP = 'kin.offline.backup.v2';
  const LABELS = {120:'每日禮物刷新',121:'每日禮物翻牌',122:'結算額外利潤',125:'體力',132:'刷新人才市場',134:'破產救助',137:'自動收銀',140:'免費鑽石',142:'快速結算道具',200:'商城刷新'};
  const now = () => Math.floor(Date.now()/1000);
  const day = () => Math.floor(Date.now()/86400000); // consistent UTC day
  const cfg = id => ConfigManager.instance.coreConfig.configs.getAdConfig(id);
  const gc = () => YHGameConfig.getInstance();
  const read = () => JSON.parse(egret.localStorage.getItem('local'));
  const write = s => egret.localStorage.setItem('local', JSON.stringify(s));
  let ledger = null, busy = false;
  function state(save) {
    const s = save.kinAssist || (save.kinAssist = {version:2,day:day(),used:{},lifetime:{},count:0,today:0,lastDiamond:0,diamond:{}});
    s.used=s.used||{};s.lifetime=s.lifetime||{};s.diamond=s.diamond||{};
    if (day()>s.day) {s.day=day();s.used={};s.today=0;}
    for (const k of Object.keys(s.diamond)) if (+k!==0 && +k<=now()) delete s.diamond[k];
    return s;
  }
  function live() {
    if (!ledger) ledger=state(read()||{});
    return state({kinAssist:ledger});
  }
  function remaining(id,s=live()) {
    if(!SUPPORTED.has(+id)) return 0;
    const c=cfg(id); if(!c) return 0;
    if(c.times_per_account>0 && (s.lifetime[id]||0)>=c.times_per_account) return 0;
    return Math.max(0, c.times_per_day-(s.used[id]||0));
  }
  function cost(id,s=live()) {const c=cfg(id);const a=c?.cost||[1];return +a[Math.min(s.used[id]||0,a.length-1)]||1;}
  function vip(s) {return {[YHAdType.DIAMOND]:{...s.diamond}};}
  function balance(s) {return Object.values(s.diamond).reduce((a,b)=>a+Number(b),0);}
  function debit(s,amount) {
    if(!Number.isInteger(amount)||amount<=0||balance(s)<amount)return false;
    const keys=Object.keys(s.diamond).sort((a,b)=>(+a||Infinity)-(+b||Infinity));
    for(const k of keys){const n=Math.min(amount,s.diamond[k]);s.diamond[k]-=n;amount-=n;if(!s.diamond[k])delete s.diamond[k];if(!amount)break;}
    return amount===0;
  }
  function sync(s) {
    ledger=s; const g=GameData.getInstance(),d=g.dailyData;
    d.setADItemData(vip(s));d.adTimes=s.count||0;d.todayAdTimes=s.today||0;g.lastDiamondTime=(s.lastDiamond||0)*1000;
    d.adRemainTimes={};d.mDayAdTotal=0;
    for(const id of SUPPORTED){d.adRemainTimes[id]=remaining(id,s);d.mDayAdTotal+=cfg(id)?.times_per_day||0;}
  }
  const origLogin=GameData.prototype.onLogin;
  GameData.prototype.onLogin=function(t){
    const save=read(), s=state(save);if(cfg(200))SUPPORTED.add(200);write(save);ledger=s;
    // Initialize the same data shapes as the original login response.
    t.extra=t.extra||{};t.daily=t.daily||{};t.vipData=vip(s);t.adCount=s.count||0;t.daily.ad_count_daily_times=s.today||0;
    const out=origLogin.call(this,t);sync(s);return out;
  };
  GameDailyData.prototype.getAdTimes=function(id){return remaining(+id);};
  GameDailyData.prototype.getAdCost=function(id){return SUPPORTED.has(+id)?cost(+id):1;};
  // Use the original ad completion call, but never load a real ad SDK or send any network traffic.
  Channel.prototype.loadAd=async function(){return {offline:true};};
  Channel.prototype.isPaymentsSupport=function(){return false;};
  GameADManager.prototype._checkShare=function(){return false;};
  const origAd=GameADManager.prototype.addADOpAsync;
  GameADManager.prototype.addADOpAsync=async function(id){
    if(busy||shopBusy)throw 'offline_ad_busy';
    if(!SUPPORTED.has(+id)||!cfg(+id)){FloatingManager.instance.addFloating('此廣告的原始服務尚未復原');throw 'offline_ad_unsupported';}
    busy=true;try {return await origAd.call(this,id);}finally{busy=false;if(this.mAdRequesting)this.finishAdRequest();}
  };
  GameADManager.prototype.sendAdEnd=async function(t){
    if(!t||t.ret!==0)throw t||Error('No local ad response');
    if(t.type===YHAdType.POINT)this.setServerPoint(t);
    sync(live());
  };
  const originalDeal=NetLocalHandler.prototype.deal;
  const finish=(handler,cmd,result)=>{cmd.result=result;cmd.retCode=result.ret;handler._onNetFinish(cmd);};
  function reject(handler,cmd,msg){finish(handler,cmd,{ret:YMRetCode.G_PARAM,msg:msg,type:cmd.data.type});}
  NetLocalHandler.prototype.deal=async function(cmd){
    if(cmd.node===NetAdEnd.cmd){
      const id=+cmd.data.type, p=cmd.data, save=read();
      if(!save||!SUPPORTED.has(id)||+p.isEnd!==1)return reject(this,cmd,'尚未支援這個離線廣告');
      const s=state(save),c=cfg(id), price=cost(id,s), paid=+p.cost_vip_item===1;
      let giftTicket=null; if(id===120||id===121){try{giftTicket=welfareAdAllowed(save,id);}catch(e){return reject(this,cmd,e.message);}}
      if(remaining(id,s)<=0)return reject(this,cmd,'今日次數已用完');
      const session=GameManager.getInstance().session, proxy=session?.storeView?.proxyMgr;
      if(!proxy||!proxy.allConditionFactoryCheck(c.conditions)||(!session.isRunning()&&Tools.isNull(c.state)))return reject(this,cmd,'尚未符合原始解鎖條件');
      if(id===122 && (proxy.netProfit<c.limit_count || s.lastProfitDay===save.data.dayCount))return reject(this,cmd,'本日已領取或利潤未達門檻');
      if(id===140 && (paid||now()-(s.lastDiamond||0)<300))return reject(this,cmd,'鑽石冷卻尚未結束');
      if(id===125){
        // Keep the original regular stamina maximum; no test-mode 1000-point grant.
        const cap=capFor(shopState(save));KinBeta1.pointRecovery(save,now(),gc().pointRestoreOffset,cap);
        if(save.point>=cap)return reject(this,cmd,'體力已滿');
      }
      if(paid){if(id===140||+p.item_id!==YHAdType.DIAMOND||+p.count!==price||!debit(s,price))return reject(this,cmd,'鑽石不足或費用不正確');}
      else if(id!==140&&price>gc().adAsDiamond)return reject(this,cmd,'此階段需要使用鑽石');
      if(id===125){save.point=Math.min(capFor(shopState(save)),save.point+Number(c.args));}
      else if(id===140){const expiry=c.duration>0?now()+c.duration*86400:0;s.diamond[expiry]=(s.diamond[expiry]||0)+Number(c.args);s.lastDiamond=now();}
      else if(giftTicket){welfareState(save)[giftTicket]=true;}
      else {
        // Native YHAdRewardOpHandler applies these rewards, with its own original formulas.
        const op=new YHAdRewardUserOp();op.gameTime=NetLocalHandler.SEVER_ADD_OP_TIME;op.gifts={};op.gifts[id]=PropInfo.create(id,1);
        (save.userOps||(save.userOps=[])).push(op);
        if(id===122)s.lastProfitDay=save.data.dayCount;
      }
      s.used[id]=(s.used[id]||0)+1;s.lifetime[id]=(s.lifetime[id]||0)+1;
      if(!paid && (s.today||0)<gc().adCountDailyTimes){s.today=(s.today||0)+1;s.count=(s.count||0)+1;}
      write(save);sync(s);
      return finish(this,cmd,{ret:0,type:id,point:save.point,lastPointRestore:save.lastPointRestore,vip_data:vip(s),adCount:s.count});
    }
    if(cmd.node===NetGetADInfo.cmd){const s=live();return finish(this,cmd,{ret:0,data:Array.from(SUPPORTED,id=>({id,times:remaining(id,s),total:cfg(id)?.times_per_day||0}))});}
    if(cmd.node===NetGetVIPData.cmd){const s=live();return finish(this,cmd,{ret:0,vip_data:vip(s),sync:{diamond:s.diamond}});}
    // Do not let the developer's generic successful response grant unimplemented rewards.
    if(cmd.node===NetGetADReward.cmd||cmd.node===NetADConsume.cmd||cmd.node===PayFinishVerifyVO.cmd)return reject(this,cmd,'此服務尚未復原');
    if(cmd.node===NetDayEnd.cmd||cmd.node===NetDayStart.cmd)return dayLifecycleB1(this,cmd);
    if(cmd.node===NetGetArchives.cmd)return archiveGetB1(this,cmd);
    return originalDeal.call(this,cmd);
  };
  // Alpha 5: local-only redemption. Never invokes PaySession or billing.
  const shopCfg=()=>GamePlatform.instance.getAllDefaultConfig();
  const shopNow=()=>Math.floor(Date.now()/1000);
  const shopDay=()=>Math.floor(Date.now()/86400000);
  const rows=(n)=>shopCfg()[n]||[];
  const byId=(n,id)=>rows(n).find(x=>+x.id===+id);
  const must=(ok,msg)=>{if(!ok)throw Error(msg);};
  const SHOP_REV=1, CREDIT_PER_USD=10, SLOTS=6;
  let shopBusy=false,shopRequest=null,shopSeq=0;
  function rollShop9(q,resetFixed){
    const fixed=resetFixed?{}:Object.fromEntries(Object.entries(q.bought).filter(([k])=>+k===2||YHPropType.isClerkSkin(byId('vipStore',+k)?.item||0)));
    q.bought=fixed;q.stock=[];if(resetFixed||!Number.isFinite(q.boxDraw))q.boxDraw=Math.random();
    const pool=rows('vipStore').filter(x=>x.pos===-1&&x.weight>0&&(x.item===101||x.item===102||YHPropType.isItem(x.item)||YHPropType.isCase(x.item))&&!q.owned['store'+x.id]);
    while(q.stock.length<SLOTS&&pool.length){let r=Math.random()*pool.reduce((a,x)=>a+x.weight,0),idx=pool.length-1;for(let i=0;i<pool.length;i++){r-=pool[i].weight;if(r<0){idx=i;break;}}q.stock.push(pool.splice(idx,1)[0].id);}
  }
  function shopState(save){
    const s=state(save), q=s.shop||(s.shop={v:SHOP_REV,days:{},spent:0,recharged:0,claimed:{},owned:{},vipUntil:0,vipClaimDay:-1,rotation:-1,stock:[],bought:{},daily:{},dailyDay:-1});
    q.days=q.days||{};q.claimed=q.claimed||{};q.owned=q.owned||{};q.bought=q.bought||{};q.daily=q.daily||{};q.stock=q.stock||[];q.vipSkipUntil=Number(q.vipSkipUntil)||0;
    for(const k of Object.keys(save.financials||{}))if(Number.isInteger(+k)&&+k>=0&&+k<=save.data.dayCount&&save.financials[k]&&typeof save.financials[k]==='object')q.days[k]=1;
    if(shopDay()>q.dailyDay){q.dailyDay=shopDay();q.daily={};}
    const period=Math.floor(shopNow()/(gc().vipStoreRefresh||21600));
    if(period>q.rotation){q.rotation=period;rollShop9(q,true);}
    return q;
  }
  const credit=q=>Kin10Core.credit(q);
  const priceCredits=x=>Math.round(Number(String(x.cost).replace(/^USD:\$/,''))*CREDIT_PER_USD);
  const parseRewards=x=>Array.isArray(x)?x.map(t=>[Number(t.id??t.propId),Number(t.num)]):String(x||'').split('|').filter(Boolean).map(t=>t.split(',').map(Number));
  const capFor=q=>gc().pointMax+(q&&q.vipUntil>shopNow()?Number(byId('vipCard',1).pointMax||0):0);
  function naturalPoints(save,q){KinBeta1.pointRecovery(save,shopNow(),gc().pointRestoreOffset,capFor(q));}
  function addDiamonds(s,num,permanent){const expiry=permanent?0:shopNow()+Number(cfg(140).duration||7)*86400;s.diamond[expiry]=(s.diamond[expiry]||0)+num;}
  function vipInfo(q){const info={};if(q.vipUntil>shopNow())info[1]=q.vipUntil;if(q.vipSkipUntil>shopNow())info[3]=q.vipSkipUntil;return {info,day_reward:q.vipClaimDay===shopDay()?{1:{login_reward:1}}:{}};}
  function syncShop(save){const s=state(save),q=shopState(save);sync(s);GameData.getInstance().vipData.setVipData(vipInfo(q));}
  function propName(id){try{return GameManager.getInstance().session.storeView.resHelper.getPropName(id)||('道具 '+id);}catch(_){return ({101:'鈔票',102:'簽約金',105:'體力',140:'鑽石',6001:'橙色員工禮包',6003:'高級設施隨機包'})[id]||('道具 '+id);}}
  function checkGame(){const s=GameManager.getInstance().session,m=s?.mTodayGame;return m&&s.isRunning()&&!m.isEnd()&&!m.isChase&&!m.game.isFinish()&&m.storeView.isInit()&&m.storeView.proxyMgr.checkMapOpen(MapType.In_Vip_Center)?m:null;}
  function purchase(save,action,main){
    const s=state(save),q=shopState(save),gifts=[];
    const takeCredit=n=>{must(Number.isInteger(n)&&n>0&&credit(q)>=n,'經營券不足');q.spent+=n;};
    const takeDiamond=n=>must(debit(s,n),'鑽石不足');
    const grant=(id,num,permanent=false)=>{
      must(Number.isSafeInteger(id)&&Number.isSafeInteger(num)&&num>0,'不支援的獎勵');
      if(id===140){addDiamonds(s,num,permanent);return;}
      if(id===105||id===104){naturalPoints(save,q);must(save.point+num<=gc().pointOverMax,'體力已接近上限，請使用後再領取');save.point+=num;return;}
      must(id===101||id===102||YHPropType.isItem(id)||YHPropType.isCase(id)||YHPropType.isClerk(id)||YHPropType.isClerkSkin(id),'此物品尚未復原');
      if(YHPropType.isItem(id)){const c=byId('item',id),bag=main.getUserInfo().itemsInBag||{},have=+(bag[id]?.num||0),queued=gifts.filter(x=>x.id===id).reduce((a,x)=>a+x.num,0);if(c&&c.maxNum>0)must(have+queued+num<=c.maxNum,'道具已達持有上限');}
      gifts.push({id,num});
    };
    const box=id=>{const a=rows('vipBox').filter(x=>x.box_id===id);must(a.length>0,'缺少禮包設定');for(const x of a.filter(x=>x.type===0))grant(x.item,x.count);const b=a.filter(x=>x.type===1&&x.weight>0);if(b.length){let r=(q.boxDraw??0.5)*b.reduce((n,x)=>n+x.weight,0),x=b[b.length-1];for(const v of b){r-=v.weight;if(r<0){x=v;break;}}grant(x.item,x.count);}};
    let msg='';const id=Number(action.id);
    if(action.type==='product'){
      const x=byId('diamondStore',id);must(x&&x.id!==900,'商品不存在');const why=availability9(x,q);must(!why,why);
      if(x.itemType===0)return purchase(save,{type:'recharge',id},main);
      if(id===1008||id===1010)return purchase(save,{type:'month',id},main);
      if(id===1011)return purchase(save,{type:'orange',id},main);
      if(id===910){takeCredit(priceCredits(x));q.vipSkipUntil=shopNow()+Number(byId('vipCard',3).duration)*86400;msg='已啟用免廣告卡';}
      else if(id===911){takeCredit(priceCredits(x));const awards=typeof x.awards==='string'?JSON.parse(x.awards):x.awards;must(Array.isArray(awards)&&awards.length,'禮包設定缺失');for(const a of awards){if(a.type==='vip'){if(+a.id===1)q.vipUntil=Math.max(shopNow(),q.vipUntil)+Number(a.num);else if(+a.id===3)q.vipSkipUntil=Math.max(shopNow(),q.vipSkipUntil)+Number(a.num);else throw Error('未知 VIP 權益');}else if(+a.id===6001){box(6001);q.owned.orange=1;}else grant(+a.id,+a.num,+a.id===140);}q.owned.combo=1;msg='已兌換豪華組合禮包';}
      else throw Error('此商品原始資料不足');
    }else if(action.type==='recharge'){
      const x=byId('diamondStore',id);must(x&&x.itemType===0,'商品不存在');takeCredit(priceCredits(x));grant(140,x.diamond,true);q.recharged+=x.diamond;const first=firstGiftStatus11(save,q);if(first.eligible)get8(save);msg='已兌換 '+x.diamond+' 鑽石'+(first.eligible?'；首充大禮可領取':'');
    }else if(action.type==='firstGift11'){
      must(id===1,'首充獎勵編號錯誤');gifts.push(...claimFirstGift11(save,get8(save),main));msg='已領取首充大禮';
    }else if(action.type==='claim'){
      const x=byId('rechargeReward',id);must(x&&q.recharged>=x.diamond&&!q.claimed[id],'尚未達成或已領取');for(const [p,n] of Object.entries(JSON.parse(x.reward)))grant(+p,+n);q.claimed[id]=1;msg='已領取累計兌換獎勵';
    }else if(action.type==='month'){
      const x=byId('diamondStore',id===1010?1010:1008),v=byId('vipCard',1);must(id!==1010||!q.owned.introMonth,'首次優惠已使用');takeCredit(priceCredits(x));naturalPoints(save,q);q.vipUntil=Math.max(shopNow(),q.vipUntil)+v.duration*86400;if(id===1010)q.owned.introMonth=1;for(const [p,n] of parseRewards(v.buyReward))grant(p,n);msg='月卡已延長 '+v.duration+' 天';
    }else if(action.type==='monthDaily'){
      must(q.vipUntil>shopNow()&&q.vipClaimDay<shopDay(),'月卡未生效或今日已領取');for(const [p,n] of parseRewards(byId('vipCard',1).loginReward))grant(p,n);q.vipClaimDay=shopDay();msg='已領取月卡每日獎勵';
    }else if(action.type==='orange'){
      must(!q.owned.orange,'此禮包僅限一次');takeCredit(priceCredits(byId('diamondStore',1011)));box(6001);q.owned.orange=1;msg='已兌換橙色員工禮包';
    }else if(action.type==='store'){
      const x=byId('vipStore',id);must(x&&(id===2||q.stock.includes(id)||YHPropType.isClerkSkin(x.item)),'商品已刷新或不存在');if(YHPropType.isClerkSkin(x.item))must(!(main.getUserInfo().clerkSkinMap||[]).includes(x.item)&&!q.owned['store'+id],'造型已擁有');must((q.bought[id]||0)<x.times&&(!x.unique||!q.owned['store'+id])&&(x.daily_num<0||(q.daily[id]||0)<x.daily_num),'已達限購');takeDiamond(x.price_count);if(x.item===6003)box(6003);else grant(x.item,x.count);q.bought[id]=(q.bought[id]||0)+1;q.daily[id]=(q.daily[id]||0)+1;if(x.unique||YHPropType.isClerkSkin(x.item))q.owned['store'+id]=1;msg='已兌換 '+propName(x.item);
    }else throw Error('未知兌換項目');
    return {msg,gifts,q,s};
  }
  // Use the real native user-op queue. Only our in-process request can commit a local purchase.
  // Debit, reward ledger, and gift operation are saved together before the client is notified.
  const shopDeal=NetLocalHandler.prototype.deal;
  const pointOps=new WeakMap(),finishOriginal=NetLocalHandler.prototype._onNetFinish;
  NetLocalHandler.prototype._onNetFinish=function(cmd){
    const expected=pointOps.get(cmd);if(expected&&cmd.retCode===YMRetCode.G_OK){pointOps.delete(cmd);const save=read();save.point=expected.point;save.lastPointRestore=expected.lastPointRestore;write(save);cmd.result.point=save.point;cmd.result.lastPointRestore=save.lastPointRestore;}
    return finishOriginal.call(this,cmd);
  };
  NetLocalHandler.prototype.deal=async function(cmd){
    if(cmd.node===NetRunOps.cmd&&cmd.data?.op?.kinShopToken){
      const token=cmd.data.op.kinShopToken,req=shopRequest;
      if(!req||req.token!==token||req.done){return finish(this,cmd,{ret:0,ops:[]});}
      req.done=true;
      try{
        const save=read(),main=checkGame();must(save?.data&&main===req.main&&!busy,'遊戲未就緒');
        const result=purchase(save,req.action,main),ops=[],list=save.userOps||(save.userOps=[]);
        if(result.gifts.length){const gift=new YHUserGiftOp();gift.gameTime=cmd.data.tTime;gift.order=cmd.data.op.order;gift.uid='kin-shop-'+shopNow()+'-'+token;gift.spends=[];gift.gifts=result.gifts;gift.is_show=false;const op=YHUserOp.ToNetData(gift);list.push(op);ops.push(op);}
        for(const op of list)if(op.gameTime===NetLocalHandler.SEVER_ADD_OP_TIME){op.gameTime=cmd.data.tTime;ops.push(op);}
        save.tTime=cmd.data.tTime;write(save);req.result={ok:true,msg:result.msg};try{syncShop(save);}catch(e){console.error('Local shop sync error',e);}
        return finish(this,cmd,{ret:0,ops,point:save.point,lastPointRestore:save.lastPointRestore});
      }catch(e){req.result={ok:false,msg:e.message||String(e)};return finish(this,cmd,{ret:0,ops:[]});}
    }
    if(cmd.node===NetGetVIPInfo.cmd){const save=read();if(!save?.data)return reject(this,cmd,'尚未初始化');const q=shopState(save);write(save);return finish(this,cmd,{ret:0,...vipInfo(q),point:save.point,lastPointRestore:save.lastPointRestore});}
    // The original server payment/reward APIs must not produce fake successes.
    if([NetRechargeReward.cmd,NetGetVIPDailyReward.cmd,NetMallPropBuy.cmd].includes(cmd.node))return reject(this,cmd,'請使用原版商城的離線兌換');
    return shopDeal.call(this,cmd);
  };
  const shopLogin=GameData.prototype.onLogin;
  GameData.prototype.onLogin=function(t){const save=read();if(save?.data){const q=shopState(save);t.vip=vipInfo(q);write(save);}return shopLogin.call(this,t);};
  async function redeem(action){
    if(shopBusy||busy)return {ok:false,msg:'其他操作進行中'};
    const main=checkGame();if(!main)return {ok:false,msg:'請在正常經營畫面開啟商城'};
    shopBusy=true;const token=String(Date.now())+'-'+(++shopSeq);const req={token,action,main,done:false,result:null};shopRequest=req;
    try{const op=new YHUserGiftOp();op.kinShopToken=token;op.spends=[];op.gifts=[];op.is_show=false;await main.addUserOp(op);return req.result||{ok:false,msg:'操作尚未完成，請重新查看'};}catch(e){return req.result||{ok:false,msg:e.message||String(e)};}finally{shopBusy=false;shopRequest=null;}
  }
  // Alpha 6: restore the original Welfare Center's missing local data contract.
  // All entries share the existing local save, never the original server.
  const welfareCfg=()=>ConfigManager.instance.coreConfig.configs;
  function welfareState(save){
    const d=day(),s=state(save),w=s.welfare||(s.welfare={v:1,createdDay:d,checkin:{},signGift:{},adReward:{},dailyDay:d,daily:{},taskDay:-1,tasks:[],gift:[],selected:{},refreshTicket:false,openTicket:false});
    if(d>w.dailyDay){w.dailyDay=d;w.daily={};w.gift=[];w.selected={};w.refreshTicket=false;w.openTicket=false;}
    return w;
  }
  function signKey(w){return 'day'+Math.max(1,w.dailyDay-w.createdDay+1);}
  function checkinInfo(w){return {create_time:w.createdDay*86400000,checkin:{...w.checkin},gift:{...w.signGift}};}
  function welfareView(){return GameManager.getInstance().session?.storeView;}
  function welfareRunning(){const a=GameManager.getInstance().session,m=a?.mTodayGame;return m&&a.isRunning()&&!m.isEnd()&&!m.isChase&&!m.game.isFinish()&&m.storeView.isInit()?m:null;}
  function isOpen(map){const p=welfareView()?.proxyMgr;return !!(p&&p.checkMapOpen(map));}
  function giftBoard(w){
    if(w.gift.length===8)return;
    const p=welfareView()?.proxyMgr;must(p,'店鋪尚未初始化');
    const limits=String(rows('dailyBase').find(x=>x.key==='giftRewardLvs')?.v||'7,15,99').split(',').map(Number);
    const level=Number(p.storeLevel)||1;let tier=limits.findIndex(x=>level<=x);if(tier<0)tier=limits.length-1;
    const pool=rows('dailyGift').filter(x=>+x.enable===1&&+x.rewardLv===tier&&+x.weight>0);
    must(pool.length>0,'缺少禮物設定');
    // Reconstruct the unavailable server draw using the shipped level bands and weights.
    w.gift=[];for(let i=0;i<8;i++){let n=Math.random()*pool.reduce((sum,x)=>sum+ +x.weight,0),j=pool.length-1;for(let k=0;k<pool.length;k++){n-=+pool[k].weight;if(n<0){j=k;break;}}w.gift.push({id:+pool[j].id});}
  }
  function giftData(w){return {gift:w.gift.map(x=>({...x})),selected:{...w.selected},daily:{...w.daily}};}
  function ensureTasks(w){
    if(w.taskDay===w.dailyDay||!isOpen(MapType.In_Daily_Task))return;
    const p=welfareView().proxyMgr,c=welfareCfg(),pool=c.getDailyTaskConfigKeys().map(Number).filter(id=>{const x=c.getDailyTaskConfig(id);return x&&p.allConditionFactoryCheck(x.conditions);});
    w.tasks=[];while(w.tasks.length<c.dailyTaskBaseConfig.randomNum&&pool.length)w.tasks.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);w.taskDay=w.dailyDay;
  }
  function dailyResponse(save){const w=welfareState(save),s=state(save);if(isOpen(MapType.In_Daily_Gift))giftBoard(w);ensureTasks(w);return {ret:0,t:now(),dailyGift:giftData(w),daily:{day:w.taskDay===w.dailyDay?String(w.taskDay):null,task:w.tasks.slice(),ad_count_daily_times:s.today||0},vipInfo:vipInfo(shopState(save)),checkin:checkinInfo(w)};}
  function syncWelfare(save){const w=welfareState(save),g=GameData.getInstance();g.checkinInfo=checkinInfo(w);g.dailyData.dailyGift=giftData(w);g.dailyData.dailyReward={...w.daily};g.dailyData.adReward={...w.adReward};}
  function queueWelfareGift(save,pairs,uid){
    const s=state(save),q=shopState(save),main=welfareRunning();must(main,'請在正常經營畫面領取');const gifts=[];
    for(const [id,num] of pairs){must(Number.isSafeInteger(id)&&Number.isSafeInteger(num)&&num>0,'獎勵設定錯誤');
      if(id===140){addDiamonds(s,num,false);continue;}
      if(id===104||id===105){naturalPoints(save,q);const cap=id===104?capFor(q):gc().pointOverMax;must(save.point<cap,'體力已滿');if(id===105)must(save.point+num<=cap,'體力已接近上限');save.point+=Math.min(num,cap-save.point);continue;}
      must(id===101||id===102||YHPropType.isItem(id)||YHPropType.isCase(id)||YHPropType.isClerk(id)||YHPropType.isClerkSkin(id),'尚未支援此獎勵');
      if(YHPropType.isItem(id)){const c=byId('item',id),have=Number(main.getUserInfo().itemsInBag?.[id]?.num||0),pending=(save.userOps||[]).filter(x=>x.gameTime===NetLocalHandler.SEVER_ADD_OP_TIME).flatMap(x=>x.gifts&&Array.isArray(x.gifts)?x.gifts:[]).filter(x=>+x.id===id).reduce((a,x)=>a+Number(x.num),0);if(c&&c.maxNum>0)must(have+pending+num<=c.maxNum,'道具已達持有上限');}
      gifts.push({id,num});
    }
    if(gifts.length){const op=new YHUserGiftOp();op.gameTime=NetLocalHandler.SEVER_ADD_OP_TIME;op.uid='kin-welfare-'+uid;op.spends=[];op.gifts=gifts;op.is_show=true;(save.userOps||(save.userOps=[])).push(YHUserOp.ToNetData(op));}
  }
  function welfareAdAllowed(save,id){const w=welfareState(save);must(isOpen(MapType.In_Daily_Gift)&&welfareRunning(),'禮物功能尚未解鎖');giftBoard(w);const n=Object.keys(w.selected).length;if(id===120)must(!n,'已翻牌，今日不能刷新');else must(n>0&&n<gc().dailyGiftMaxTimes,'已達今日翻牌次數');return id===120?'refreshTicket':'openTicket';}
  const welfareLogin=GameData.prototype.onLogin;
  GameData.prototype.onLogin=function(t){const save=read(),w=welfareState(save);t.checkin=checkinInfo(w);t.extra=t.extra||{};t.extra.adCountReward=w.adReward;write(save);const r=welfareLogin.call(this,t);syncWelfare(save);return r;};
  GameData.prototype.getTodayKey=function(){return signKey(welfareState(read()));};
  GameData.prototype.checkLoginStatus=function(){const save=read();if(!save?.data)return false;const w=welfareState(save);return Object.keys(w.signGift).length<7&&!w.checkin[signKey(w)];};
  const welfareDeal=NetLocalHandler.prototype.deal;
  NetLocalHandler.prototype.deal=async function(cmd){
    const node=cmd.node;
    if(![NetDailyGet.cmd,NetLoginGiftReward.cmd,NetGetADReward.cmd,NetDailyReward.cmd,NetGiftSelect.cmd,NetGiftRefresh.cmd,NetGetOnlineReward.cmd,NetDailyVipCard.cmd,NetVIPGift.cmd].includes(node))return welfareDeal.call(this,cmd);
    try{
      const save=read();must(save?.data,'尚未初始化');const w=welfareState(save),s=state(save);let result={ret:0};
      if(node===NetDailyGet.cmd){result=dailyResponse(save);}
      else if(node===NetLoginGiftReward.cmd){
        must(!busy&&!shopBusy&&isOpen(MapType.REGISTER_GIFT),'簽到尚未解鎖');const key=signKey(w),n=Object.keys(w.signGift).length+1;must(n<=7&&!w.checkin[key],'今日已簽到或已全部領取');const c=welfareCfg().getCheckinConfig(n);must(c?.gift,'簽到設定缺失');queueWelfareGift(save,Object.entries(c.gift).map(([p,k])=>[+p,+k]),'sign-'+n);w.checkin[key]=n;w.signGift['day'+n]=1;result.checkin=checkinInfo(w);
      }else if(node===NetGetADReward.cmd){
        must(!busy&&!shopBusy&&isOpen(MapType.In_Daily_Ad_Reward),'廣告累計獎勵尚未解鎖');const id=+cmd.data.rewardId,c=welfareCfg().getAdRewardConfig(id);must(c&&c.rewards&&s.count>=c.num&&!w.adReward[id],'尚未達標或已領取');queueWelfareGift(save,[[+c.rewards.id,+c.rewards.num]],'ad-'+id);w.adReward[id]=1;
      }else if(node===NetDailyReward.cmd){
        const id=+cmd.data.id,c=welfareCfg().getDailyConfig(id),h=Tools.getUnixOclock(GamePlatform.instance.serverTime);must(!busy&&!shopBusy&&(isOpen(MapType.In_Daily_Reward)||isOpen(MapType.In_Vip_Center))&&c&&welfareView().proxyMgr.allConditionFactoryCheck(c.conditions)&&h>=c.time[0]&&h<c.time[1]&&(w.daily[id]||0)<c.times_per_day,'未達領取條件或已領取');must(c.propId===104||c.propId===105,'不支援的獎勵');const q=shopState(save);naturalPoints(save,q);const cap=c.propId===104?capFor(q):gc().pointOverMax;must(save.point<cap,'體力已滿');save.point+=Math.min(c.num,cap-save.point);w.daily[id]=(w.daily[id]||0)+1;
      }else if(node===NetGiftRefresh.cmd){
        must(!busy&&!shopBusy&&isOpen(MapType.In_Daily_Gift)&&welfareRunning()&&w.refreshTicket&&!Object.keys(w.selected).length,'尚未取得刷新次數或已翻牌');w.gift=[];giftBoard(w);w.refreshTicket=false;result.dailyGift=giftData(w);
      }else if(node===NetGiftSelect.cmd){
        must(!busy&&!shopBusy&&isOpen(MapType.In_Daily_Gift)&&welfareRunning(),'目前無法翻牌');giftBoard(w);const pos=+cmd.data.pos,n=Object.keys(w.selected).length;must(Number.isInteger(pos)&&pos>=0&&pos<8&&!w.selected[pos]&&n<gc().dailyGiftMaxTimes,'已翻牌或今日額度已滿');must(n===0||w.openTicket,'請先完成廣告');const c=welfareCfg().getDailyGift(w.gift[pos].id);must(c,'獎勵設定缺失');queueWelfareGift(save,[[+c.propId,+c.num]],'gift-'+w.dailyDay+'-'+pos);w.selected[pos]={id:w.gift[pos].id};w.openTicket=false;result.dailyGift=giftData(w);
      }else return reject(this,cmd,'此福利服務尚未復原');
      result.point=save.point;result.lastPointRestore=save.lastPointRestore;result.sync={diamond:s.diamond};write(save);sync(s);syncWelfare(save);if(node!==NetDailyGet.cmd)GameManager.getInstance().session?.setServerPoint(result);return finish(this,cmd,result);
    }catch(e){console.warn('Local welfare:',e.message||e);return reject(this,cmd,e.message||String(e));}
  };
  // Keep the native tabs. Original _initMaps stopped on the sign-in entry and
  // original listColumnGaps had no entry for seven tabs.
  YHRewardMainUI.prototype._initMaps=function(){const g=GameData.getInstance();this.mMaps=[];for(const x of Object.values(this.mStoreView.configMgr.getOutMapConfigMap())){if(x.openType!==MapsType.REWARD||!this.mStoreView.proxyMgr.conditionFactory.check(x.conditions)||(x.id===MapType.In_Daily_Reward&&GamePlatform.instance.channelHandler.isPaymentsSupport()))continue;if(x.id===MapType.REGISTER_GIFT){if(Object.keys(g.checkinInfo?.gift||{}).length<7)this.mMaps.unshift(x.id);}else if(x.id!==MapType.In_Daily_GM)this.mMaps.push(x.id);}};
  const welfareRefresh=YHRewardMainUI.prototype.refresh;
  YHRewardMainUI.prototype.refresh=function(){if(this.mMaps.length>=this.listColumnGaps.length)this.listColumnGaps[this.mMaps.length]=-5;return welfareRefresh.call(this);};
  // Synchronous snapshot before any child tab is created, even when tasks are locked.
  const welfareCompleted=YHRewardMainUI.prototype.onCompleted;
  YHRewardMainUI.prototype.onCompleted=function(){const save=read(),response=dailyResponse(save);write(save);syncWelfare(save);GameData.getInstance().dailyData.setDailyData(response);return welfareCompleted.call(this);};
  YHRewardMainUI.prototype._codeBtnHandler=async function(){
    try{const t=NetCommand.create(NetDailyGet.cmd,new NetDailyGet.Send);t.isWaitShow=false;t.errorGlobalHandle=false;await NetMgr.instance.sendAsync(t);if(t.result.ret!==0)return;GameData.getInstance().dailyData.setDailyData(t.result);const d=GameData.getInstance().dailyData,main=welfareRunning();if(main&&isOpen(MapType.In_Daily_Task)&&d.taskDay&&String(d.taskDay)!==String(this.mStoreView.proxyMgr.getDailyTaskDay())&&d.tasks.length){const op=new YHDailyTaskGetOp();op.taskIds=d.tasks;op.day=String(d.taskDay);await this.mStoreView.addUserOp(op);if(this.mCurUI instanceof YHDailyTaskUI)this.mCurUI.refresh();}}catch(e){console.error('Offline welfare initialization:',e);}
  };
  // Avoid double-counting timed rewards when the local service already synchronized the count.
  YHDailyRewardUI.prototype._netHandler=function(t){if(t.ret!==0)return;GameManager.getInstance().session.setServerPoint(t);syncWelfare(read());this.mStoreView.redDotHandler.clickTarget(41);this._refreshView();};
  const originalGiftSelect=YHGiftBtn.prototype._onGiftSelect;
  YHGiftBtn.prototype._onGiftSelect=function(t){if(t.ret!==0){this.mIsBuy=false;return;}return originalGiftSelect.call(this,t);};
  // Resolve the actual slot after a rewarded ad, including a saved pending ticket on restart.
  const originalGiftClick=YHGiftBtn.prototype._onclick;
  YHGiftBtn.prototype._onclick=async function(){if(this.mIsBuy)return;const save=read(),w=welfareState(save);if(w.openTicket&&this.mDailyGiftUI.giftState===DailyGiftType.Begin&&!w.selected[this.mIndex]&&welfareRunning()){this.mIsBuy=true;this._sendGiftSelect(this.mIndex);return;}try{await originalGiftClick.call(this);}catch(e){this.mIsBuy=false;console.warn('Offline gift ad cancelled',e);}};
  const originalGiftRefresh=YHDailyGiftUI.prototype._refreshBtnHandler;
  YHDailyGiftUI.prototype._refreshBtnHandler=async function(){const w=welfareState(read());if(w.refreshTicket)return this._sendGiftRefresh();try{return await originalGiftRefresh.call(this);}catch(e){console.warn('Offline gift refresh cancelled',e);this._setMask(false);}};

  // Alpha 7: historical headhunter pools and fail-closed offline RPC inventory.
  // The latest two real historical pools alternate with the preceding pair.
  // Test pools (3,4,999,1000) are never activated. Original data remains unchanged on disk.
  const HH_PERIOD=30*86400, HH_FREE=Number(252000), hhEpoch=Math.floor(now()/HH_PERIOD)*HH_PERIOD;
  const hhIds=(Math.floor(hhEpoch/HH_PERIOD)%2===0)?[11,12]:[9,10];
  const origConfigLoad7=ConfigManager.prototype.loadConfigImpl;
  ConfigManager.prototype.loadConfigImpl=async function(name){
    const r=await origConfigLoad7.call(this,name);
    if(name!=='headHunterCtrl')return r;
    const format=t=>{const d=new Date(t*1000);return d.getFullYear()+'/'+(d.getMonth()+1)+'/'+d.getDate()+' '+d.getHours()+':'+d.getMinutes()+':'+d.getSeconds();};
    return r.filter(x=>hhIds.includes(+x.id)).map(x=>({...x,startTime:format(hhEpoch-1),endTime:format(hhEpoch+HH_PERIOD)}));
  };
  // Retain owned objects across periods; reset only the affinity for a new period.
  function hhState(save){
    const a=state(save),h=a.headHunter||(a.headHunter={v:1,period:hhEpoch,freeAt:0,feel:{},owned:{},seq:0});
    h.feel=h.feel||{};h.owned=h.owned||{};
    if(h.period<hhEpoch){h.period=hhEpoch;h.feel={};}
    return h;
  }
  const hhConfig=()=>welfareCfg().getHeadHunterCtrlConfigs();
  function hhResponse(save,gift=[]){
    const h=hhState(save),data={};
    for(const x of Object.values(hhConfig()))data[x.id]={company_id:x.id,state:Number(h.feel[x.id]||0)};
    // Original UI uses absolute milliseconds and adds a five-second grace.
    return {ret:0,data,free_expire:h.freeAt>now()?h.freeAt*1000:0,gift,sync:{diamond:{...state(save).diamond}}};
  }
  function hhDraw(save,company,count,free,main,random=Math.random){
    const h=hhState(save),s=state(save),c=hhConfig()[company];
    must(c&&hhIds.includes(company),'目前沒有此獵頭活動');
    must(count===1||count===10,'抽取次數錯誤');
    if(free){must(count===1&&h.freeAt<=now(),'免費挖角冷卻尚未結束');h.freeAt=now()+Number(rows('gameConfig').find(x=>x.key==='headHunterFreeTime')?.v||HH_FREE);}
    else must(debit(s,count===1?Number(c.onePrice):Number(c.tenPrice)),'鑽石不足');
    const u=main.getUserInfo(),proxy=main.storeView.proxyMgr;
    const seen=new Set([...(proxy.clerkIdMap||[]),...Object.values(u.clerksHRMarket||{}).map(x=>Number(x.id)),...Object.keys(h.owned).map(Number)]);
    // Goods and employees are unique; facilities and ordinary items are repeatable.
    for(const [id,v] of Object.entries(u.goods||{}))if(Number(v.num)>0)seen.add(+id);
    for(const op of save.userOps||[])if(Array.isArray(op.gifts))for(const g of op.gifts)if(YHPropType.isClerk(+g.id)||YHPropType.isGoods(+g.id))seen.add(+g.id);
    const gift=[],queued=[];
    function choose(a){let r=random()*a.reduce((v,x)=>v+Number(x.probability),0);for(const x of a){r-=Number(x.probability);if(r<0)return x;}return a[a.length-1];}
    for(let i=0;i<count;i++){
      const available=c.clerkCnfs.filter(x=>!seen.has(+x.clerkId)&&+x.probability>0),orange=available.find(x=>+x.level===4);
      let feel=Math.min(+c.maxFeeling,Number(h.feel[company]||0)),picked=null;
      if(orange&&feel>=+c.maxFeeling)picked=orange;
      else {let roll=random()*10000;for(const x of available){roll-=+x.probability;if(roll<0){picked=x;break;}}}
      if(picked){const id=+picked.clerkId;gift.push({id,num:1});queued.push({id,num:1});seen.add(id);h.owned[id]=1;if(+picked.level===4)feel=0;}
      else {
        const items=Object.values(c.itemCnfMap).filter(x=>{
          const id=+x.itemId,qty=+x.amount;if(!(+x.probability>0&&qty>0))return false;
          if(id===PropIds.hhFeeling)return feel<+c.maxFeeling;
          if(YHPropType.isGoods(id))return !seen.has(id);
          if(YHPropType.isCase(id))return true;
          if(YHPropType.isItem(id)){const cap=Number(byId('item',id)?.maxNum||0),held=Number(u.itemsInBag?.[id]?.num||0)+queued.filter(z=>z.id===id).reduce((n,z)=>n+z.num,0);return cap<=0||held+qty<=cap;}
          return false;
        });
        must(items.length,'無可用獎勵');const x=choose(items),id=+x.itemId,num=+x.amount;gift.push({id,num});
        if(id===PropIds.hhFeeling)feel=Math.min(+c.maxFeeling,feel+num);
        else {queued.push({id,num});if(YHPropType.isGoods(id)){seen.add(id);h.owned[id]=1;}}
      }
      h.feel[company]=feel;
    }
    if(queued.length){const op=new YHUserGiftOp();op.gameTime=NetLocalHandler.SEVER_ADD_OP_TIME;op.uid='kin-hunter-'+(++h.seq)+'-'+now();op.spends=[];op.gifts=queued;op.is_show=false;(save.userOps||(save.userOps=[])).push(YHUserOp.ToNetData(op));}
    return hhResponse(save,gift);
  }
  // Never accept arbitrary client gifts, invented server rewards, or unsupported mutations.
  const repairPass=new Set([
    NetGetArchives.cmd,NetRunOps.cmd,NetDayEnd.cmd,NetDayStart.cmd,NetFinancial.cmd,
    NetAdEnd.cmd,NetGetADInfo.cmd,NetGetVIPData.cmd,NetGetVIPInfo.cmd,NetGetADReward.cmd,
    NetDailyGet.cmd,NetLoginGiftReward.cmd,NetDailyReward.cmd,NetGiftSelect.cmd,NetGiftRefresh.cmd
  ]);
  const quietEmpty=new Map([
    [NetGetMails.cmd,()=>({mails:[]})], [NetFriendGet.cmd,()=>({data:[],total:0,event:[],eventCount:0})],
    [NetFriendRecommend.cmd,()=>({data:[],total:0})], [NetFriendSearch.cmd,()=>({data:[],total:0})],
    [NetFriendGetApply.cmd,()=>({data:[],total:0})], [NetReplyGet.cmd,()=>({data:[],replies:[]})],
    [NetMallProp.cmd,()=>{const save=read();if(!save?.data)return {goods:{},refreshTime:(Math.floor(now()/21600)+1)*21600};const q=shopState(save),goods={};for(const id of [2,...q.stock]){const x=byId('vipStore',id);if(x)goods[id]={...x,id:x.item,is_sold:(q.bought[id]||0)>=x.times||!!(x.unique&&q.owned['store'+id])||!!(x.daily_num>=0&&(q.daily[id]||0)>=x.daily_num)};}write(save);return {goods,refreshTime:(q.rotation+1)*(gc().vipStoreRefresh||21600)};}]
  ]);
  const benign=new Set([NetReport.cmd,NetDayLog.cmd,NetUploadClerk.cmd,NetReplyRead.cmd]);
  const blockedCount={};let lastNotice=0;
  function notify7(text){try{FloatingManager.instance.addFloating(text);}catch(_){console.warn(text);}}
  function denied7(handler,cmd,text,quiet=false){blockedCount[cmd.node]=(blockedCount[cmd.node]||0)+1;if(!quiet&&Date.now()-lastNotice>1000){lastNotice=Date.now();notify7(text);}return finish(handler,cmd,{ret:YMRetCode.G_PARAM,msg:text,type:cmd.data?.type});}
  function account7(save,node,p){
    if(node===NetSetName.cmd){const name=String(p.name||'').trim();must(name.length>0&&name.length<=24,'名稱不符合長度限制');save.name=name;return {playerInfo:{name}};}
    if(node===NetGuideRecord.cmd){must(Array.isArray(p.guideRecord),'教學記錄錯誤');save.guideRecord=p.guideRecord.slice();return {};}
    if(node===NetVisitable.cmd){save.visitable=0;return {visitable:0};}
    if(node===NetChangeHead.cmd){const id=+p.head_id;must(Number.isInteger(id)&&rows('head').some(x=>+x.id===id),'頭像不存在');const proxy=welfareView()?.proxyMgr;must(id===save.head||id===0||proxy?.isHeadUnlocked(id),'頭像尚未解鎖');save.head=id;return {head:id};}
    throw Error('不支援此帳號操作');
  }
  const origRepairDeal=NetLocalHandler.prototype.deal;
  NetLocalHandler.prototype.deal=async function(cmd){
    const node=cmd.node;
    if(repairPass.has(node))return origRepairDeal.call(this,cmd);
    try{
      if(quietEmpty.has(node))return finish(this,cmd,{ret:0,...quietEmpty.get(node)()});
      if(benign.has(node))return finish(this,cmd,{ret:0});
      const save=read();must(save?.data,'尚未初始化');
      if(node===NetGetHeadHunterState.cmd){const r=hhResponse(save);write(save);return finish(this,cmd,r);}
      if([NetHeadHunterDrawOne.cmd,NetGetHeadHunterOneFree.cmd,NetHeadHunterDrawTen.cmd].includes(node)){
        const main=welfareRunning();must(main&&isOpen(MapType.Out_HeadHunter)&&!busy&&!shopBusy,'獵頭尚未解鎖或目前無法操作');
        const r=hhDraw(save,+cmd.data.company_id,node===NetHeadHunterDrawTen.cmd?10:1,node===NetGetHeadHunterOneFree.cmd,main);write(save);sync(state(save));return finish(this,cmd,r);
      }
      if([NetSetName.cmd,NetGuideRecord.cmd,NetVisitable.cmd,NetChangeHead.cmd].includes(node)){
        const r=account7(save,node,cmd.data);write(save);return finish(this,cmd,{ret:0,...r});
      }
      if(node===NetBattleClerk.cmd){const lo=Number(cmd.data.range_low),hi=Number(cmd.data.range_up),pool=rows('mafia_boy').filter(x=>Number.isFinite(lo)&&Number.isFinite(hi)&&+x.value1<=hi&&+x.value2>=lo&&x.orig);if(pool.length){const x=pool[Math.abs(Number(save.data.seed||0)+Number(save.data.dayCount||0))%pool.length];const orig=typeof x.orig==='string'?JSON.parse(x.orig):x.orig;return finish(this,cmd,{ret:0,boy:{orig,score:Math.max(lo,Math.min(hi,+x.value2))}});}return denied7(this,cmd,'本地沒有相容的保全對手資料',true);}
      if(node===NetMallPropBuy.cmd){const main=checkGame();must(main&&!busy&&!shopBusy,'請在正常經營畫面兌換');const r=purchase(save,{type:'store',id:+cmd.data.id},main);if(r.gifts.length){const op=new YHUserGiftOp();op.gameTime=NetLocalHandler.SEVER_ADD_OP_TIME;op.uid='kin-native-shop-'+(++shopSeq)+'-'+now();op.spends=[];op.gifts=r.gifts;op.is_show=false;(save.userOps||(save.userOps=[])).push(YHUserOp.ToNetData(op));}write(save);syncShop(save);return finish(this,cmd,{ret:0,vip_info:vip(r.s),sync:{diamond:r.s.diamond}});}
      if(node===NetUnlockHead.cmd){const main=welfareRunning(),id=+cmd.data.head_id,c=byId('head',id);must(main&&!busy&&!shopBusy&&c&&Number(c.vipCost)>0&&!main.storeView.proxyMgr.isHeadUnlocked(id),'頭像不可購買或已擁有');const a=state(save),pending=a.headPurchases||(a.headPurchases={});must(!pending[id],'此頭像已付費，請重新開啟');must(debit(a,+c.vipCost),'鑽石不足');const op=new YHUnlockHeadOp();op.gameTime=NetLocalHandler.SEVER_ADD_OP_TIME;op.headIds=[id];(save.userOps||(save.userOps=[])).push(YHUserOp.ToNetData(op));pending[id]=1;write(save);sync(a);return finish(this,cmd,{ret:0,vipInfo:vipInfo(shopState(save)),sync:{diamond:a.diamond}});}
      if(node===NetNewArchives.cmd||node===NetDeleteArchives.cmd||node===NetReset.cmd)return denied7(this,cmd,'已保護現有存檔；不執行原線上重置');
      if(node.startsWith('game/pvp/')||node.startsWith('game/friend/'))return denied7(this,cmd,'此功能需要原版多人伺服器，離線版暫不支援',!cmd.isWaitShow);
      if(node.startsWith('gate_server/pay/')||[NetRechargeReward.cmd,NetGetVIPDailyReward.cmd,NetMallPropBuy.cmd,NetDailyVipCard.cmd,NetVIPGift.cmd].includes(node))return denied7(this,cmd,'請使用原版商城的離線兌換',!cmd.isWaitShow);
      return denied7(this,cmd,'此原版線上服務尚未復原',!cmd.isWaitShow);
    }catch(e){if(completed7.has(cmd))throw e;console.warn('Local service '+node,e.message||e);return denied7(this,cmd,e.message||String(e),!cmd.isWaitShow);}
  };
  // Crucial: the developer's original local handler has no finally around its loading mask.
  const origFinish7=NetLocalHandler.prototype._onNetFinish;
  const completed7=new WeakSet();
  NetLocalHandler.prototype._onNetFinish=function(cmd){if(completed7.has(cmd))return;completed7.add(cmd);return origFinish7.call(this,cmd);};
  NetLocalHandler.prototype.sendAsync=async function(cmd){
    let opened=false;completed7.delete(cmd);try{
      if(cmd.isWaitShow){GamePlatform.instance.openWait(true);opened=true;}
      await this.deal(cmd);
      if(!completed7.has(cmd))denied7(this,cmd,'本地服務沒有完成回應',!cmd.isWaitShow);
    }catch(e){console.error('Offline request failed',cmd.node,e);if(!completed7.has(cmd)){try{denied7(this,cmd,'本地服務發生錯誤',!cmd.isWaitShow);}catch(_){}}else notify7('此功能的畫面更新發生錯誤，請返回重試');}
    finally{cmd.finishNow();if(opened)GamePlatform.instance.closeWait(true);}
  };
  // PVP init unconditionally reads a team on success and cannot run against empty data.
  YHOutMainUI.prototype._onClick_btnBussiness=function(){if(this._checkMapOpen(MapType.Out_Bussiness))notify7('商戰需要多人伺服器，目前僅保留單機經營');};
  const origRank7=YHOutMainUI.prototype._onClick_btnRank;
  YHOutMainUI.prototype._onClick_btnRank=function(t){if(this.mBalloonnletType===2){if(this._checkMapOpen(MapType.Out_Rank))notify7('排行榜需要多人伺服器');return;}return origRank7.call(this,t);};
  // Native online-time button is chained to a missing ad/reward service. Do not leave a mask.
  YHOnlineGiftMananger.prototype.onOnlineGift=async function(){notify7('線上時長獎勵尚未復原，未扣除任何廣告額度');};
  const origHHState7=YHHeadHunterMainUI.prototype._refreshStateData;
  YHHeadHunterMainUI.prototype._refreshStateData=function(t){this.mFreeCountDown=0;return origHHState7.call(this,t);};
  const hhRequest7=YHHeadHunterMainUI.prototype.reqDraw;
  YHHeadHunterMainUI.prototype.reqDraw=async function(n,free=false){
    if(this.kinDrawBusy)return;this.kinDrawBusy=true;try{await hhRequest7.call(this,n,free);}catch(e){console.warn('Hunter draw',e);notify7('挖角未完成，請重新查看');}finally{this.kinDrawBusy=false;}
  };
  const hhSuccess7=YHHeadHunterMainUI.prototype._onDrawSucceed;
  YHHeadHunterMainUI.prototype._onDrawSucceed=function(t,n){if(this.resultUI)this.resultUI.mDrawCount=n;return hhSuccess7.call(this,t,n);};
  // Correct the original zero-pool path: normal close, no asynchronous resource transition.
  const origHHComplete7=YHHeadHunterMainUI.prototype.onCompleted;
  YHHeadHunterMainUI.prototype.onCompleted=function(){if(!Object.keys(hhConfig()).length){notify7('目前沒有可用獵頭活動');return FUIComponent.prototype.onClose.call(this);}return origHHComplete7.call(this);};
  const hhItemData7=YHHeadHunterItem.prototype.setData;
  YHHeadHunterItem.prototype.setData=function(c,v){const r=hhItemData7.call(this,c,v);if(this.mActivityTime)this.mActivityTime.text='離線活動・每 30 天輪替';return r;};
  // Make unresolved native store refresh button lead to the existing balanced local store.
  YHMallPropUI.prototype._refreshStore=async function(){const b=document.getElementById('kin-shop-open');if(b)b.click();else notify7('請開啟離線助手的經營商城');};
  // Original local login lacks default friend/mail metadata; keep it explicit, not fabricated accounts.
  const login7=GameData.prototype.onLogin;
  GameData.prototype.onLogin=function(t){t.head=t.head??0;t.visitable=false;const r=login7.call(this,t);this.friendData.setInteractionCount([]);this.friendData.friendCount=0;this.friendData.interactionNm=0;return r;};
  // Export/import only local user-controlled snapshots. No network or root access.
  // SAF bridge handled by the Android PickerChrome. No broad storage permission.
  const JSON_LIMIT9=4*1024*1024;
  function validSave9(text){
    must(typeof text==='string'&&text.length<=JSON_LIMIT9,'存檔過大');
    const p=JSON.parse(text.replace(/^\uFEFF/,''),(k,v)=>{if(k==='__proto__'||k==='prototype'||k==='constructor')throw Error('存檔含不允許的欄位');return v;});
    must(p&&typeof p==='object'&&(!p.format||p.format==='kin-offline-save-1'),'存檔格式不相容');const s=p.save||p,d=s?.data;
    must(d&&d.wallet&&typeof d.wallet.mCurrencyMap==='object'&&Array.isArray(d.clerks)&&Array.isArray(s.userOps)&&Number.isSafeInteger(d.dayCount)&&d.dayCount>=0&&Number.isSafeInteger(Number(d.storeLevel))&&Number(d.storeLevel)>=1&&Number.isFinite(s.point)&&Number.isFinite(s.lastPointRestore)&&s.lastPointRestore>=0,'存檔結構不完整');
    must(!Array.isArray(d.wallet.mCurrencyMap)&&Object.values(d.wallet.mCurrencyMap).every(x=>typeof x==='number'&&Number.isFinite(x)),'錢包資料不相容');
    YHUserInfo.create(JSON.parse(JSON.stringify(d))); // exercise the original deserializer before replacing current data
    return s;
  }
  function installTransfer7(panel){
    const section=document.createElement('div');section.style.cssText='margin-top:12px;border-top:1px solid #b79b72;padding-top:8px';
    const ex=document.createElement('button'),im=document.createElement('button'),diag=document.createElement('button'),area=document.createElement('textarea'),status=document.createElement('p');
    ex.textContent='匯出 JSON 檔案';im.textContent='選擇 JSON 匯入';diag.textContent='離線服務診斷';area.placeholder='診斷資訊';area.readOnly=true;area.style.cssText='display:none;width:100%;height:110px;box-sizing:border-box;user-select:text;touch-action:auto';
    status.style.cssText='font-size:12px;white-space:pre-wrap';section.append(ex,im,diag,status,area);panel.append(section);
    let picking=false;
    const idle=()=>!busy&&!shopBusy&&!runningMatch8;
    function ready(){must(idle(),'請先完成目前的遊戲操作');must(!picking,'檔案選擇器已開啟');}
    function lock(v){picking=v;ex.disabled=im.disabled=v;}
    function start(cmd,payload){lock(true);try{const r=window.prompt(cmd,payload);must(r==='started','Android 檔案選擇器無法開啟');}catch(e){lock(false);throw e;}}
    window.kinFileResult=(kind,text)=>{
      lock(false);
      if(kind==='cancelled'){status.textContent='已取消，存檔未變更。';return;}
      if(kind==='exported'){status.textContent='JSON 已儲存至你選擇的位置。';return;}
      if(kind==='error'){status.textContent='檔案操作失敗：'+text;return;}
      if(kind!=='imported')return;
      try{must(idle(),'遊戲仍有操作進行中，請稍後再匯入');const s=validSave9(text),old=read();must(old?.data,'目前存檔尚未初始化');if(!confirm('匯入第 '+s.data.dayCount+' 天、等級 '+s.data.storeLevel+' 的進度？\n目前進度將先保存為 App 內還原備份。')){status.textContent='已取消匯入。';return;}
        egret.localStorage.setItem(BACKUP,JSON.stringify({at:Date.now(),save:old}));write(s);location.reload();
      }catch(e){status.textContent='匯入失敗，未取代現有進度：'+e.message;notify7(status.textContent);}
    };
    ex.onclick=async()=>{try{ready();lock(true);const main=welfareRunning();if(main)await main.addUserOp(null);must(idle(),'請先完成目前的遊戲操作');const s=read();must(s?.data,'遊戲尚未初始化');const text=JSON.stringify({format:'kin-offline-save-1',save:s});must(new TextEncoder().encode(text).length<=JSON_LIMIT9,'存檔超過 4 MiB');validSave9(text);lock(false);status.textContent='請選擇 JSON 儲存位置。';start('kin.export.json',text);}catch(e){lock(false);status.textContent='匯出失敗：'+e.message;}};
    im.onclick=()=>{try{ready();status.textContent='請選擇 JSON 存檔。';start('kin.import.json','');}catch(e){status.textContent='匯入失敗：'+e.message;}};
    diag.onclick=()=>{area.style.display='block';area.value=JSON.stringify({version:9,blocked:blockedCount,headhunter:hhIds,render:egret.Capabilities.renderMode},null,2);};
  }

  // Non-economic convenience: on-device snapshot and read-only ad usage panel.
  // Alpha 8: persistent offline world. AI identities are local fictional NPCs.
  const clone8=x=>JSON.parse(JSON.stringify(x));
  const worldPeriod=7*86400, seasonBase8=Date.UTC(2024,0,1)/1000;
  const base8=k=>Number(rows('pvpBase').find(x=>x.key===k)?.value||0);
  const robotNames8=['晨光雜貨','橘貓超市','小森商店','星星百貨','青葉小舖','暖暖商行','海風商店','白糖雜貨','木棉百貨','月光市集','櫻桃商行','南風超市','茶屋百貨','小熊商店','山丘市集','藍莓百貨','晴天商行','松果商店','綠洲百貨','河畔小舖','楓葉百貨','日曜商行'];
  const robots8=()=>rows('pvpRobot').map((r,i)=>({...r,record_id:'ai-'+r.id,accountId:'ai-'+r.id,name:'[AI] '+robotNames8[i%robotNames8.length],head:0,level:+r.level}));
  const slot8=()=>Math.floor((now()-seasonBase8)/worldPeriod);
  const get8=(s)=>{
    const q=state(s),w=q.world8||(q.world8={v:1,coin:0,score:0,totalWins:0,streak:0,maxStreak:0,dayWin:0,dailyScore:0,dailyCoin:0,season:slot8(),day:day(),times:base8('rival_daily_times'),teams:{},currentTeam:0,records:[],claimed:[],rivalPeriod:-1,rivals:[],defeated:{},storePeriod:-1,store:[],sold:{},unique:{},friends:[],dismissed:[],interactions:[],mail:[],online:0,onlineClaims:0,tickets:{},supplierBoom:base8('supplier_exp_daily_boom'),supplierAd:base8('supplier_exp_ad_times'),seq:0});
    if(day()>w.day){Object.assign(w,{day:day(),times:base8('rival_daily_times'),dayWin:0,dailyScore:0,dailyCoin:0,claimed:[],interactions:[],online:0,onlineClaims:0,tickets:{},supplierBoom:base8('supplier_exp_daily_boom'),supplierAd:base8('supplier_exp_ad_times')});}
    b3World(s,w);b3SeasonRollover(s,w);ensureFirstGift11(s,w);
    return w;
  };
  const seasonLevel8=s=>Math.min(4,Math.max(1,1+[10,20,25].filter(n=>+s.data.storeLevel>n).length));
  const season8=(s,w)=>({id:99,name:'離線商會・AI 賽季',start:seasonBase8+w.season*worldPeriod,end:seasonBase8+(w.season+1)*worldPeriod,top_show_end:seasonBase8+(w.season+1)*worldPeriod,map_1:b3World(s,w).map,map_2:b3World(s,w).map,map_3:b3World(s,w).map,map_4:b3World(s,w).map});
  const playerSeason8=(s,w)=>({season_level:seasonLevel8(s),grade:0,score:w.score,winCount:w.totalWins,continuousWin:w.streak,maxContinuousWin:w.maxStreak,userMaxContinuousWin:w.maxStreak,dayWin:w.dayWin,continuousWinRewardGrade:w.claimed.slice(),seasonReward:{reward:{}}});
  function self8(s,w){return {record_id:'kin-self',account_id:'kin-self',accountId:'kin-self',name:s.name||'我的百貨店',head:s.head||0,level:+s.data.storeLevel||1,score:w.score};}
  function rank8(s,w){return b3Rank(s,w);}
  function findRobot8(id){return robots8().find(r=>r.record_id===String(id));}
  function rivals8(s,w,force=false){const period=Math.floor(now()/base8('rival_time'));if(force||w.rivalPeriod!==period||!w.rivals.length){let pool=robots8().sort((a,b)=>Math.abs(a.level-s.data.storeLevel)-Math.abs(b.level-s.data.storeLevel)||((a.id+period+(w.seq||0))%29)-((b.id+period+(w.seq||0))%29));w.rivalPeriod=period;
      if(force&&pool.length>6){w.rivalNonce=(Number(w.rivalNonce)||0)+1;const near=pool.slice(0,Math.min(12,pool.length)),n=w.rivalNonce%near.length;let ids=near.slice(n).concat(near.slice(0,n)).slice(0,6).map(r=>r.record_id);if(JSON.stringify(ids)===JSON.stringify(w.rivals)){const j=(n+1)%near.length;ids=near.slice(j).concat(near.slice(0,j)).slice(0,6).map(r=>r.record_id);w.rivalNonce++;}w.rivals=ids;}
      else {w.rivals=pool.slice(0,6).map(r=>r.record_id);if(!force){w.defeated={};w.rivalNonce=0;}}}let rank=rank8(s,w);return {data:Object.fromEntries(w.rivals.map(id=>{const r=findRobot8(id);return [id,{record_id:id,name:r.name,head:r.head,level:r.level,score:rank.find(x=>x.record_id===id)?.score||0,challenged:!!w.defeated[id]}];})),rivalsRefreshTime:(w.rivalPeriod+1)*base8('rival_time'),rivalsDailyTimes:w.times};}
  function store8(s,w,force=false){const interval=Number(rows('pvpStoreBase').find(x=>x.key==='refreshInterval')?.value)||21600,count=Number(rows('pvpStoreBase').find(x=>x.key==='itemCount')?.value)||6;let period=Math.floor(now()/interval);if(force||w.storePeriod!==period||!w.store.length){const pool=rows('pvpStoreGoods').filter(x=>x.weight>0&&!w.unique[x.id]);w.storePeriod=period;w.store=[];w.sold={};while(w.store.length<count&&pool.length){let n=Math.random()*pool.reduce((a,x)=>a+x.weight,0),i=pool.findIndex(x=>(n-=x.weight)<0);w.store.push(pool.splice(i<0?pool.length-1:i,1)[0].id);}}return {goods:Object.fromEntries(w.store.map((id,i)=>[i,{...byId('pvpStoreGoods',id),is_sold:!!w.sold[i],count:w.sold[i]?0:byId('pvpStoreGoods',id).count}])),refreshTime:(w.storePeriod+1)*interval};}
  function enqueue8(s,op){op.gameTime=NetLocalHandler.SEVER_ADD_OP_TIME;(s.userOps||(s.userOps=[])).push(YHUserOp.ToNetData(op));}
  function team8(s,w,id){must(Number.isInteger(id)&&id>=0&&id<5,'陣容不存在');if(!w.teams[id]){must(id===0,'尚未解鎖陣容');let t=YHPVPManager.instance.fastCreateTeam(id);w.teams[id]=t.toJson();w.teams[id].storeLevel=+s.data.storeLevel;}const t=clone8(w.teams[id]);t.id=id;t.clerks=t.clerks||[];t.floors=t.floors||{};t.replenishment=t.replenishment||{stockGoods:[],addNun:0};t.replenishment.stockGoods=t.replenishment.stockGoods||[];return t;}
  function matchPlayer8(t,s,index){let d=clone8(t);d.id=index;d.storeLevel=+d.storeLevel>1?+d.storeLevel:+s.data.storeLevel;d.dayCount=0;d.day=0;d.seed=1234567+index;d.wallet={mCurrencyMap:{101:0,102:0}};d.visitors={};d.goods=d.goods||{};d.clerks=d.clerks||[];d.replenishment=d.replenishment||{stockGoods:[],addNun:0};d.replenishment.gameTime=0;d.replenishment.type=10;d.replenishment.isHandle=false;d.replenishment.stockGoods=d.replenishment.stockGoods||[];d.marketDepartmentInfo=d.marketDepartmentInfo||clone8(s.data.marketDepartmentInfo||{});d.marketDepartmentInfo.cityMap=d.marketDepartmentInfo.cityMap||{};d.truckCenterInfo=d.truckCenterInfo||clone8(s.data.truckCenterInfo||{speedLv:3,capacityLv:3,useTruck:5000,haveTruck:[5000]});return d;}
  async function fight8(s,w,target){must(welfareRunning()&&isOpen(MapType.Out_Bussiness),'請先開始經營並解鎖商會');must(w.times>0,'今日挑戰次數已用完');const r=findRobot8(target);must(r&&w.rivals.includes(r.record_id)&&!w.defeated[r.record_id],'對手不在目前清單或已挑戰成功');const my=team8(s,w,w.currentTeam);must(my.clerks.length>0&&my.replenishment.stockGoods.length>0&&Object.keys(my.floors[0]?.caseMap||{}).length>=3,'請先配置陣容、設施及進貨');const core=ConfigManager.instance.coreConfig, seed=100000+(w.season%10000)*10000+(w.seq%10000)+r.id;
    const info={mapId:season8(s,w).map_1,pvpSeed:seed,players:[matchPlayer8(my,s,0),matchPlayer8(JSON.parse(r.data),s,1)]};
    const game=YHPVPGame.create(YHPVPInfo.create(clone8(info)),core);let steps=0;while(!game.isFinish()&&steps<120000){for(let k=0;k<500&&!game.isFinish();k++){game.updateFrame();steps++;}await new Promise(r=>setTimeout(r,0));}must(game.isFinish(),'競賽未完成，沒有扣除挑戰次數');const result=clone8(game.pvpResult);const b=core.configs.PVPBaseConfig;const scores={};for(const i of [0,1]){const f=result.mResultMap[i];if(f&&f.signMoney===undefined)f.signMoney=0;must(f&&Number.isFinite(f.bill)&&Number.isFinite(f.signMoney),'競賽結算資料錯誤');const rate=core.configs.getLvRange(YHLvRangeType.STORE_RECORD_EFFECT_RATE,f.feedback).value;scores[i]=Math.round(rate*(Math.round(f.bill*b.score_bill_rate.rate)+Math.round(f.signMoney*b.score_sign_money_rate.rate)));must(Number.isFinite(scores[i]),'競賽分數無效');}
    // Local server policy: original reward constants; no automatic victory or free season gifts.
    const win=scores[0]>scores[1],addScore=Math.max(0,Math.min(win?base8('winRewardScore'):base8('loseRewardScore'),(win?base8('winRewardScoreLimit'):base8('loseRewardScoreLimit'))-w.dailyScore)),addCoin=win?Math.max(0,Math.min(base8('winRewardCoin'),base8('winRewardCoinLimit')-w.dailyCoin)):0;
    w.times--;w.score+=addScore;w.coin+=addCoin;w.dailyScore+=addScore;w.dailyCoin+=addCoin;if(win){w.totalWins++;w.dayWin++;w.streak++;w.maxStreak=Math.max(w.maxStreak,w.streak);w.defeated[r.record_id]=true;}else w.streak=0;
    const own=self8(s,w),opp={record_id:r.record_id,name:r.name,head:r.head,level:r.level,score:rank8(s,w).find(x=>x.record_id===r.record_id)?.score||0};const out={pvpData:info,mapId:info.mapId,info:{0:own,1:opp},result,score:scores,win,season:playerSeason8(s,w),point_add:{add_coin:addCoin,add_score:addScore,score:[scores[0],scores[1]]}};w.records.unshift({id:'match-'+(++w.seq),attacker:own,defender:opp,isWin:win,isRevenge:true,time:now(),point_add:out.point_add});w.records=w.records.slice(0,20);b3RecordReplay(s,w,w.records[0].id,out);return out;
  }
  function friend8(r,w){return b3Friend(r,w);}
  function mail8(w){return w.mail.filter(x=>!x.deleted&&(!x.expire||x.expire>now())).map(x=>({...clone8(x),msg:x.msg??x.content??'',info:x.info??'',data:Array.isArray(x.data)?clone8(x.data):[]}));}
  const worldDaily8=(r,w)=>{r.daily=r.daily||{};r.daily.online={time:w.online,pre_time:w.online,times:w.onlineClaims};r.daily[GameDailyData.SUPPLIER_ADD_EXP_BOOM_KEY]=w.supplierBoom;r.daily[GameDailyData.SUPPLIER_ADD_EXP_BOOM_AD_KEY]=w.supplierAd;return r;};
  let onlineTick8=Date.now(), lastOnlineWrite8=0;
  function track8(s,w){let t=Date.now(),dt=Math.max(0,Math.min(15,Math.floor((t-onlineTick8)/1000)));if(dt>0){onlineTick8=t;if(!document.hidden&&welfareView())w.online=Math.min(1200,w.online+dt);}return w;}
  const cfgLoad8=ConfigManager.prototype.loadConfigImpl;
  ConfigManager.prototype.loadConfigImpl=async function(n){let r=await cfgLoad8.call(this,n);if(n==='pvpSeason'){let map=3;try{const w=read()?.kinAssist?.world8;map=w?.season===slot8()?(w.ecologyB3?.map||3):w?b3Map(slot8()):3;}catch(_){}const maps=[map,map,map].join(',');return r.map(x=>+x.id===99?{...x,name:'離線商會・AI 賽季',start:seasonBase8+slot8()*worldPeriod,end:seasonBase8+(slot8()+1)*worldPeriod,top_show_end:seasonBase8+(slot8()+1)*worldPeriod,map_1:maps,map_2:maps,map_3:maps,map_4:maps}:x);}return r;};
  const login8=GameData.prototype.onLogin;
  GameData.prototype.onLogin=function(t){const s=read(),w=get8(s);t.pvpCoin=w.coin;t.recordInfo={recordId:'kin-self'};t.pvpSeasonInfo={season_id:99,rank_info:{}};worldDaily8(t,w);write(s);let r=login8.call(this,t);this.setAccountId('kin-self');this.pvpCoin=w.coin;this.friendData.setInteractionCount(w.interactions);this.friendData.friendCount=w.friends.length;return r;};
  // Validated, finite advertising categories. Server-mediated categories create tickets, not unearned gifts.
  const adTickets8=new Set([146,147,148,149]);
  for(const id of [130,131,135,138,139,141,143,144,145,146,147,148,149,150]){SUPPORTED.add(id);LABELS[id]=({130:'旅行',131:'商品簽約',135:'一般廣告',138:'員工培訓',139:'商品購入',141:'貨車研究',143:'銀行救助',144:'銀行延期',145:'貸款申請',146:'遊玩時長',147:'商會進修',148:'商會挑戰次數',149:'商會對手刷新',150:'巴士',151:'鑽石骰子',152:'廣告骰子',153:'商品碎片'})[id];}
  // Scope direct-action ads to original client-side effects (which run after ad completes).
  const localAd8=NetLocalHandler.prototype.deal;
  const service8=new Set(['game/pvp/info','game/pvp/get_team','game/pvp/set_team','game/pvp/unlock_team','game/pvp/get_rivals','game/pvp/challenge','game/pvp/rank','game/pvp/record_list','game/pvp/record_get','game/pvp/receive_win_reward','game/pvp/receive_season_reward','game/pvp/store_get','game/pvp/store_refresh','game/pvp/store_buy','game/pvp/supplier_add_exp','game/pvp/supplier_sign','game/friend/recommend','game/friend/search','game/friend/get','game/friend/apply','game/friend/apply_get','game/friend/apply_confirm','game/friend/delete','game/friend/do','game/friend/securityClerks','game/data/get_mails','game/data/read_mail','game/data/delete_mail','game/data/receive_mail','game/data/get_online_time_reward','game/data/receive_recharge_reward','game/data/receive_vip_day_reward','game/data/buy_vip_card','game/data/vip_gift','game/data/cost_vip_item']);
  let runningMatch8=false;
  NetLocalHandler.prototype.deal=async function(cmd){const node=cmd.node,p=cmd.data||{};
    // Enhance the original daily response without issuing a second notification.
    if(node===NetDailyGet.cmd){try{let s=read(),w=track8(s,get8(s));let r=worldDaily8(dailyResponse(s),w);write(s);syncWelfare(s);return finish(this,cmd,r);}catch(e){return denied7(this,cmd,e.message);}}
    if(node===NetAdEnd.cmd&&adTickets8.has(+p.type)){
      try{let s=read(),w=track8(s,get8(s)),a=state(s),id=+p.type,c=cfg(id),paid=+p.cost_vip_item===1,price=cost(id,a);must(+p.isEnd===1&&remaining(id,a)>0,'廣告額度已用完');must(welfareView()&&welfareView().proxyMgr.allConditionFactoryCheck(c.conditions),'尚未解鎖');if(id===146)must(w.onlineClaims<4&&w.online>=(w.onlineClaims+1)*300,'遊玩時間不足或已領取');if(id===147)must(w.supplierAd>0,'今日進修廣告額度已滿');if(id===148||id===149)must(isOpen(MapType.Out_Bussiness),'尚未解鎖商會');if(paid)must(+p.item_id===140&&+p.count===price&&debit(a,price),'鑽石不足或費用錯誤');else must(price<=gc().adAsDiamond,'需使用鑽石');if(id===148){w.times+=1;}else if(id===149){rivals8(s,w,true);}else w.tickets[id]=1;a.used[id]=(a.used[id]||0)+1;a.lifetime[id]=(a.lifetime[id]||0)+1;if(!paid&&a.today<gc().adCountDailyTimes){a.today++;a.count++;}write(s);sync(a);return finish(this,cmd,{ret:0,type:id,point:s.point,lastPointRestore:s.lastPointRestore,vip_data:vip(a),adCount:a.count});}catch(e){return denied7(this,cmd,e.message);}}
    if(!service8.has(node))return localAd8.call(this,cmd);
    try{let s=read();must(s?.data,'尚未初始化');let w=track8(s,get8(s)),r={},a=state(s),g=GameData.getInstance(),saveNow=true;
      if(node.startsWith('game/pvp/'))must(isOpen(MapType.Out_Bussiness),'商會尚未解鎖');
      switch(node){
      case 'game/pvp/info': r={score:w.score,coin:w.coin,winCount:w.totalWins,rewardData:{},rivalsDailyTimes:w.times,season:season8(s,w),pvp_info_ex:{new_battle_log:false},playerSeason:playerSeason8(s,w),currentTeam:w.currentTeam,teamCount:Math.max(1,Object.keys(w.teams).length)};break;
      case 'game/pvp/get_team':r={data:team8(s,w,+p.teamId),currentTeam:w.currentTeam};break;
      case 'game/pvp/set_team':{const id=+p.teamId;must(id===0||w.teams[id],'尚未解鎖陣容');must(p.data&&p.data.floors&&Array.isArray(p.data.clerks||[]),'陣容資料錯誤');w.teams[id]=clone8(p.data);w.teams[id].storeLevel=+s.data.storeLevel;w.currentTeam=id;r={team:clone8(w.teams[id]),currentTeam:id};break;}
      case 'game/pvp/unlock_team':{const id=+p.id,c=byId('pvpTeamUnlock',id);must(c&&id>0&&!w.teams[id],'陣容不存在或已解鎖');const [currency,amount]=String(c.need).split(',').map(Number);must(currency===140&&debit(a,amount),'鑽石不足');w.teams[id]=YHPVPManager.instance.fastCreateTeam(id).toJson();w.teams[id].id=id;sync(a);r={sync:{diamond:a.diamond}};break;}
      case 'game/pvp/get_rivals':r=rivals8(s,w);break;
      case 'game/pvp/challenge':{must(!runningMatch8,'比賽正在進行');runningMatch8=true;try{rivals8(s,w);const data=await fight8(s,w,String(p.target));const latest=read();if(latest?.data){latest.kinAssist=latest.kinAssist||{};latest.kinAssist.world8=w;s=latest;}r={data};}finally{runningMatch8=false;}break;}
      case 'game/pvp/rank':{let list=rank8(s,w),level=seasonLevel8(s);r={data:{1:[],2:[],3:[],4:[],[level]:list},self:list.find(x=>x.record_id==='kin-self')};break;}
      case 'game/pvp/record_list':r={data:clone8(w.records),t:now()};break;
      case 'game/pvp/record_get':{const rec=w.records.find(x=>x.id===String(p.id||p.record_id));must(rec,'找不到紀錄');r={data:{...clone8(rec),replay:clone8(b3World(s,w).replays[rec.id]||null)}};break;}
      case 'game/pvp/receive_win_reward':{const grade=+p.grade,c=rows('pvpReward').find(x=>x.grade===grade&&x.level===seasonLevel8(s));must(c&&w.dayWin>=c.winCount&&!w.claimed.includes(grade),'未達連勝獎勵門檻或已領取');w.claimed.push(grade);w.score+=c.score;w.coin+=c.coin;r={reward:{score:c.score,coin:c.coin},season:playerSeason8(s,w),sync:{pvpCoin:w.coin}};break;}
      case 'game/pvp/receive_season_reward':must(w.lastSeason,'尚無已結算賽季');r={alreadyAwarded:true,reward:{150:w.lastSeason.coin},sync:{pvpCoin:w.coin}};break;
      case 'game/pvp/store_get':r=store8(s,w);break;
      case 'game/pvp/store_refresh':{const cost=Number(rows('pvpStoreBase').find(x=>x.key==='refreshCost')?.value)||5;must(w.coin>=cost,'商會幣不足');w.coin-=cost;r=store8(s,w,true);r.sync={pvpCoin:w.coin};break;}
      case 'game/pvp/store_buy':{store8(s,w);const idx=+p.id,c=byId('pvpStoreGoods',w.store[idx]);must(welfareRunning()&&c&&!w.sold[idx]&&!w.unique[c.id],'商品已售出或目前不能購買');must(w.coin>=c.price_count,'商會幣不足');queueWelfareGift(s,[[c.item,c.count]],'pvp-store-'+w.storePeriod+'-'+idx+'-'+(++w.seq));w.coin-=c.price_count;w.sold[idx]=1;if(c.unique)w.unique[c.id]=1;r=store8(s,w);r.sync={pvpCoin:w.coin,diamond:a.diamond};break;}
      case 'game/pvp/supplier_add_exp':{const main=welfareRunning(),v=welfareView();must(main&&+p.supplierId===333&&v.proxyMgr.checkMapCondition(MapType.SUPER_SUPPLIER_ADD),'尚未開放商會買手');const pending=(s.userOps||[]).filter(o=>o.gameTime===NetLocalHandler.SEVER_ADD_OP_TIME&&o.type===YHUserOpType.PVP_STORE_EXP_ADD).length;must(v.proxyMgr.getWalletPropNum(102)>=(pending+1)*base8('addExpConsume'),'簽約金不足');if(p.adEnd)must(w.tickets[147]&&w.supplierAd>0,'需先完成進修廣告');let n=base8('supplier_exp_base');if(w.supplierBoom>0){n=Math.round(n*(1+(w.seq%2)));w.supplierBoom--;}if(p.adEnd){n=Math.round(n*(1+base8('supplier_exp_ad_rate')/100));w.supplierAd--;delete w.tickets[147];}const op=new YHPVPStoreAddExpOp();op.supplierId=333;op.addExp=n;enqueue8(s,op);r={data:{op:{addExp:n}}};break;}
      case 'game/pvp/supplier_sign':{const main=welfareRunning(),v=welfareView(),id=+p.goodId,c=v.configMgr.getGoodsConfig(id);must(main&&c&&+c.supplier===333&&v.proxyMgr.allConditionFactoryCheck(c.conditions)&&!v.proxyMgr.isGoodInBag(id,0)&&!(s.userOps||[]).some(o=>o.type===YHUserOpType.SIGN_SUPER_GOOD&&+o.goodId===id),'商品不屬於商會買手、尚未解鎖或已簽約');const op=new YHSignSuperGoodsOp();op.goodId=id;enqueue8(s,op);break;}
      case 'game/friend/recommend':case 'game/friend/search':{let term=String(p.name||'').trim().toLowerCase();r={data:robots8().filter(x=>!w.friends.includes(x.accountId)&&(node.endsWith('recommend')||x.name.toLowerCase().includes(term)||x.accountId.includes(term))).slice(0,10).map(x=>friend8(x,w))};break;}
      case 'game/friend/get':r={data:w.friends.map(findRobot8).filter(Boolean).map(x=>friend8(x,w)),total:w.friends.length,event:clone8(w.interactions),eventCount:w.interactions.length};break;
      case 'game/friend/apply':{const id=String(p.target);must(findRobot8(id)&&!w.friends.includes(id)&&w.friends.length<gc().friendMax,'無法新增好友');w.friends.push(id);break;}
      case 'game/friend/apply_get':r={data:robots8().slice(0,3).filter(x=>!w.friends.includes(x.accountId)&&!w.dismissed.includes(x.accountId)).map(x=>friend8(x,w))};break;
      case 'game/friend/apply_confirm':{const id=String(p.target);must(findRobot8(id)&&!w.friends.includes(id),'申請已失效');if(+p.op===0){must(w.friends.length<gc().friendMax,'好友已滿');w.friends.push(id);}else if(!w.dismissed.includes(id))w.dismissed.push(id);break;}
      case 'game/friend/delete':w.friends=w.friends.filter(x=>x!==String(p.target));break;
      case 'game/friend/securityClerks':{const x=findRobot8(p.target_id);must(x&&w.friends.includes(x.accountId),'請先新增 AI 好友');r={data:JSON.parse(x.data).clerks.filter(c=>c.workTypes?.battle===1)};break;}
      case 'game/friend/do':{const id=String(p.target),ev=+p.event,c=byId('interactionConfig',ev);must(welfareRunning()&&w.friends.includes(id)&&c,'無法互動');const e=c.interactionType,security=e===InteractionType.security,bad=[InteractionType.poster,InteractionType.shock].includes(e),cfg8=welfareView().configMgr.interactionBaseConfig;must(security||bad,'此互動不適用');if(security)must(JSON.parse(findRobot8(id).data).clerks.some(c=>c.workTypes?.battle===1),'好友沒有可用安保');must(w.interactions.length<cfg8.interactionMax&&!w.interactions.some(x=>x.target===id&&(security?x.event===e:[1,2].includes(x.event))),'已與此好友互動或今日上限');must(w.interactions.filter(x=>security?x.event===e:[1,2].includes(x.event)).length<(security?cfg8.securityTimes:cfg8.destroyTimes),'今日額度已用完');w.interactions.push({target:id,event:e,id:ev,time:now()});b3World(s,w).profiles[id].interactions++;r={event:clone8(w.interactions),eventCount:w.interactions.length};break;}
      case 'game/data/get_mails':r={mails:mail8(w)};break;
      case 'game/data/read_mail':case 'game/data/delete_mail':case 'game/data/receive_mail':{must(Array.isArray(p.mailIds)&&p.mailIds.length<=60,'郵件 ID 錯誤');for(const id of new Set(p.mailIds.map(String))){const m=w.mail.find(x=>String(x.id)===String(id)&&!x.deleted);if(!m)continue;if(node.endsWith('read_mail'))m.isRead=1;else if(node.endsWith('delete_mail')){must(!m.data.length||m.status===1,'尚有未領獎勵');m.deleted=true;}else{must(welfareRunning()&&m.status!==1&&m.data.length&&(!m.expire||m.expire>now()),'無可領取的郵件獎勵');if(id===FIRST_GIFT_MAIL11){must(!busy&&!shopBusy&&!dayBusyB1&&!runningMatch8,'請先完成其他操作');const gifts=claimFirstGift11(s,w,welfareRunning());const op=new YHUserGiftOp();op.uid='kin-welfare-mail-'+id;op.spends=[];op.gifts=gifts;op.is_show=true;enqueue8(s,op);}else queueWelfareGift(s,m.data.map(x=>[+x.id,+x.num]),'mail-'+id);m.status=1;m.isRead=1;}}break;}
      case 'game/data/get_online_time_reward':{must(welfareRunning()&&w.tickets[146]&&w.onlineClaims<4&&w.online>=(w.onlineClaims+1)*300,'尚未達遊玩時間或已領取');const op=new YHGetOnlineGiftOp();op.gifts={90015:PropInfo.create(90015,1)};enqueue8(s,op);w.onlineClaims++;delete w.tickets[146];r={rewardId:w.onlineClaims};break;}
      case 'game/data/receive_recharge_reward':case 'game/data/receive_vip_day_reward':case 'game/data/buy_vip_card':case 'game/data/vip_gift':{const main=checkGame();must(main&&!shopBusy&&!busy,'請在經營畫面操作');const action=node.endsWith('receive_recharge_reward')?{type:'claim',id:+(p.id??p.rewardId)}:node.endsWith('receive_vip_day_reward')?{type:'monthDaily',id:1}:node.endsWith('buy_vip_card')?{type:'month',id:1}:null;must(action,'請使用離線經營商城兌換此商品');const res=purchase(s,action,main);if(res.gifts.length){const op=new YHUserGiftOp();op.uid='kin-native-vip-'+(++w.seq);op.spends=[];op.gifts=res.gifts;op.is_show=false;enqueue8(s,op);}syncShop(s);r={vipInfo:vipInfo(shopState(s)),vip_info:vip(a),sync:{diamond:a.diamond},point:s.point,lastPointRestore:s.lastPointRestore};break;}
      case 'game/data/cost_vip_item':throw Error('請由原始廣告或離線商城的付款按鈕操作');
      default:throw Error('未支援的本機服務');}
      if(saveNow){const previous=egret.localStorage.getItem('local');try{write(s);}catch(e){const rid=node==='game/pvp/challenge'&&w.records[0]?.id;if(!rid||!w.ecologyB3?.replays?.[rid]||egret.localStorage.getItem('local')!==previous)throw e;delete w.ecologyB3.replays[rid];write(s);rememberError10('optional replay storage',e);}}
      if(node==='game/data/receive_mail')r={...r,point:s.point,lastPointRestore:s.lastPointRestore,sync:{diamond:state(s).diamond}};
      try{if(['game/pvp/store_buy','game/pvp/store_refresh','game/pvp/receive_win_reward','game/pvp/info','game/pvp/receive_season_reward'].includes(node))g.pvpCoin=w.coin;if(['game/friend/apply','game/friend/apply_confirm','game/friend/delete'].includes(node))g.friendData.friendCount=w.friends.length;if(node==='game/data/receive_mail'){syncShop(s);GameManager.getInstance().session?.setServerPoint?.({point:s.point,lastPointRestore:s.lastPointRestore});}}catch(e){rememberError10('world B3 UI sync',e);}
      return finish(this,cmd,{ret:0,...r});
    }catch(e){console.warn('Alpha8 service',node,e.stack||e);return denied7(this,cmd,e.message||String(e),!cmd.isWaitShow);}
  };
  YHOutMainUI.prototype._onClick_btnBussiness=async function(){if(!this._checkMapOpen(MapType.Out_Bussiness))return;try{const m=YHPVPManager.instance;await m.initData();await m.netGetTeam(m.currentTeam);FUIResManager.instance.openChange(YmFun.c(this).fun(()=>{new YHPVPMapUI(this.mStoreView).initView();this.mStoreView.redDotHandler.clickTarget(14);}));}catch(e){notify7('商會載入失敗：'+e.message);console.warn(e);}};
  YHPVPMapUI.prototype._onClickLastRank=function(){const s=read(),w=get8(s);notify7(w.lastSeason?'上季排名 '+w.lastSeason.rank+'，商會幣 '+w.lastSeason.coin:'尚無上季結算紀錄');};
  YHPVPMapUI.prototype._isFirstEnter=function(){return false;}; // Initial team is created by get_team; never overwrite user edits.
  const pvpRefresh8=YHPVPMainUI.prototype._refreshView;
  YHPVPMainUI.prototype._refreshView=function(){const r=pvpRefresh8.call(this);if(this.mSeasonName)this.mSeasonName.text='離線商會・AI 賽季';return r;};
  // Fix ranking UI's original sample external avatar URLs; use local profile list.
  UIRank.prototype.onPlatformInit=function(){const s=read();this.kinRank8=rank8(s,get8(s));this.mRankList.numItems=this.kinRank8.length;};
  UIRank.prototype.onRenderRank=function(i,view){const x=this.kinRank8?.[i];if(!x)return;const c=Gow.c(view);c.get('name').text=x.name;c.get('profit').text=String(x.score);c.get('rank').text=String(x.rank);const level=view.getController('levelCtrl'),self=view.getController('selfCtrl');if(level)level.selectedIndex=Math.min(level.pageCount-1,Math.max(0,Math.floor((x.level-1)/5)));if(self)self.selectedIndex=x.record_id==='kin-self'?1:0;};
  YHOutMainUI.prototype._onClick_btnRank=function(t){if(this.mBalloonnletType===2){if(this._checkMapOpen(MapType.Out_Rank))new UIRank();return;}return origRank7.call(this,t);};
  YHOnlineGiftMananger.prototype.onOnlineGift=async function(){try{let s=read(),w=track8(s,get8(s));must(welfareRunning()&&w.onlineClaims<4&&w.online>=(w.onlineClaims+1)*300,'遊玩時間不足或今日已領完');write(s);if(!w.tickets[146])await GameManager.getInstance().addADOp(146);const c=NetCommand.create(NetGetOnlineReward.cmd,new NetGetOnlineReward.Send);await NetMgr.instance.sendAsync(c);if(c.result.ret===0)await this.mStoreView.addUserOp(null);}catch(e){notify7(e.message||String(e));}};
  // Persist foreground time without using a frame loop or granting background time.
  setInterval(()=>{try{if(document.hidden||runningMatch8)return;let s=read();if(!s?.data||!welfareView())return;const old=s.kinAssist?.world8,before=old?[old.day,old.season,old.online,old.onlineClaims].join('|'):'';const w=track8(s,get8(s));if(before!==[w.day,w.season,w.online,w.onlineClaims].join('|'))write(s);}catch(_){}},10000);
  document.addEventListener('visibilitychange',()=>{onlineTick8=Date.now();});

  // Alpha 9: the original FairyGUI mall is the sole purchase surface.
  // All transactions use local saved balances and the existing native user-op queue.
  const titles9={910:'免廣告卡',911:'豪華組合禮包',1008:'30 天月卡',1010:'首次優惠月卡',1011:'橙色員工禮包',1012:'原版禮包（資料缺失）'};
  const product9=id=>byId('diamondStore',id);
  const productTitle9=x=>titles9[x.id]||`${x.diamond} 鑽石`;
  const costText9=x=>`${priceCredits(x)} 券`;
  function productAction9(x){return {type:'product',id:x.id};}
  function availability9(x,q){
    if(!x||x.id===1012)return '原版獎品設定缺失';
    if(x.id===1010&&q.owned.introMonth)return '首次優惠已使用';
    if(x.id===1011&&q.owned.orange)return '已兌換';
    if(x.id===910&&q.vipSkipUntil>shopNow())return '免廣告卡已生效';
    if(x.id===911&&(q.owned.combo||q.owned.orange||q.vipSkipUntil>shopNow()))return '組合禮包已不適用';
    return '';
  }
  function description9(x){
    if(x.id===911)return '免廣告權益 365 天、月卡 30 天、橙色員工禮包、2,000 永久鑽石';
    if(x.id===910)return '沿用原始免廣告卡期限；離線廣告仍保留原有次數及鑽石費用。';
    if(x.id===1011)return rows('vipBox').filter(y=>y.box_id===6001&&y.type===0).map(y=>propName(y.item)+' ×'+y.count).join('、');
    if([1008,1010].includes(x.id))return '月卡 30 天、原始購買獎勵與每日 30 鑽石、60 體力。';
    return x.diamond+' 永久鑽石';
  }
  function nativeRefresh9(mall){
    try{const s=read();if(!s?.data)return;syncShop(s);GameManager.getInstance().session?.setServerPoint({point:s.point,lastPointRestore:s.lastPointRestore});
      if(mall&&!mall.isDisposed){mall.refreshDiamond?.();mall.mDiamondTab?.refresh?.();mall.mRewardTab?.refresh?.();mall.mMallPropTab?.refresh?.();mall.mMallSkinTab?.refresh?.();}
      welfareView()?.refreshInfoView?.();
    }catch(e){console.warn('Alpha9 post-purchase refresh',e);}
  }
  async function nativeRedeem9(action,mall){const r=await redeem(action);notify7(r.msg);if(r.ok)nativeRefresh9(mall);return r;}
  function confirmProduct9(x,owner,mall){
    try{const s=read(),q=shopState(s),why=availability9(x,q);must(!why,why);must(checkGame(),'請在正常經營狀態兌換');must(credit(q)>=priceCredits(x),'經營券不足：目前 '+credit(q)+' 張');
      UIInfo.openConfirm(`${productTitle9(x)}\n${description9(x)}\n需 ${priceCredits(x)} 張經營券（持有 ${credit(q)} 張）\n每結算一天獲得一張券；升級後每累計 10 個結算日額外 3 張，商店升級另有獎勵。不會進行真實付款。`,'離線兌換',YmFun.c(owner).fun(()=>nativeRedeem9(productAction9(x),mall)));
    }catch(e){notify7(e.message||String(e));}
  }
  // Alpha 9.1: the original entry was hidden by the real-payment capability check.
  // Enable only the native mall button. Keep real billing disabled, and preserve other gates.
  YHStoreBottomEdge.prototype.initUpBtn=function(){
    this.mUpBtnTypes=[YHUpBtnType.diamondStore];
    if(this.mStoreView.viewHelper.checkADConditions(YHAdType.SKIP_END))this.mUpBtnTypes.push(YHUpBtnType.skip);
    this.mUpBtnTypes.push(YHUpBtnType.reward,YHUpBtnType.help);
    if(!this.mStoreView.proxyMgr.checkMapCondition(MapType.CLOSE_ONLINE_GIFT)&&this.mStoreView.viewHelper.checkADConditions(YHAdType.ONLINE_GIFT))this.mUpBtnTypes.push(YHUpBtnType.online);
    if(this.mStoreView.proxyMgr.checkHeadHunterActivity()&&this.mStoreView.proxyMgr.checkMapOpen(MapType.Out_HeadHunter))this.mUpBtnTypes.push(YHUpBtnType.headHunter);
    this.upBtnList.numItems=this.mUpBtnTypes.length;
  };
  // Disable all accidental original billing entry points; never simulate Google Play receipts.
  PaySession.prototype.processCharge=async function(){notify7('此版本只支援原生商城的本地經營券兌換');return false;};
  YHDiamondStoreUI.prototype.buyHandler=async function(){this.successDirty();this.refresh();};
  YHDiamondStoreUI.prototype.isProductInList=function(x){return [900,910,911,1001,1002,1003,1004,1005,1006,1007,1011,1012].includes(+x.id);};
  YHDiamondStoreUI.prototype._diamondFilterFun=function(){return true;};
  // Render the original resource templates, including the paid packs that the stock client hides.
  const diamondInit9=YHDiamondItem.prototype.refreshStoreItem,diamondClick9=YHDiamondItem.prototype._onClick;
  YHDiamondItem.prototype.refreshStoreItem=function(t,x){
    diamondInit9.call(this,t,x);
    const q=shopState(read());
    if(x.id===900){this.mDiamondNum.text=x.diamond+' 鑽石';return;}
    this.mTypeCtr.selectedIndex=0;this.mDiscountCtrl.selectedIndex=0;this.mZsCtr.selectedIndex=Math.max(0,Math.min(this.mZsCtr.pageCount-1,+x.icon||0));
    this.mDiamondNum.text=productTitle9(x);this.mSpeed.text=availability9(x,q)||costText9(x);
    this.mRedDot.visible=false;this.touchable=true;
  };
  YHDiamondItem.prototype._onClick=function(){if(this.mConfig.id===900)return diamondClick9.call(this);return confirmProduct9(this.mConfig,this,this.mDiamondStore.mallMainUI);};
  // Native mall header displays voucher balance without replacing either diamond balance.
  const mallDiamond9=YHMallMainUI.prototype.refreshDiamond;
  YHMallMainUI.prototype.refreshDiamond=function(){
    const r=mallDiamond9.call(this);
    try{const q=shopState(read());let f=this.kinCredits9;if(!f){f=new fgui.GTextField();f.fontSize=16;f.color=0x5c4030;f.autoSize=fgui.AutoSizeType.Both;f.touchable=false;this.mView.addChild(f);this.kinCredits9=f;}
      f.text='經營券：'+credit(q);const ref=this.mPayNumTF;f.x=Math.max(8,ref.x-f.width-12);f.y=ref.y; // position next to original diamond counter
      if(f.x+f.width>ref.x-3){f.x=8;f.y=Math.max(0,ref.y-20);}
    }catch(e){console.warn('Voucher header',e);}
    return r;
  };
  // Month card: use the original native two-price list; introductory discount once per save.
  YHVIPCardItem.prototype._vipRender=function(i,e){const x=product9(i===0?1010:1008),q=shopState(read());Gow.c(e).get('costTF').text=availability9(x,q)||costText9(x);e.getController('timeCtrl').selectedIndex=i===0?1:0;};
  const monthRender9=YHVIPCardItem.prototype._refreshView;
  YHVIPCardItem.prototype._refreshView=function(){const r=monthRender9.call(this);if(this.mVipBtnList&&this.mVipList)this.mVipBtnList.numItems=this.mVipList.length;return r;};
  YHVIPCardItem.prototype._onClick_buyBtn=function(){const x=product9(this.mVipBtnList.selectedIndex===0?1010:1008);confirmProduct9(x,this,this.mMainUI.mallMainUI);};
  YHVIPCardItem.prototype._getRewardNet=function(){const q=shopState(read());if(q.vipUntil<=shopNow()||q.vipClaimDay>=shopDay())return notify7('月卡未生效或今日已領取');const mall=this.mMainUI.mallMainUI;UIInfo.openConfirm('領取今日月卡獎勵：30 鑽石、60 體力','月卡',YmFun.c(this).fun(()=>nativeRedeem9({type:'monthDaily',id:1},mall)));};
  YHVIPCardItem.prototype._sendRewardVO=YHVIPCardItem.prototype._getRewardNet;
  // Old server activity maps are absent; populate the original cumulative reward cards from rechargeReward.
  const rewardRows9=()=>rows('rechargeReward').map(x=>({...x,eventId:x.id===1?ActType.first_charge:ActType.add_up_act,reward:Object.entries(typeof x.reward==='string'?JSON.parse(x.reward):x.reward).map(([id,num])=>({id:+id,num:+num}))}));
  YHRechargeReward.prototype.refresh=function(){
    const a=rewardRows9();this.mFirstRewardCom.visible=!!a.length;if(a.length)this.mFirstRewardCom.setData(a[0],-9,this.mStoreView,this.mMallMain);
    this.mActId=-9;this.mActList=a.slice(1);this.mRewardList.numItems=this.mActList.length;this.mTimeTitle.visible=false;this.mTimeText.visible=false;egret.clearTimeout(this.mTineFunKey);
  };
  YHRechargeItem.prototype._syncState=function(){const q=shopState(read()),x=this.mActConfig;this.mTypeCtr.selectedIndex=q.claimed[x.id]?2:q.recharged>=x.diamond?1:0;};
  YHRechargeItem.prototype._refresh=function(){if(this.isDisposed)return;const q=shopState(read()),x=this.mActConfig;this.mRechargeCtr.selectedIndex=x.id===1?0:1;this.mTip.text=x.id===1?'首次離線兌換獎勵':'累計兌換 '+x.diamond+' 鑽石';this.mProcess.setVar('value1',String(Math.min(q.recharged,x.diamond))).setVar('value2',String(x.diamond)).flushVars();this.mRewardList.numItems=x.reward.length;};
  YHRechargeItem.prototype._receive=async function(){return nativeRedeem9({type:'claim',id:this.mActConfig.id},this.mMallMain);};
  const canReceive9=GameActivityManager.prototype.haveCanReceive;
  GameActivityManager.prototype.haveCanReceive=function(){try{const s=read();if(s?.data){const q=shopState(s);if(rows('rechargeReward').some(x=>q.recharged>=x.diamond&&!q.claimed[x.id]))return true;}}catch(_){}return canReceive9.call(this);};
  // All fixed/rotating resource items and skins use the same ledger. Unsupported IDs stay absent.
  const goodsIds9=q=>[1,2,...q.stock,...rows('vipStore').filter(x=>YHPropType.isClerkSkin(x.item)).map(x=>x.id)];
  function mallGoods9(s){const q=shopState(s),goods={unique:q.owned.orange?[6001]:[]};for(const id of new Set(goodsIds9(q))){const x=byId('vipStore',id);if(!x)continue;const sold=id===1?!!q.owned.orange:(q.bought[id]||0)>=x.times||!!q.owned['store'+id]||!!(x.daily_num>=0&&(q.daily[id]||0)>=x.daily_num);goods[id]={...x,id:x.item,is_sold:sold};}return {goods,refreshTime:(q.rotation+1)*(gc().vipStoreRefresh||21600)};}
  const dealMall9=NetLocalHandler.prototype.deal;
  NetLocalHandler.prototype.deal=async function(cmd){
    if(cmd.node===NetMallProp.cmd){try{const s=read();must(s?.data,'尚未初始化');const r=mallGoods9(s);write(s);return finish(this,cmd,{ret:0,...r});}catch(e){return denied7(this,cmd,e.message);}}
    if(cmd.node===NetAdEnd.cmd&&+cmd.data?.type===200){try{const s=read(),q=shopState(s),a=state(s),c=cfg(200),p=cmd.data,price=cost(200,a),paid=+p.cost_vip_item===1;must(checkGame()&&c&&+p.isEnd===1&&remaining(200,a)>0&&welfareView().proxyMgr.allConditionFactoryCheck(c.conditions),'商城刷新尚未開放或次數用完');if(paid)must(+p.item_id===140&&+p.count===price&&debit(a,price),'鑽石不足或費用錯誤');else must(price<=gc().adAsDiamond,'需使用鑽石刷新');rollShop9(q,false);a.used[200]=(a.used[200]||0)+1;a.lifetime[200]=(a.lifetime[200]||0)+1;if(!paid&&a.today<gc().adCountDailyTimes){a.today++;a.count++;}write(s);sync(a);return finish(this,cmd,{ret:0,type:200,point:s.point,lastPointRestore:s.lastPointRestore,vip_data:vip(a),adCount:a.count});}catch(e){return denied7(this,cmd,e.message);}}
    return dealMall9.call(this,cmd);
  };
  YHMallPropUI.prototype.pay=function(t){const x=rows('diamondStore').find(x=>+x.vipId===+t.payId);return confirmProduct9(x,this,this.mMallMain);};
  YHMallPropUI.prototype.diamondBuy=function(t){return nativeRedeem9({type:'store',id:+t.key},this.mMallMain);};
  YHMallPropItem.prototype._payText=function(t){const x=rows('diamondStore').find(x=>+x.vipId===+t.payId);this.mCostTF.text=x?costText9(x):'不可兌換';};
  YHMallBoxUI.prototype._payText=function(){const x=rows('diamondStore').find(x=>+x.vipId===+this.mVipStoreItemInfo.payId);this.mBuyBtn.getChild('spend').text=x?costText9(x):'不可兌換';};
  // Avoid the old _refreshStore -> assistant redirection.
  YHMallPropUI.prototype._refreshStore=async function(){if(this.kinRefreshing9)return;this.kinRefreshing9=true;try{if(!cfg(200))return notify7('原版未提供此通路的刷新設定');if(!this.mStoreView.viewHelper.checkADConditions(200,true))return;await GameManager.getInstance().addADOp(200);await this._receive();this.mStoreView.viewHelper.refreshADBtn(200,this.mRefreshBtn);nativeRefresh9(this.mMallMain);}catch(e){notify7(e.message||'刷新未完成');}finally{this.kinRefreshing9=false;}};
  YHMallSkinUI.prototype.diamondBuy=function(t){if(t.is_sold)return notify7('造型已兌換');const mall=this.mMallMainUI;UIInfo.openConfirm('使用 '+t.price_count+' 鑽石兌換造型？','造型商城',YmFun.c(this).fun(()=>nativeRedeem9({type:'store',id:+t.key},mall)));};
  // A closed/failed resource request must never spin the original mall init loop.
  const receiveMall9=YHMallPropUI.prototype._receive;
  YHMallPropUI.prototype._receive=async function(){try{await receiveMall9.call(this);}catch(e){console.warn('Mall resources',e);this.mVipStore=[];this.mMallMain.vipStoreItemInfo=[];notify7('商城資料載入失敗，請重新開啟');}finally{this.mReceiveOver=true;if(!this.mMallMain.vipStoreItemInfo)this.mMallMain.vipStoreItemInfo=[];try{if(this.mMallMain.mMallSkinTab?.mStoreView&&!this.mMallMain.mMallSkinTab.isDisposed)this.mMallMain.mMallSkinTab.refresh();}catch(e){console.warn('Skin list refresh',e);}}};

/* Alpha 10 candidate: independent, testable economy and history policy. */
const Kin10Core = (() => {
  'use strict';
  const MAX_SAVE = 16 * 1024 * 1024, MAX_HISTORY = 30, MAX_HISTORY_BYTES = 24 * 1024 * 1024;
  const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
  const integer = (v,lo=0) => Number.isSafeInteger(Number(v)) && Number(v)>=lo && (typeof v==='number'||typeof v==='string'&&/^\d+$/.test(v));
  const dayOf = s => integer(s?.data?.dayCount,-1) ? Number(s.data.dayCount) : NaN;
  const levelOf = s => integer(s?.data?.storeLevel) ? Number(s.data.storeLevel) : NaN;
  const settlementDays = s => Object.keys(s?.financials||{}).filter(k=>/^(0|[1-9]\d*)$/.test(k)&&integer(k)&&Number(k)<=dayOf(s)&&s.financials[k]&&typeof s.financials[k]==='object'&&!Array.isArray(s.financials[k])).map(Number).sort((a,b)=>a-b);
  const clone = x => JSON.parse(JSON.stringify(x));
  function events(q,e){q.events.push(e);if(q.events.length>100)q.events.splice(0,q.events.length-100);}
  function updateBonus(q,s,at=Date.now()){
    const ds=settlementDays(s),highest=ds.length?ds[ds.length-1]:-1,lv=levelOf(s);
    if(!Number.isSafeInteger(dayOf(s))||!Number.isSafeInteger(lv))throw Error('Invalid settlement data');
    if(!q.a10){q.a10={v:1,lastDay:highest,lastLevel:lv,progress:0,bonus:0,events:[],transactions:[]};return q.a10;}
    const b=q.a10;
    if(b.v!==1||!Number.isSafeInteger(b.lastDay)||b.lastDay< -1||!integer(b.lastLevel)||!integer(b.progress)||b.progress>9||!integer(b.bonus)||!Array.isArray(b.events)||!Array.isArray(b.transactions))throw Error('Invalid Alpha10 voucher ledger');
    // New rewards require new settlement records. First install/import from A9 establishes a baseline.
    const count=ds.filter(d=>d>b.lastDay).length;
    if(count){
      const steps=Math.floor((b.progress+count)/10),amount=steps*3;
      b.progress=(b.progress+count)%10;b.lastDay=highest;
      if(amount){b.bonus+=amount;events(b,{kind:'ten-days',amount,day:highest,at});}
      if(lv>b.lastLevel){
        let amount=0;for(let l=b.lastLevel+1;l<=lv;l++){amount+=Math.min(10,3+Math.floor(l/5));if(l-b.lastLevel>=100)break;}
        b.lastLevel=lv;b.bonus+=amount;events(b,{kind:'level',amount,level:lv,day:highest,at});
      }
    }
    return b;
  }
  function credit(q){const days=Object.keys(q?.days||{}).filter(k=>/^(0|[1-9]\d*)$/.test(k)&&integer(k)&&q.days[k]===1).length;const bonus=q?.a10?.bonus??0,spent=q?.spent??0;if(!integer(bonus)||!integer(spent))throw Error('Invalid voucher balance');return Math.max(0,days+Number(bonus)-Number(spent));}
  function recordPurchase(q,entry){const b=q.a10;if(!b||!Array.isArray(b.transactions))throw Error('No voucher ledger');b.transactions.push({...entry});if(b.transactions.length>100)b.transactions.splice(0,b.transactions.length-100);}
  function encode(s){return JSON.stringify({format:'kin-offline-save-1',save:s});}
  function checksum(text){let h=2166136261;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,'0');}
  const byteLength=text=>new TextEncoder().encode(text).byteLength;
  function parse(text){
    if(typeof text!=='string'||byteLength(text)>MAX_SAVE)throw Error('JSON 解壓後超過 16 MiB');
    const p=JSON.parse(text.replace(/^\uFEFF/,''),(k,v)=>{if(k==='__proto__'||k==='prototype'||k==='constructor')throw Error('存檔含不允許的欄位');return v;});
    if(!p||typeof p!=='object'||Array.isArray(p)||p.format!==undefined&&p.format!=='kin-offline-save-1')throw Error('存檔格式不相容');
    const s=own(p,'save')?p.save:p,d=s?.data,w=d?.wallet?.mCurrencyMap;
    if(!s||Array.isArray(s)||!d||!Number.isSafeInteger(dayOf(s))||!Number.isSafeInteger(levelOf(s))||levelOf(s)>10000||!w||typeof w!=='object'||Array.isArray(w)||!Object.values(w).every(x=>typeof x==='number'&&Number.isFinite(x))||!Array.isArray(d.clerks)||!Array.isArray(s.userOps)||!Number.isFinite(s.point)||!Number.isFinite(s.lastPointRestore)||s.lastPointRestore<0)throw Error('存檔結構不完整');
    if(s.kinAssist?.shop?.a10)updateBonus(clone(s.kinAssist.shop),s);
    return s;
  }
  function snapshot(s,reason,at=Date.now()){
    const text=encode(s),bytes=byteLength(text);parse(text);
    return {at,day:dayOf(s),settledDay:settlementDays(s).at(-1)??-1,level:levelOf(s),reason:String(reason).slice(0,60),bytes,hash:checksum(text),text};
  }
  function checkSnapshot(row){if(!row||typeof row.text!=='string'||checksum(row.text)!==row.hash||byteLength(row.text)!==row.bytes)throw Error('歷史備份已損壞');return parse(row.text);}
  function prune(rows){let bytes=0,count=0;const remove=[];for(const r of [...rows].sort((a,b)=>(b.id??0)-(a.id??0))){const size=Number(r.bytes)||0;if(size<1||count>=MAX_HISTORY||bytes+size>MAX_HISTORY_BYTES){remove.push(r.id);continue;}count++;bytes+=size;}return remove;}
  function createHistory(idb){
    let opening=null;
    function open(){if(opening)return opening;opening=new Promise((resolve,reject)=>{if(!idb){reject(Error('此 WebView 不支援 IndexedDB'));return;}const r=idb.open('kin-offline-history-v1',1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('snapshots'))r.result.createObjectStore('snapshots',{keyPath:'id',autoIncrement:true});};r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>{db.close();opening=null;};resolve(db);};r.onerror=()=>reject(r.error||Error('歷史備份開啟失敗'));r.onblocked=()=>reject(Error('歷史備份資料庫被占用'));}).catch(e=>{opening=null;throw e;});return opening;}
    function done(tx){return new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onabort=tx.onerror=()=>reject(tx.error||Error('歷史備份交易失敗'));});}
    function req(r){return new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error||Error('歷史備份讀取失敗'));});}
    async function list(){const db=await open(),tx=db.transaction('snapshots','readonly'),fin=done(tx),[rows]=await Promise.all([req(tx.objectStore('snapshots').getAll()),fin]);return rows.sort((a,b)=>b.id-a.id).map(({text,...meta})=>meta);}
    async function get(id){const db=await open(),tx=db.transaction('snapshots','readonly'),fin=done(tx),[r]=await Promise.all([req(tx.objectStore('snapshots').get(Number(id))),fin]);checkSnapshot(r);return r;}
    async function add(row,{oncePerDay=false,oncePerVersion=false}={}){
      checkSnapshot(row);const db=await open(),tx=db.transaction('snapshots','readwrite'),fin=done(tx),store=tx.objectStore('snapshots');let result=null;
      // Keep requests in the same transaction; no async gap after the IDB callback.
      const scan=store.getAll();scan.onsuccess=()=>{const rows=scan.result;if(rows.some(r=>r.hash===row.hash&&r.text===row.text||oncePerDay&&r.id===Math.max(...rows.filter(x=>x.reason==='每日結算').map(x=>x.id))&&(r.settledDay??r.day)===(row.settledDay??row.day)||oncePerVersion&&r.reason===row.reason))return;const add=store.add(row);add.onsuccess=()=>{result=add.result;for(const id of prune([...rows,{...row,id:result}]))store.delete(id);};};
      await fin;return result;
    }
    return {list,get,add};
  }
  return {MAX_SAVE,MAX_HISTORY,MAX_HISTORY_BYTES,dayOf,levelOf,settlementDays,updateBonus,credit,recordPurchase,encode,checksum,byteLength,parse,snapshot,checkSnapshot,prune,createHistory};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Kin10Core;

  // Alpha 10 candidate. Loaded inside the Alpha 9.1 offline IIFE, after all original hooks.
  const history10=Kin10Core.createHistory((()=>{try{return window.indexedDB;}catch(_){return null;}})());
  const diag10={version:11,history:'尚未檢查',calls:{},lastErrors:[],fps:'original'};
  let pendingHistory10=null,lastHistoryDay10=-1,historyTimer10=null,startupHistory10=false,transferBusy10=false;
  const idle10=()=>!busy&&!shopBusy&&!runningMatch8&&!dayBusyB1&&!releaseReplayBusy&&!auto13Busy;
  function rememberError10(where,e){diag10.lastErrors.push({where:String(where).slice(0,100),at:Date.now(),message:String(e?.message||e).slice(0,220)});if(diag10.lastErrors.length>20)diag10.lastErrors.shift();}
  const oldShopState10=shopState;
  shopState=function(s){const q=oldShopState10(s);Kin10Core.updateBonus(q,s);return q;};
  const oldPurchase10=purchase;let purchaseDepth10=0;
  purchase=function(s,action,main){
    if(purchaseDepth10)return oldPurchase10.apply(this,arguments);
    purchaseDepth10++;
    try{
      const q=shopState(s),before={credit:credit(q),diamond:balance(state(s)),point:s.point};
      const r=oldPurchase10.apply(this,arguments);
      const after={credit:credit(r.q),diamond:balance(r.s),point:s.point};
      Kin10Core.recordPurchase(r.q,{at:Date.now(),day:Kin10Core.dayOf(s),type:String(action.type),id:Number(action.id),creditSpent:before.credit-after.credit,diamonds:after.diamond-before.diamond,points:after.point-before.point,gifts:(r.gifts||[]).map(x=>({id:x.id,num:x.num}))});
      return r;
    }finally{purchaseDepth10--;}
  };
  // No billing routes are re-enabled. This setting records a LOCAL preference only.
  const oldDeal10=NetLocalHandler.prototype.deal;
  NetLocalHandler.prototype.deal=async function(cmd){
    const node=String(cmd?.node||'unknown'),start=performance.now(),bucket=diag10.calls[node]||(diag10.calls[node]={count:0,errors:0,maxMs:0});
    bucket.count++;
    try{
      let result;
      if(typeof NetVisitable!=='undefined'&&node===NetVisitable.cmd){
        try{const p=cmd.data||{},s=read();must(s?.data&&(p.visitable===0||p.visitable===1),'設定無效');
        state(s).offlineVisitable10=p.visitable;write(s);GameData.getInstance().visitable=!!p.visitable;
        result=finish(this,cmd,{ret:0,visitable:p.visitable});}catch(e){result=denied7(this,cmd,e.message||String(e));}
      }else result=await oldDeal10.apply(this,arguments);
      if(Number(cmd.result?.ret??0)!==0)bucket.errors++;
      // Only successful native day-end updates the earning ledger; never synthesize a settlement.
      if(typeof NetDayEnd!=='undefined'&&node===NetDayEnd.cmd&&cmd.result?.ret===0){
        try{const s=read();if(s?.data){const before=JSON.stringify(s.kinAssist?.shop?.a10||null);const q=shopState(s);if(before!==JSON.stringify(q.a10))write(s);scheduleHistory10();}}catch(e){rememberError10('day-end ledger',e);}
      }
      return result;
    }catch(e){bucket.errors++;rememberError10(node,e);throw e;}
    finally{bucket.maxMs=Math.max(bucket.maxMs,Math.round(performance.now()-start));}
  };
  const oldLogin10=GameData.prototype.onLogin;
  GameData.prototype.onLogin=function(t){const r=oldLogin10.apply(this,arguments);try{const v=read()?.kinAssist?.offlineVisitable10;if(v===0||v===1)this.visitable=!!v;}catch(e){rememberError10('visit preference',e);}return r;};
  async function takeHistory10(reason,s=read(),opts={}){
    if(!s?.data)throw Error('遊戲尚未初始化');const row=Kin10Core.snapshot(s,reason);
    await history10.add(row,opts);diag10.history='歷史備份可用';return row;
  }
  function scheduleHistory10(){
    if(historyTimer10!==null)return;
    historyTimer10=setTimeout(async()=>{historyTimer10=null;if(document.hidden)return;if(!idle10()||transferBusy10||pendingHistory10){scheduleHistory10();return;}
      try{
        const s=read();if(!s?.data)return;const ds=Kin10Core.settlementDays(s),d=ds.length?ds[ds.length-1]:-1;
        if(!startupHistory10){const previous=await history10.list();pendingHistory10=takeHistory10('1.8 首次快照',s,{oncePerVersion:true});await pendingHistory10;
          if(d>=0&&!previous.some(r=>(r.settledDay??r.day)===d)&&!(await history10.list()).some(r=>(r.settledDay??r.day)===d)){pendingHistory10=takeHistory10('每日結算',s,{oncePerDay:true});await pendingHistory10;}
          startupHistory10=true;lastHistoryDay10=d;return;}
        if(d<lastHistoryDay10){lastHistoryDay10=d;return;}
        if(d<=lastHistoryDay10||d<0)return;
        pendingHistory10=takeHistory10('每日結算',s,{oncePerDay:true});await pendingHistory10;lastHistoryDay10=d;
      }catch(e){diag10.history='自動歷史備份失敗，請手動匯出 JSON';rememberError10('history',e);}
      finally{pendingHistory10=null;}
    },1500);
  }
  // Observe successful local writes, not render frames. No extra writes to the active save.
  // Beta 2: lifecycle and visibility events schedule history; no scan timer on every operation write.
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)scheduleHistory10();});
  function verifiedWrite10(key,value){egret.localStorage.setItem(key,value);if(egret.localStorage.getItem(key)!==value)throw Error('儲存空間寫入失敗或不足');}
  function verifySave10(text){const s=Kin10Core.parse(text);YHUserInfo.create(JSON.parse(JSON.stringify(s.data)));return s;}
  async function restoreSelected10(text,reason){
    must(idle10(),'請先完成目前操作');const s=verifySave10(text);
    const b=KinBeta1.brief(s);if(!confirm('載入第 '+b.day+' 天、等級 '+b.level+' 的進度？\n鈔票：'+(b.cash??'—')+'；員工：'+b.staff+'；待處理操作：'+b.queued+'\n目前進度會先建立還原備份。'))return false;
    const oldRaw=egret.localStorage.getItem('local');const old=JSON.parse(oldRaw||'null');must(old?.data,'目前存檔尚未初始化');
    // Require a verified safety copy before replacing the current archive. IDB can fail independently of localStorage.
    let safe=false;try{await takeHistory10(reason,old);safe=true;}catch(e){rememberError10('pre-restore history',e);}
    must(idle10()&&egret.localStorage.getItem('local')===oldRaw,'等待備份時遊戲進度已變更，請重試');
    const backup=JSON.stringify({at:Date.now(),save:old});try{verifiedWrite10(BACKUP,backup);safe=true;}catch(e){rememberError10('pre-restore local backup',e);}must(safe,'無法建立可靠的舊進度備份，已取消匯入；請先匯出外部 JSON');
    const raw=JSON.stringify(s);
    try{verifiedWrite10('local',raw);}catch(e){try{if(egret.localStorage.getItem('local')!==oldRaw)verifiedWrite10('local',oldRaw);}catch(rollback){rememberError10('restore rollback',rollback);throw Error('寫入及回復皆失敗，請從外部 JSON 還原');}throw e;}
    externalImportedB2();location.reload();return true;
  }
  // Replace only the old assistant file-transfer section; the original native mall remains the sole purchase UI.
  installTransfer7=function(panel){
    const section=document.createElement('div');section.style.cssText='margin-top:12px;border-top:1px solid #b79b72;padding-top:10px;display:grid;gap:7px';
    const title=document.createElement('b');title.textContent='存檔與診斷（1.8）';
    const status=document.createElement('div');status.style.cssText='font-size:12px;white-space:pre-wrap';
    const row=()=>{const e=document.createElement('div');e.style.cssText='display:flex;flex-wrap:wrap;gap:6px';return e;};
    const btn=(label,fn)=>{const e=document.createElement('button');e.textContent=label;e.onclick=fn;return e;};
    const fileRow=row(),historyRow=row(),fpsRow=row();const select=document.createElement('select');select.style.cssText='width:100%;font-size:13px';select.setAttribute('aria-label','歷史備份');
    const note=document.createElement('small');note.textContent='歷史備份最多 30 份、24 MiB；儲存在 App 內，解除安裝會消失。請定期另存外部 JSON。';
    const area=document.createElement('textarea');area.readOnly=true;area.style.cssText='display:none;width:100%;height:100px;box-sizing:border-box;user-select:text;touch-action:auto';
    let picker=null;const controls=[];
    function lock(v){transferBusy10=v;for(const x of controls)x.disabled=v;select.disabled=v;}
    const ready=()=>must(!transferBusy10&&idle10(),'請先完成目前遊戲或檔案操作');
    function start(kind,payload){picker=kind;const r=window.prompt(kind==='export'?'kin.export.json':'kin.import.json',payload);if(r!=='started'){picker=null;throw Error('Android 檔案選擇器無法開啟');}}
    async function list(){try{const rows=await history10.list();select.replaceChildren();for(const r of rows){const e=document.createElement('option');e.value=String(r.id);e.textContent=`第 ${r.day} 天｜Lv.${r.level}｜${r.reason}｜${new Date(r.at).toLocaleString('zh-TW')}`;select.appendChild(e);}diag10.history='歷史備份 '+rows.length+' 份';status.textContent=diag10.history;}catch(e){diag10.history='歷史備份不可用';status.textContent=diag10.history+'：'+e.message;}}
    function operation(fn){return async()=>{try{ready();lock(true);await fn();}catch(e){status.textContent=e.message||String(e);rememberError10('file transfer',e);}finally{if(!picker)lock(false);}};}
    async function flush(){const main=welfareRunning();if(main)await main.addUserOp(null);must(idle10(),'請先完成目前操作');const s=read();must(s?.data,'遊戲尚未初始化');return s;}
    const ex=btn('匯出目前 JSON',operation(async()=>{const s=await flush(),text=Kin10Core.encode(s);verifySave10(text);status.textContent='請選擇儲存位置';start('export',text);}));
    const im=btn('選擇 JSON 匯入',operation(async()=>{status.textContent='請選擇 JSON 存檔';start('import','');}));
    const snap=btn('新增歷史快照',operation(async()=>{await takeHistory10('手動快照',await flush());await list();}));
    const refresh=btn('更新清單',operation(list));
    const exportOld=btn('匯出選定備份',operation(async()=>{must(select.value,'請選擇備份');const r=await history10.get(select.value);start('export',Kin10Core.encode(verifySave10(r.text)));}));
    const restoreOld=btn('還原選定備份',operation(async()=>{must(select.value,'請選擇備份');const r=await history10.get(select.value);if(!await restoreSelected10(r.text,'歷史還原前'))status.textContent='已取消還原';}));
    const exportAuto13=btn('匯出模擬前 JSON',operation(async()=>{const text=egret.localStorage.getItem(AUTO13_BACKUP);must(text,'尚未建立模擬前備份');verifySave10(text);start('export',text);}));const exportPoint15=btn('匯出補扣前 JSON',operation(async()=>{const text=egret.localStorage.getItem(POINT_ADJUST15_BACKUP);must(text,'尚未建立補扣前備份');verifySave10(text);start('export',text);}));const exportMakeup16=btn('匯出補發前 JSON',operation(async()=>{const text=egret.localStorage.getItem(POINT_MAKEUP16_BACKUP);must(text,'尚未建立補發前備份');verifySave10(text);start('export',text);}));controls.push(ex,im,snap,refresh,exportOld,restoreOld,exportAuto13,exportPoint15,exportMakeup16);fileRow.append(ex,im,exportAuto13,exportPoint15,exportMakeup16);historyRow.append(snap,refresh,exportOld,restoreOld);
    window.kinFileResult=async(kind,text)=>{
      const expected=picker;if(!expected)return;picker=null;
      try{if(kind==='cancelled'){status.textContent='已取消，未變更存檔。';return;}if(kind==='error')throw Error(text);if(kind==='exported'&&expected==='export'){status.textContent='JSON 已儲存至指定位置。';return;}if(kind==='imported'&&expected==='import'){if(!await restoreSelected10(text,'匯入前'))status.textContent='已取消匯入。';return;}throw Error('未預期的檔案回應');}
      catch(e){status.textContent='檔案操作失敗：'+e.message;rememberError10('file callback',e);}finally{lock(false);}
    };
    const fps=document.createElement('select');for(const [v,n] of [['original','原版 FPS'],['30','30 FPS'],['60','60 FPS']]){const o=document.createElement('option');o.value=v;o.textContent=n;fps.appendChild(o);}
    const applyFps=()=>{try{const stage=egret.MainContext.instance.stage;if(!stage)return;if(stage.kinOriginalFps10===undefined)stage.kinOriginalFps10=stage.frameRate;const v=localStorage.getItem('kin.alpha10.fps')||'original';stage.frameRate=v==='30'||v==='60'?Number(v):stage.kinOriginalFps10;fps.value=v;diag10.fps=stage.frameRate;}catch(e){rememberError10('fps',e);}};
    fps.onchange=()=>{try{localStorage.setItem('kin.alpha10.fps',fps.value);applyFps();}catch(e){status.textContent=e.message;}};fpsRow.append(fps);applyFps();
    const diagnostic=btn('離線服務診斷',()=>{area.style.display='block';const s=read(),q=shopState(s),d=state(s);area.value=JSON.stringify({...diag10,render:egret.Capabilities.renderMode,blocked:blockedCount,economy:{credit:credit(q),bonus:q.a10.bonus,nextBonusDays:10-q.a10.progress,monthCardUntil:q.vipUntil,expiringDiamonds:Object.entries(d.diamond).filter(([k])=>+k>0),transactions:q.a10.transactions.slice(-20)}},null,2);});
    section.append(title,fileRow,note,select,historyRow,fpsRow,diagnostic,status,area);panel.appendChild(section);scheduleHistory10();list();
  };
  // Optional transaction display remains within the original mall header, not the assistant.
  const header10=YHMallMainUI.prototype.refreshDiamond;
  YHMallMainUI.prototype.refreshDiamond=function(){const r=header10.apply(this,arguments);try{const s=read(),q=shopState(s),f=this.kinCredits9;if(f){f.text='經營券：'+credit(q);if(!f.kinLedgerHook10){f.kinLedgerHook10=true;f.touchable=true;f.addClickListener(()=>{try{const s=read(),q=shopState(s),b=q.a10;const recent=b.transactions.slice(-5).reverse().map(x=>new Date(x.at).toLocaleDateString('zh-TW')+'｜'+x.type+' #'+x.id+'｜'+x.creditSpent+' 券');UIInfo.openInfo('持有 '+credit(q)+' 券\n新版額外獎勵累計 '+b.bonus+' 券\n距下次結算里程碑 '+(10-b.progress)+' 天\n最近兌換：\n'+(recent.join('\n')||'尚無新版紀錄'),'經營券明細');}catch(e){rememberError10('mall ledger',e);}},this);}}}catch(e){rememberError10('mall header',e);}return r;};

/* Alpha 11 advisory algorithms. All recommendations are read-only until the user applies a draft. */
const Kin11Core=(()=>{
  'use strict';
  const roles=['cashier','restock','carry','build','server'];
  const count=v=>Number.isFinite(+v)?Math.max(0,Math.floor(+v)):0;
  const finite=v=>typeof v==='number'&&Number.isFinite(v);
  const lastDay=s=>Object.keys(s.financials||{}).filter(k=>/^\d+$/.test(k)&&+k<=+s.data.dayCount&&s.financials[k]&&typeof s.financials[k]==='object').map(Number).sort((a,b)=>b-a)[0];
  // Capture only an actual settlement, not a new day or intermediate user op. Old saves have only last-day sales.
  function record(s){const day=lastDay(s);if(day===undefined||!s.sales)return false;const a=s.kinAssist||(s.kinAssist={});const h=a.analytics11||(a.analytics11={v:1,days:[]});if(h.v!==1||!Array.isArray(h.days))throw Error('Invalid analytics ledger');if(h.days.some(r=>r.day===day))return false;
    const sold={},stock={},ordered={};for(const [id,x] of Object.entries(s.sales||{}))sold[id]=count(x?.num);for(const [id,x] of Object.entries(s.data.goods||{}))if(+x.num>=0)stock[id]=count(x.num);for(const [id,x] of Object.entries(s.data.pastGoods||{}))if(+x.num>=0)ordered[id]=count(x.num);
    h.days.push({day,sold,stock,ordered});h.days=h.days.sort((a,b)=>a.day-b.day).slice(-30);return true;}
  function history(s){const out=(s.kinAssist?.analytics11?.days||[]).filter(r=>Number.isInteger(r.day)&&r.day<=+s.data.dayCount&&r.sold&&r.stock).sort((a,b)=>b.day-a.day);const d=lastDay(s);if(d!==undefined&&!out.some(r=>r.day===d)){const t=JSON.parse(JSON.stringify(s));record(t);return (t.kinAssist.analytics11.days||[]).sort((a,b)=>b.day-a.day);}return out;}
  // Demand from observed sales, not fabricated demand. A zero-stock finish is only a possible shortage.
  function plan(items,limits,hist){const seen=new Set();if(items.some(i=>seen.has(i.id)||!seen.add(i.id)))throw Error('Duplicate product in native list');
    let units=0,cost=0;const cap=Math.min(100000,count(limits.truck),Math.max(0,count(limits.storage)-count(limits.existing))),budget=count(limits.cash),supplierUsed=Object.create(null);
    const rows=items.filter(i=>i.active&&finite(i.cost)&&i.cost>=0&&Number.isFinite(i.stock)&&i.stock>=0).map(i=>{let w=0,sum=0,short=0,n=0;for(const h of hist.slice(0,7)){if(!Object.hasOwn(h.sold,i.id)&&!Object.hasOwn(h.stock,i.id))continue;const sales=count(h.sold[i.id]);if(!sales&&!count(h.ordered?.[i.id])&&!count(h.stock[i.id]))continue;const weight=Math.max(1,7-n);sum+=sales*weight;w+=weight;n++;if(h.stock[i.id]===0&&sales>0)short++;}const average=w?sum/w:0;const delta=finite(i.pop)&&finite(i.basePop)?Math.max(-.15,Math.min(.35,(i.pop-i.basePop)/Math.max(20,Math.abs(i.basePop))*.30)):0;const multiplier=Math.max(.8,1.08+Math.min(.22,n?short/n*.22:0)+delta);const target=Math.ceil(w?average*multiplier:Math.max(3,Math.min(10,count(i.past)||count(i.shelf)||3)));return {...i,average,target,need:Math.min(100000,Math.max(0,target-count(i.stock))),add:0,samples:n,short,delta};});
    // First maximize the number of affordable units under each shared supplier limit.
    // All eligible goods may be ordered in multiple units, so cheapest-first gives
    // the maximum feasible load. The following swaps keep that load unchanged.
    const room=r=>Number.isFinite(limits.supplier?.[r.supplier])?Math.max(0,Math.floor(limits.supplier[r.supplier])-(supplierUsed[r.supplier]||0)):cap;
    for(const r of [...rows].sort((a,b)=>a.cost-b.cost||a.id-b.id)){
      const affordable=r.cost===0?cap:Math.max(0,Math.floor((budget-cost)/r.cost));
      let n=Math.min(cap-units,room(r),affordable);
      while(n>0&&cost+n*r.cost>budget)n--;
      if(!n)continue;r.add+=n;units+=n;cost+=n*r.cost;supplierUsed[r.supplier]=(supplierUsed[r.supplier]||0)+n;
      if(units>=cap)break;
    }
    // Distribute the load toward observed demand, preserving the maximum unit
    // count and only trading when the cash and supplier checks still pass.
    const weights=rows.reduce((n,r)=>n+Math.max(1,r.target),0);
    const inventory=rows.reduce((n,r)=>n+count(r.stock),0)+units;
    const desired=new Map(rows.map(r=>[r,Math.max(r.need,Math.max(0,Math.ceil(inventory*Math.max(1,r.target)/Math.max(1,weights))-count(r.stock)))]));
    const receivers=[...rows].sort((a,b)=>(desired.get(b)-b.add)-(desired.get(a)-a.add)||a.id-b.id);
    for(const r of receivers){
      let need=Math.max(0,desired.get(r)-r.add);
      if(!need)continue;
      const donors=[...rows].filter(d=>d!==r&&d.add>desired.get(d)).sort((a,b)=>b.cost-a.cost||a.id-b.id);
      for(const d of donors){
        const delta=r.cost-d.cost,same=d.supplier===r.supplier;
        const affordable=delta<=0?cap:Math.max(0,Math.floor((budget-cost)/delta));
        let n=Math.min(need,d.add-desired.get(d),same?cap:room(r),affordable);
        while(n>0&&cost+n*delta>budget)n--;
        if(!n)continue;d.add-=n;r.add+=n;cost+=n*delta;need-=n;
        if(!same){supplierUsed[d.supplier]-=n;supplierUsed[r.supplier]=(supplierUsed[r.supplier]||0)+n;}
        if(!need)break;
      }
    }
    return {rows:rows.sort((a,b)=>a.id-b.id),units,cost,cap,budget,unfilled:rows.reduce((a,r)=>a+Math.max(0,r.need-r.add),0)};
  }
  // Normalize each role against the team, choose up to four allowed jobs, retain current security.
  function staff(input){const a=input.map(c=>({...c,allowed:roles.filter(r=>c.allowed.includes(r)),proposed:[]}));const eligible=a.filter(c=>!c.fixed&&!c.security);const top=Object.fromEntries(roles.map(r=>[r,Math.max(1e-9,...eligible.map(c=>Number(c.score[r])||0))]));
    const value=(c,r)=>(Number(c.score[r])||0)/top[r]*(1+Math.min(.15,Math.max(-.15,(Number(c.likes?.[r])||0)/100)));
    for(const c of eligible)c.proposed=c.allowed.slice().sort((r,t)=>value(c,t)-value(c,r)||roles.indexOf(r)-roles.indexOf(t)).slice(0,4);
    // Ensure role coverage where possible without exceeding role count or assigning forbidden jobs.
    const cover=()=>Object.fromEntries(roles.map(r=>[r,eligible.filter(c=>c.proposed.includes(r)).length]));
    for(const role of roles){const cc=cover();if(cc[role])continue;let best=null;for(const c of eligible){if(!c.allowed.includes(role))continue;if(c.proposed.length<4){best={c,drop:null,loss:-1};break;}for(const drop of c.proposed){if(cc[drop]<=1)continue;const loss=value(c,drop)-value(c,role);if(!best||loss<best.loss)best={c,drop,loss};}}if(best){best.c.proposed=best.c.proposed.filter(r=>r!==best.drop);best.c.proposed.push(role);}}
    for(const c of a){if(c.fixed||c.security)c.proposed=(c.current||[]).slice();c.proposed.sort((r,t)=>roles.indexOf(r)-roles.indexOf(t));}return {rows:a,coverage:cover()};
  }
  function stats(s){const days=Object.entries(s.financials||{}).filter(([d,x])=>/^\d+$/.test(d)&&+d<=+s.data.dayCount&&x&&finite(x.netProfit)).sort((a,b)=>+b[0]-+a[0]).slice(0,7).reverse().map(([d,x])=>({day:+d,profit:x.netProfit,revenue:finite(x.goodsIncome)?x.goodsIncome:null,goodsCost:finite(x.goodsCost)?x.goodsCost:null}));const h=history(s).slice(0,7);let possible=0,observed=0;for(const r of h)for(const [id,num] of Object.entries(r.sold)){if(num>0){observed++;if(r.stock[id]===0)possible++;}}return {days,mean:days.length?days.reduce((n,x)=>n+x.profit,0)/days.length:null,possible,observed,salesDays:h.length};}
  return {roles,lastDay,record,history,plan,staff,stats};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Kin11Core;

  // Alpha11: native draft buttons and read-only analytics. No balance or inventory writes by the assistant.
  const roleNames11={cashier:'收銀',restock:'補貨',carry:'搬運',build:'建造',server:'服務'};
  // Capture observed completed sales at login/settlement. Never mutate an import's verified write.
  function capture11(){try{const s=read();if(s?.data&&Kin11Core.record(s))write(s);}catch(e){rememberError10('analytics sample',e);}}
  const login11=GameData.prototype.onLogin;
  GameData.prototype.onLogin=function(){const r=login11.apply(this,arguments);capture11();return r;};
  const deal11=NetLocalHandler.prototype.deal;
  NetLocalHandler.prototype.deal=async function(cmd){const r=await deal11.apply(this,arguments);if(cmd.node===NetDayEnd.cmd&&cmd.result?.ret===0)capture11();return r;};
  // Native UI text action; it is disposed with the original window. Locate an actual non-overlapping gap.
  function attachAction11(ui,text,fn){try{const parent=ui.mView,ref=ui.mHelpBtn||ui.mConfirmBtn;if(!parent||!ref)return;const f=new fgui.GTextField();f.fontSize=18;f.color=0x634123;f.autoSize=fgui.AutoSizeType.Both;f.text=text;f.touchable=true;const w=f.width||100,h=f.height||23;
      const children=[];for(let j=0;j<parent.numChildren;j++){const c=parent.getChildAt(j);if(c.visible&&c.touchable&&c.width<parent.width*.92&&c.height<parent.height*.7)children.push(c);}
      const spots=[[ref.x-w-12,ref.y],[ref.x+ref.width+12,ref.y],[ref.x,ref.y-h-8],[ref.x,ref.y+ref.height+8],[8,8],[parent.width-w-8,8]];
      const inside=([x,y])=>x>=4&&y>=4&&x+w<=parent.width-4&&y+h<=parent.height-4&&!children.some(c=>x<c.x+c.width+3&&x+w>c.x-3&&y<c.y+c.height+3&&y+h>c.y-3);
      const spot=spots.find(inside)||[Math.max(8,Math.min(parent.width-w-8,ref.x)),Math.max(8,ref.y-h-6)];f.x=spot[0];f.y=spot[1];parent.addChild(f);f.addClickListener(()=>{try{fn();}catch(e){rememberError10(text,e);notify7(e.message||String(e));}},ui);return f;
    }catch(e){rememberError10('native helper '+text,e);}}
  function liveStock11(ui){const active=Object.values(ui.mOnSoldGoods||{}).flat().filter(Boolean),off=(ui.mOffSoldGoods||[]).filter(Boolean),all=[...active,...off];const s=read();must(s?.data&&idle10()&&!transferBusy10,'目前不能計算');
    const items=all.map(g=>({id:g.id,name:g.name,stock:g.haveNum,past:g.pastNum,cost:g.cost,pop:g.pop,basePop:g.goodsConfig.pop,supplier:g.goodsConfig.supplier,active:active.includes(g)}));
    const lim={truck:ui.mProxyMgr.truckProxy.getTruckCapacity(),storage:ui.mProxyMgr.maxStock,existing:all.reduce((n,g)=>n+Math.max(0,g.haveNum),0),cash:ui.mBillNum,supplier:{}};
    for(const id of new Set(items.map(g=>g.supplier))){const c=ui.mProxyMgr.configMgr.getNpcConfig(id);if(c?.type===YHNpcType.GOODS_SUPPLIER&&!Tools.isNull(c.festival)&&!Tools.isNull(c.args)&&Number.isFinite(+c.args)){const sold=Number(ui.mProxyMgr.suppliers[id]?.getAllSales()||0),held=items.filter(g=>g.supplier===id).reduce((n,g)=>n+g.stock,0);lim.supplier[id]=Math.max(0,Math.floor(+c.args-sold-held));}}
    const p=Kin11Core.plan(items,lim,Kin11Core.history(s));return {p,all,signature:JSON.stringify(all.map(g=>[g.id,g.haveNum,g.addNum,g.cost])),limits:JSON.stringify(lim)};}
  function applyStock11(ui,old){const n=liveStock11(ui);must(!ui.isDisposed&&n.signature===old.signature&&n.limits===old.limits,'進貨資料已變更，請重新計算');const snapshot=n.all.map(g=>[g,g.addNum]);try{const m=new Map(old.p.rows.map(r=>[r.id,r.add]));for(const g of n.all)g.addNum=m.get(g.id)||0;ui._refreshView(true);must(ui.mAddNum<=ui.mProxyMgr.truckProxy.getTruckCapacity()&&ui.mHaveNum<=ui.mProxyMgr.maxStock&&ui.mSubplusNum>=0,'原版容量或資金檢查未通過');must(ui.checkSupplierLimitCount(),'原版季節／供應商限購檢查未通過，請手動調整');ui.refresh();}catch(e){for(const [g,n] of snapshot)g.addNum=n;ui.refresh();throw e;}}
  function stockDialog11(ui){const x=liveStock11(ui),p=x.p;const lines=p.rows.filter(r=>r.add>0).map(r=>`${r.name}：${r.add}（庫存 ${r.stock}／近況 ${r.average.toFixed(1)}）`);const preview=lines.slice(0,35).join('\n');UIInfo.openConfirm(`建議進貨 ${p.units} 件／安全容量 ${p.cap} 件\n預計成本 ${p.cost} 鈔票；需求未滿 ${p.unfilled} 件\n${preview||'目前無須進貨'}${lines.length>35?'\n其餘請看原生清單':''}\n優先填滿貨車與倉儲可用容量，再依近期需求分配；受現金與供應商限制，可能占用大部分現金。\n套用會取代目前進貨草稿（不含退貨），仍須自行確認開始營業。`,'智慧進貨',YmFun.c(ui).fun(()=>{try{applyStock11(ui,x);notify7('已填入原生進貨清單，請檢查後確認');}catch(e){notify7(e.message||String(e));}}));}
  const stockInit11=YHReplenishWindowUI.prototype._init;
  YHReplenishWindowUI.prototype._init=function(){const r=stockInit11.apply(this,arguments);attachAction11(this,'智慧進貨',()=>stockDialog11(this));return r;};
  function staffPlan11(proxy,clerks){const input=[];for(const c of clerks||[]){if(!c)continue;const p=proxy.getClerk(c.id);if(!p)continue;let special=proxy.getClerkState(c.id);const info=p.cloneInfo(),score={},likes={},allowed=[];for(const r of Kin11Core.roles){const k=ClerkWorkType[r];if(!p.haveSkillEffect(YHClerkSkillEffectType['not_'+r]))allowed.push(r);score[r]=Number(p.noStateVel.getVelByWorktype(k))||0;let sum=0;for(const id of p.skills||[]){const skill=proxy.clerkConfigMgr.getSkillConfig(id);for(const effect of skill?.effect||[])if(effect.type===YHClerkSkillEffectType.add_mood_work_cashier+k)sum+=Number(effect.value)||0;}likes[r]=sum;}
      input.push({id:p.id,name:p.name,score,likes,allowed,security:!!p.workTypes.battle,fixed:special>=0||info.isObsolete===true,current:Kin11Core.roles.filter(r=>p.workTypes[r]),tired:info.tiredValue||0,strength:p.strength,stamina:p.stamina});}
    return Kin11Core.staff(input);}
  function staffDialog11(ui){const proxy=ui.mStoreView.proxyMgr,p=staffPlan11(proxy,ui.mClerkDatas),row=p.rows.find(x=>x.id===ui.mData.id);must(row,'找不到此員工');if(row.fixed||row.security){const candidates=p.rows.filter(x=>!x.fixed).sort((a,b)=>b.strength+b.stamina-a.strength-a.stamina).slice(0,8);return UIInfo.openInfo('特殊工作或安保保持原配置。\n安保基礎能力比較（力量＋體能，未含戰鬥技能及安保上限）：\n'+candidates.map(x=>x.name+' #'+x.id+'：'+(x.strength+x.stamina)+(x.security?'（目前安保）':'')).join('\n'),'員工配置建議');}const all=p.rows.map(x=>x.name+' #'+x.id+'：'+(x.security?'安保（保留）':x.proposed.map(r=>roleNames11[r]).join('、')||'無可用職務')).join('\n');UIInfo.openConfirm('全店建議（每位最多四個一般崗位）\n'+all+'\n\n本次只填入 '+row.name+' 的勾選：'+row.proposed.map(r=>roleNames11[r]).join('、')+'。安保不變，請自行按原版確認。','員工配置建議',YmFun.c(ui).fun(()=>{try{must(!ui.isDisposed&&ui.mData.id===row.id&&proxy.getClerkState(row.id)<0&&!ui.mData.workTypes.battle&&!ui.getCurWorkType().battle,'員工狀態或安保勾選已變更');const fresh=staffPlan11(proxy,ui.mClerkDatas).rows.find(x=>x.id===row.id);must(fresh&&!fresh.fixed&&!fresh.security&&JSON.stringify(fresh.proposed)===JSON.stringify(row.proposed),'配置已變更，請重新計算');for(const r of Kin11Core.roles){const item=ui.mAdjustItems[ui.mWorkeList[ClerkWorkType[r]]];must(item&&typeof item.setChooseBtn==='function','原版職務按鈕尚未就緒');}for(const r of Kin11Core.roles)ui.mAdjustItems[ui.mWorkeList[ClerkWorkType[r]]].setChooseBtn(row.proposed.includes(r));notify7('已填入職務建議，請按原版確認');}catch(e){notify7(e.message);}}));}
  const staffInit11=YHAdjustUI.prototype.onCompleted;YHAdjustUI.prototype.onCompleted=function(){const r=staffInit11.apply(this,arguments);attachAction11(this,'智慧配置',()=>staffDialog11(this));return r;};
  function reminders11(s){const q=shopState(s),a=state(s),t=shopNow(),out=[];if(q.vipUntil>t){out.push('月卡剩 '+Math.ceil((q.vipUntil-t)/86400)+' 天'+(q.vipClaimDay<shopDay()?'，今日尚未領取':''));}else out.push('月卡未啟用');const soon=Object.entries(a.diamond).filter(([k])=>+k>t&&+k<=t+3*86400).reduce((n,[k,v])=>n+Number(v),0);if(soon)out.push(soon+' 顆鑽石將於 3 天內到期');if(a.headHunter&&a.headHunter.freeAt<=now())out.push('獵頭免費次數可用（仍須已解鎖）');const w=a.world8;if(w)out.push('商會今日剩 '+w.times+' 次挑戰');try{const v=welfareView(),events=v?.proxyMgr?.getTodayNewsEvent?.()||[];for(const id of events.slice(0,5))out.push('原版新聞：'+(v.resHelper.getNewspaperEventShortTip(id)||('#'+id)));}catch(_){}const h=Kin11Core.history(s)[0];if(h){const ids=Object.keys(h.sold).filter(id=>h.sold[id]>0&&h.stock[id]===0);if(ids.length)out.push('上次結算疑似缺貨：'+ids.length+' 種商品');}const tired=(s.data.clerks||[]).filter(c=>c.tiredValue>0||c.hp===0);if(tired.length)out.push('疲勞或體力為 0：'+tired.map(c=>c.name+' #'+c.id).join('、'));return out;}
  const transfer11=installTransfer7;
  installTransfer7=function(panel){const section=document.createElement('div');section.style.cssText='margin-top:10px;border-top:1px solid #b79b72;padding-top:8px';const title=document.createElement('b');title.textContent='智慧經營（Alpha 11）';const b=document.createElement('button');b.textContent='經營分析與提醒';const box=document.createElement('pre');box.style.cssText='white-space:pre-wrap;font:12px sans-serif;line-height:1.5;max-height:260px;overflow:auto';b.onclick=()=>{try{const s=read(),d=Kin11Core.stats(s);box.textContent='最近 '+d.days.length+' 次結算\n'+d.days.map(x=>'第 '+x.day+' 天：營收 '+(x.revenue??'—')+'，淨利 '+x.profit).join('\n')+'\n平均淨利：'+(d.mean===null?'資料不足':Math.round(d.mean))+'\n疑似缺貨：'+d.possible+'/'+d.observed+' 個已售出商品日（非真正缺貨率）\n逐日銷量樣本：'+d.salesDays+' 天\n\n提醒\n'+reminders11(s).join('\n')+'\n\n進貨與員工建議請在原生進貨／崗位視窗使用。';}catch(e){box.textContent=e.message||String(e);}};section.append(title,b,box);panel.append(section);transfer11(panel);};

/* Beta 1 preservation contract. Legacy save envelopes remain readable. */
const KinBeta1=(()=>{
  'use strict';
  const FORMAT='kin-offline-save-1',SCHEMA=1,MAX=16*1024*1024;
  const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const ensure=(x,m)=>{if(!x)throw Error(m);};
  const bytes=s=>new TextEncoder().encode(s).length;
  // Accidental corruption detection, not authentication. Same canonical JSON after parsing/reformatting.
  function checksum(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,'0');}
  function parse(text,legacyParse){
    ensure(typeof text==='string'&&bytes(text)<=MAX,'JSON 解壓後超過 16 MiB');
    const p=JSON.parse(text.replace(/^\uFEFF/,''),(k,v)=>{if(['__proto__','prototype','constructor'].includes(k))throw Error('存檔含不允許的欄位');return v;});
    ensure(obj(p),'存檔根節點不相容');
    if(own(p,'meta')){
      const m=p.meta;ensure(p.format===FORMAT&&obj(p.save)&&obj(m)&&m.schema===SCHEMA&&m.game==='kin-shopping-mall','不支援此存檔版本');
      ensure(m.algorithm==='fnv1a32-utf16'&&typeof m.checksum==='string'&&checksum(JSON.stringify(p.save))===m.checksum,'存檔完整性檢查失敗');
    }
    const s=legacyParse(text),d=s.data;
    ensure(Number.isSafeInteger(+d.dayCount)&&+d.dayCount>=-1&&Number.isSafeInteger(+d.storeLevel)&&+d.storeLevel>=0,'天數或商店等級無效');
    ensure(Number.isFinite(s.tTime)&&s.tTime>=-2,'遊戲時間無效');
    ensure(obj(d.floors)&&Object.keys(d.floors).length>0&&obj(d.wallet)&&obj(d.wallet.mCurrencyMap),'商店樓層或錢包缺失');
    ensure((obj(d.goods)||Array.isArray(d.goods))&&Array.isArray(d.clerks)&&d.clerks.every(obj),'商品或員工資料無效');
    ensure(s.userOps.every(obj),'待處理操作資料無效');
    if(own(s,'financials'))ensure(obj(s.financials),'結算資料無效');
    if(own(s,'kinAssist'))ensure(obj(s.kinAssist),'離線服務資料無效');
    // Preserve unknown fields verbatim. Packed native arrays and string levels are intentional legacy formats.
    return s;
  }
  function encode(s,legacyParse,at=Date.now()){
    const raw=JSON.stringify(s),meta={schema:SCHEMA,game:'kin-shopping-mall',writer:'1.8',at,algorithm:'fnv1a32-utf16',checksum:checksum(raw)};
    const text=JSON.stringify({format:FORMAT,meta,save:s});parse(text,legacyParse);return text;
  }
  function phase(s){const d=Number(s.data.dayCount),settled=own(s.financials||{},String(d));return {day:d,settled,active:s.tTime>=0};}
  function checkStart(s){const p=phase(s);ensure(!p.active&&(p.day===-1||p.settled),'本日尚未完成結算，請先重新載入遊戲');return p;}
  function checkEnd(s){const p=phase(s);ensure(p.day>=0&&p.active&&!p.settled,'此營業日未開始或已結算；未再次發放收益');return p;}
  function checkResult(result,day){ensure(result&&result.retCode===0&&obj(result.userInfo)&&Number(result.userInfo.dayCount)===day&&obj(result.financialInfo)&&obj(result.sales),'原版結算運算未完成；保留原始進度');return result;}
  // Never advance the time anchor backwards. No offline background sim or altered rates.
  function pointRecovery(s,now,interval,cap){ensure(Number.isFinite(interval)&&interval>0&&Number.isFinite(cap)&&cap>=0,'體力設定無效');const elapsed=Math.max(0,Math.floor((now-s.lastPointRestore)/interval));s.point+=Math.min(elapsed,Math.max(0,cap-s.point));s.lastPointRestore+=elapsed*interval;return elapsed;}
  function brief(s){return {day:s.data.dayCount,level:s.data.storeLevel,cash:s.data.wallet.mCurrencyMap[101]??null,staff:s.data.clerks.length,queued:s.userOps.length,point:s.point,time:s.tTime};}
  return {FORMAT,SCHEMA,MAX,checksum,parse,encode,phase,checkStart,checkEnd,checkResult,pointRecovery,brief};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=KinBeta1;

  // Beta 1: fixed save contract, fail-closed commit, startup rescue, and truthful diagnostics.
/* 1.0 preservation codec: bounded, deterministic, lossless UTF-8 LZSS.
 * Not encryption or authenticity. The SHA256 archive manifest is separate. */
const KinRelease1=(()=>{
  'use strict';
  const FORMAT='kin-offline-packed-1',CODEC='lzss16-utf8-base64-v1',MAX_RAW=16*1024*1024,MAX_WIRE=4*1024*1024,THRESHOLD=512*1024;
  const utf8=s=>new TextEncoder().encode(s),bytes=s=>utf8(s).length;
  const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,'0');};
  const ensure=(p,m)=>{if(!p)throw Error(m);};
  function compress(a){
    ensure(a.length<=MAX_RAW,'存檔解壓後超過 16 MiB');
    const out=new Uint8Array(a.length+Math.ceil(a.length/8)+1),last=new Int32Array(65536);last.fill(-1);
    const key=i=>((a[i]*251+a[i+1])*251+a[i+2])&65535;
    let i=0,o=0;
    while(i<a.length){const flag=o++;let bits=0;
      for(let b=0;b<8&&i<a.length;b++){
        let n=0,d=0;
        if(i+3<=a.length){const k=key(i),prev=last[k];last[k]=i;d=i-prev;if(prev>=0&&d>=1&&d<=65535){const max=Math.min(258,a.length-i);while(n<max&&a[prev+n]===a[i+n])n++;}}
        if(n>=3){bits|=1<<b;out[o++]=d&255;out[o++]=d>>>8;out[o++]=n-3;for(let j=1;j<n&&i+j+3<=a.length;j++)last[key(i+j)]=i+j;i+=n;}
        else out[o++]=a[i++];
      }
      out[flag]=bits;
    }
    return out.subarray(0,o);
  }
  function decompress(src,n){
    ensure(Number.isSafeInteger(n)&&n>=0&&n<=MAX_RAW,'不支援的解壓大小');const out=new Uint8Array(n);let i=0,o=0;
    while(o<n){ensure(i<src.length,'壓縮存檔截斷');const flag=src[i++];let b=0;
      for(;b<8&&o<n;b++){
        if(flag&(1<<b)){ensure(i+3<=src.length,'壓縮存檔截斷');const d=src[i]|(src[i+1]<<8),len=src[i+2]+3;i+=3;ensure(d>0&&d<=o&&o+len<=n,'壓縮存檔參照無效');for(let k=0;k<len;k++){out[o]=out[o-d];o++;}}
        else{ensure(i<src.length,'壓縮存檔截斷');out[o++]=src[i++];}
      }
      ensure((flag>>>b)===0,'壓縮存檔尾端標記無效');
    }
    ensure(i===src.length,'壓縮存檔有額外資料');return out;
  }
  function base64(a){let chunks=[];for(let i=0;i<a.length;i+=16384)chunks.push(String.fromCharCode(...a.subarray(i,i+16384)));return btoa(chunks.join(''));}
  function unbase64(s){ensure(typeof s==='string'&&s.length<=MAX_WIRE&&s.length%4===0&&/^[A-Za-z0-9+/]*={0,2}$/.test(s),'壓縮存檔編碼無效');let v=atob(s);ensure(btoa(v)===s,'壓縮存檔編碼不完整');const a=new Uint8Array(v.length);for(let i=0;i<v.length;i++)a[i]=v.charCodeAt(i);return a;}
  function pack(text){ensure(typeof text==='string','存檔格式錯誤');const raw=utf8(text);ensure(raw.length<=MAX_RAW,'存檔解壓後超過 16 MiB');ensure(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(raw)===text,'存檔文字無法無損轉碼');const payload=base64(compress(raw));return JSON.stringify({format:FORMAT,codec:CODEC,bytes:raw.length,checksum:hash(text),payload});}
  function unpack(text){
    ensure(typeof text==='string','存檔格式錯誤');if(!text.includes('"'+FORMAT+'"'))return text;
    let p;try{p=JSON.parse(text.replace(/^\uFEFF/,''));}catch(e){throw Error('壓縮存檔 JSON 損壞');}
    if(p?.format!==FORMAT)return text;
    ensure(text.length<=MAX_WIRE&&bytes(text)<=MAX_WIRE,'壓縮 JSON 檔案超過 4 MiB');ensure(p.codec===CODEC&&typeof p.checksum==='string'&&/^[0-9a-f]{8}$/.test(p.checksum)&&Object.keys(p).length===5,'壓縮存檔版本不支援');
    const value=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(decompress(unbase64(p.payload),p.bytes));ensure(hash(value)===p.checksum,'壓縮存檔完整性檢查失敗');return value;
  }
  function portable(text){const n=bytes(text);ensure(n<=MAX_RAW,'存檔解壓後超過 16 MiB');if(n<=MAX_WIRE)return text;const p=pack(text);ensure(bytes(p)<=MAX_WIRE,'壓縮後仍超過 4 MiB，未截斷存檔；請保留現有進度及聯絡維護者');return p;}
  function storageText(text){ensure(typeof text==='string','存檔格式錯誤');const n=bytes(text);ensure(n<=MAX_RAW-4096,'存檔已達 16 MiB 安全上限，未覆蓋');if(n<THRESHOLD)return text;const p=pack(text);if(n>MAX_WIRE-65536)ensure(p.length<=MAX_WIRE-65536,'壓縮後仍無足夠匯出空間，未覆蓋現有存檔');return p.length<text.length&&p.length<=MAX_WIRE?p:text;}
  // Egret expects synchronous plain JSON. Wrap only active save and rollback backup keys.
  // The physical storage write is single-key atomic. Never remove old data to create space.
  function wrapStorage(api,keys){const get=api.getItem,set=api.setItem,cache=new Map(),target=new Set(keys);api.getItem=function(key){const stored=get.call(this,key);if(!target.has(key)||typeof stored!=='string')return stored;const c=cache.get(key);if(c?.stored===stored)return c.logical;let logical=stored;try{logical=unpack(stored);}catch(_){/* Preserve corrupt raw data for the existing startup rescue. */}cache.set(key,{stored,logical});return logical;};api.setItem=function(key,text){if(!target.has(key))return set.apply(this,arguments);const c=cache.get(key);if(c&&c.logical===text&&get.call(this,key)===c.stored)return true;const stored=storageText(text);const r=set.call(this,key,stored);ensure(r!==false&&get.call(this,key)===stored,'本機存檔寫入失敗或空間不足');cache.set(key,{stored,logical:text});return r;};return api;}
  return {FORMAT,CODEC,MAX_RAW,MAX_WIRE,THRESHOLD,bytes,hash,compress,decompress,pack,unpack,portable,storageText,wrapStorage};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=KinRelease1;

  const legacyParseB1=Kin10Core.parse;
  Kin10Core.parse=text=>KinBeta1.parse(KinRelease1.unpack(text),legacyParseB1);
  Kin10Core.encode=s=>KinRelease1.portable(KinBeta1.encode(s,legacyParseB1));
  KinRelease1.wrapStorage(egret.localStorage,['local',BACKUP]);

  const INITIALIZED_B1='kin.offline.beta1.initialized';
  let dayBusyB1=false;
  diag10.version='Beta 1';diag10.saveSchema=KinBeta1.SCHEMA;
  diag10.settlement={started:0,committed:0,rejected:0};
  // Verify active save writes, including those made directly by the stock engine. Never write on failure.
  const writeStorageB1=egret.localStorage.setItem;
  egret.localStorage.setItem=function(key,value){const r=writeStorageB1.apply(this,arguments);if(key==='local'||key===BACKUP){if(r===false||egret.localStorage.getItem(key)!==value)throw Error('本機存檔寫入失敗或空間不足');}return r;};
  const rawCalPointB1=NetLocalHandler.prototype.calTimePoint;
  NetLocalHandler.prototype.calTimePoint=function(s){if(now()<s.lastPointRestore)return 0;return rawCalPointB1.call(this,s);};
  function archiveGetB1(handler,cmd){
    try{const raw=egret.localStorage.getItem('local');if(raw==null)return finish(handler,cmd,{ret:NetGetArchives.NO_ARCHIVE});const s=Kin10Core.parse(raw),q=shopState(s);KinBeta1.pointRecovery(s,shopNow(),gc().pointRestoreOffset,capFor(q));verifiedWrite10('local',JSON.stringify(s));return finish(handler,cmd,{...s,ret:0});}catch(e){rememberError10('archive read',e);if(completed7.has(cmd))throw e;return denied7(handler,cmd,'存檔載入失敗，請使用 JSON 或歷史備份');}
  }
  // Called through the existing A11 dispatcher, before the original local day lifecycle.
  async function dayLifecycleB1(handler,cmd){
    if(dayBusyB1||runningMatch8){diag10.settlement.rejected++;return denied7(handler,cmd,'正在處理其他操作，未變更營業日');}
    dayBusyB1=true;let r,committed=false,externalSave=null,oldStats=null,statsChanged=false;
    try{
      const raw=egret.localStorage.getItem('local'),s=Kin10Core.parse(raw),p=cmd.data||{},q=shopState(s);
      KinBeta1.pointRecovery(s,shopNow(),gc().pointRestoreOffset,capFor(q));
      const sim13=auto13Commands.has(cmd);let simStarted=false;
      if(sim13&&!KinBeta1.phase(s).active){KinBeta1.checkStart(s);must(s.point>=12,'經營點不足');must(s.userOps.length===0,'結算後仍有待處理操作，請先手動確認');s.data.dayCount++;s.tTime=0;s.point-=12;simStarted=true;}
      if(cmd.node===NetDayStart.cmd){
        KinBeta1.checkStart(s);must(s.point>=12,'經營點不足，未開啟新營業日');
        s.userOps=p.restockOp?[p.restockOp]:[];s.data.dayCount++;s.tTime=0;s.point-=12;if(s.kinAssist?.auto13)delete s.kinAssist.auto13.holdDay;
        r=new NetDayStart.Recv();Object.assign(r,{ret:0,userOps:s.userOps,point:s.point,lastPointRestore:s.lastPointRestore,data:s.data});
      }else{
        const before=KinBeta1.checkEnd(s);if(sim13){const draft=auto13Plan(s);if(draft)s.userOps.push(draft.op);}const worldBeforeB3=clone8(s.kinAssist?.world8||null),logic=new YHLogicContext();logic.setCoreConfigs(ConfigManager.instance.coreConfig);
        // Native engine works on a detached copy. Its own failure result must not erase userOps.
        const settlementOps=clone8(s.userOps);for(const op of settlementOps)if(op.uid==='kin-welfare-mail-'+FIRST_GIFT_MAIL11&&op.gameTime===NetLocalHandler.SEVER_ADD_OP_TIME)op.gameTime=Math.max(0,s.tTime);const measured=sim13?auto17GuardedSettlement(logic,settlementOps,clone8(s.data),s.tTime):settleWithAnalyticsB2(logic,settlementOps,clone8(s.data));const a=KinBeta1.checkResult(measured.r,before.day);
        try{get8(s);}catch(e){if(worldBeforeB3===null)delete s.kinAssist.world8;else s.kinAssist.world8=worldBeforeB3;rememberError10('world B3 init',e);}
        s.data=a.userInfo;s.financials=s.financials||{};s.financials[before.day]=a.financialInfo;
        Tools.copyDictClassFrame(PropInfo,a.sales);s.allSales=s.allSales||{};Tools.copyDictClassFrame(PropInfo,s.allSales);
        s.sales=a.sales;s.allSales=Tools.addSales(s.allSales,a.sales);
        s.guideRecord=Array.isArray(p.guideRecord)?p.guideRecord:s.guideRecord;s.redDots=p.redDots??s.redDots;
        s.userOps=[];s.tTime=-1;if(sim13)s.kinAssist.auto13={v:1,holdDay:before.day};
        // Reward and analytics ledgers are part of the same durable save, not later separate writes.
        shopState(s);Kin11Core.record(s);try{if(s.kinAssist?.world8)b3Settle(s,s.kinAssist.world8,before.day);}catch(e){if(worldBeforeB3===null)delete s.kinAssist.world8;else s.kinAssist.world8=worldBeforeB3;rememberError10('world B3 settlement',e);}
        try{oldStats=s.kinAssist?.analyticsB2===undefined?null:clone8(s.kinAssist.analyticsB2);statsChanged=KinBeta2.record(s,measured.c);if(statsChanged&&Kin10Core.byteLength(JSON.stringify(s.kinAssist.analyticsB2))>524288){if(oldStats===null)delete s.kinAssist.analyticsB2;else s.kinAssist.analyticsB2=oldStats;statsChanged=false;rememberError10('analytics B2','Optional ledger reached 512 KiB; kept prior samples');}if(measured.c.errors)rememberError10('analytics B2','Sample omitted due to instrumentation error');}catch(e){if(oldStats===null)delete s.kinAssist.analyticsB2;else s.kinAssist.analyticsB2=oldStats;statsChanged=false;rememberError10('analytics B2',e);}

        r=new NetDayEnd.Recv();Object.assign(r,{ret:0,data:s.data,financialInfo:a.financialInfo,sales:s.sales,allSales:s.allSales,point:s.point,lastPointRestore:s.lastPointRestore,simpleRet:a.simpleRet});
      }
      let next=JSON.stringify(s);must(egret.localStorage.getItem('local')===raw,'運算期間存檔已變更，未提交');
      try{Kin10Core.parse(next);verifiedWrite10('local',next);}catch(e){if(!statsChanged||egret.localStorage.getItem('local')!==raw)throw e;if(oldStats===null)delete s.kinAssist.analyticsB2;else s.kinAssist.analyticsB2=oldStats;next=JSON.stringify(s);Kin10Core.parse(next);verifiedWrite10('local',next);rememberError10('analytics B2','Optional sample omitted to preserve settlement: '+e.message);}
      committed=true;if(cmd.node===NetDayEnd.cmd)externalSave=s;
      if(cmd.node===NetDayStart.cmd)diag10.settlement.started++;else{if(simStarted)diag10.settlement.started++;diag10.settlement.committed++;try{egret.localStorage.setItem('lastDay','{}');}catch(e){rememberError10('lastDay reset',e);}}
    }catch(e){diag10.settlement.rejected++;rememberError10('day lifecycle',e);return denied7(handler,cmd,'營業日未提交：'+(e.message||String(e))+'。請重新載入或使用備份。');}
    finally{dayBusyB1=false;}
    if(committed){scheduleHistory10();if(externalSave)try{enqueueExternalB2(externalSave,false,'每日結算');}catch(e){rememberError10('external settlement',e);}return finish(handler,cmd,r);}
  }
  // Refuse new world mutations while the asynchronous original PVP simulation owns its world snapshot.
  const dealB1=NetLocalHandler.prototype.deal;
  NetLocalHandler.prototype.deal=async function(cmd){
    if(runningMatch8&&(service8.has(cmd.node)||cmd.node===NetDailyGet.cmd||cmd.node===NetAdEnd.cmd&&adTickets8.has(+cmd.data?.type)))return denied7(this,cmd,'商會比賽正在結算，請稍後重試',!cmd.isWaitShow);
    return dealB1.apply(this,arguments);
  };
  // Always release the original loading mask even if a completion callback throws.
  NetLocalHandler.prototype.sendAsync=async function(cmd){
    let opened=false;completed7.delete(cmd);
    try{if(cmd.isWaitShow){GamePlatform.instance.openWait(true);opened=true;}await this.deal(cmd);if(!completed7.has(cmd))denied7(this,cmd,'本地服務沒有完成回應',!cmd.isWaitShow);}
    catch(e){rememberError10('request '+cmd.node,e);if(!completed7.has(cmd)){try{denied7(this,cmd,'本地服務發生錯誤',!cmd.isWaitShow);}catch(x){rememberError10('failure response',x);}}else notify7('畫面更新未完成，請返回或重新載入');}
    finally{try{cmd.finishNow();}catch(e){rememberError10('finish callback',e);}finally{if(opened)try{GamePlatform.instance.closeWait(true);}catch(e){rememberError10('close wait',e);}}}
  };
  // The native game must not silently start a fresh archive when an existing save is corrupt.
  function candidateB1(raw){try{if(raw===null||raw===undefined)return null;return Kin10Core.parse(raw);}catch(_){return null;}}
  async function listRecoveryB1(){try{return await Promise.race([history10.list(),new Promise((_,reject)=>setTimeout(()=>reject(Error('歷史資料庫未回應')),1800))]);}catch(e){rememberError10('startup history',e);return [];}}
  function rescueB1(raw,localBackup,rows){
    return new Promise(resolve=>{
      const el=document.createElement('div');el.style.cssText='position:fixed;z-index:2147483647;inset:5%;background:#fff7e7;color:#3e2e20;padding:18px;border:2px solid #b79b72;border-radius:12px;overflow:auto;touch-action:pan-y;font:15px sans-serif;line-height:1.5';
      const heading=document.createElement('h2');heading.textContent='存檔救援 · 1.8';const note=document.createElement('p');note.textContent='目前存檔無法正常讀取或已遺失。沒有自動重置進度。請選擇有效的歷史備份或外部 JSON。';const status=document.createElement('p');status.setAttribute('aria-live','polite');status.style.whiteSpace='pre-wrap';
      let active=false,picker=null;const oldCallback=window.kinFileResult,buttons=[];
      function lock(on){active=on;for(const b of buttons)b.disabled=on;}
      function finishRescue(){window.kinFileResult=oldCallback;el.remove();resolve();}
      function add(label,fn){const b=document.createElement('button');b.textContent=label;b.style.cssText='display:block;margin:10px 0;padding:10px;width:100%;white-space:normal';b.onclick=async()=>{if(active)return;lock(true);try{await fn();}catch(e){status.textContent=e.message||String(e);}finally{if(!picker)lock(false);}};buttons.push(b);el.appendChild(b);}
      function restore(s){must(s&&s.data,'備份不完整');YHUserInfo.create(clone8(s.data));const b=KinBeta1.brief(s);if(!confirm(`還原第 ${b.day} 天、Lv.${b.level}？\n鈔票：${b.cash??'—'}；員工：${b.staff}；待處理操作：${b.queued}`)){status.textContent='已取消還原';return;}verifiedWrite10('local',JSON.stringify(s));diag10.recovery='已從備份還原';externalImportedB2();finishRescue();}
      function pick(kind,text){picker=kind;try{if(window.prompt(kind==='import'?'kin.import.json':'kin.export.json',text)!=='started')throw Error('無法開啟 Android 檔案選擇器');}catch(e){picker=null;throw e;}}
      window.kinFileResult=(kind,text)=>{const expect=picker;picker=null;try{if(kind==='cancelled'){status.textContent='已取消';return;}if(kind==='error')throw Error(text);if(expect==='import'&&kind==='imported')return restore(verifySave10(text));if(expect==='export'&&kind==='exported'){status.textContent='原始資料已另存';return;}throw Error('未預期的檔案回應');}catch(e){status.textContent=e.message||String(e);}finally{lock(false);}};
      el.append(heading,note,status);add('選擇外部 JSON 還原',()=>pick('import',''));
      if(localBackup)add('還原 App 內備份 · 第 '+localBackup.data.dayCount+' 天',()=>restore(localBackup));
      for(const r of rows.slice(0,30))add(`第 ${r.day} 天 · Lv.${r.level} · ${r.reason} · ${new Date(r.at).toLocaleString('zh-TW')}`,async()=>restore(verifySave10((await history10.get(r.id)).text)));
      if(typeof raw==='string'&&Kin10Core.byteLength(raw)<=KinRelease1.MAX_WIRE)add('另存損壞的原始資料（供救援）',()=>pick('export',raw));
      add('明確放棄目前進度，從新開局',()=>{if(!confirm('確定開新局？目前無法讀取的進度會被取代。建議先另存原始資料。'))return;egret.localStorage.removeItem('local');if(egret.localStorage.getItem('local')!=null)throw Error('無法清除原始存檔');diag10.recovery='使用者確認新開局';externalImportedB2();finishRescue();});
      document.body.appendChild(el);
    });
  }
  const bootLoadB1=TestDayScene.prototype.loadFromLocal;
  TestDayScene.prototype.loadFromLocal=async function(){
    const raw=egret.localStorage.getItem('local'),valid=candidateB1(raw);
    if(!valid){let backup=null;try{backup=candidateB1(egret.localStorage.getItem(BACKUP));}catch(_){}const rows=await listRecoveryB1();
      if(raw!==null&&raw!==undefined||backup||rows.length||egret.localStorage.getItem(INITIALIZED_B1)==='1')await rescueB1(raw,backup,rows);
    }
    // Developer test scene has a force-new flag. Never allow it to replace a user archive.
    this.mIsLoadFromLocal=false;
    if(!egret.localStorage.getItem('local'))egret.localStorage.removeItem('testLocalFile');
    await bootLoadB1.call(this);Kin10Core.parse(egret.localStorage.getItem('local'));
    try{egret.localStorage.setItem(INITIALIZED_B1,'1');}catch(e){rememberError10('startup marker',e);}
    scheduleHistory10();
  };

/* Beta 2: deterministic advisory statistics and external backup scheduling helpers. */
const KinBeta2=(()=>{
  'use strict';
  const n=x=>Number.isFinite(+x)?Math.max(0,+x):0, integer=x=>Math.floor(n(x));
  const settled=s=>Object.keys(s?.financials||{}).filter(k=>/^\d+$/.test(k)&&+k<=+s.data.dayCount&&s.financials[k]&&typeof s.financials[k]==='object').map(Number).reduce((a,b)=>Math.max(a,b),-1);
  // Use the actual committed settlement plus save identity, not the wall-clock date or day start.
  function marker(s,checksum){const d=settled(s);return JSON.stringify([d,checksum(JSON.stringify([s.uniqueId??'',s.name??'',s.financials?.[d]??null,s.kinAssist?.analytics11?.days?.find(r=>r.day===d)??null]))]);}
  function filename(day,at=Date.now(),nonce=Math.floor(Math.random()*4294967296)){return `KinShoppingMall_Beta2_D${Math.max(0,integer(day))}_${String(Math.floor(at)).padStart(13,'0')}_${(nonce>>>0).toString(16).padStart(8,'0')}.json`;}
  function queuePush(q,item,limit=8,maxBytes=16*1024*1024){if(!item||!item.text||!Number.isFinite(item.bytes)||item.bytes>maxBytes)throw Error('外部備份超過佇列限制');if(q.some(x=>x.folder===item.folder&&x.marker===item.marker&&!item.manual))return 0;let dropped=0;while(q.length>=limit||q.reduce((a,x)=>a+x.bytes,0)+item.bytes>maxBytes){q.shift();dropped++;}q.push(item);return dropped;}
  // The actual engine's purchase action has requested/obtained counts. Only confirmed stock/shelf shortfalls count as stockout.
  function purchase(c,row){const requested=integer(row.requested),picked=Math.min(requested,integer(row.picked));if(!requested)return;const missing=requested-picked;const x=c.goods[row.id]||(c.goods[row.id]={attempts:0,requested:0,picked:0,stockoutActions:0,warehouseMissing:0,shelfMissing:0,otherMissing:0});x.attempts++;x.requested+=requested;x.picked+=picked;if(missing){if(row.kind==='warehouse'){x.warehouseMissing+=missing;x.stockoutActions++;}else if(row.kind==='shelf'){x.shelfMissing+=missing;x.stockoutActions++;}else x.otherMissing+=missing;}}
  function createCapture(day){return {day,goods:{},restock:{},inventory:{},samples:0,seen:new WeakSet(),nextSample:null,errors:0};}
  function sample(c,goods){for(const [id,g] of Object.entries(goods||{})){if(!g||!Number.isFinite(+g.num))continue;const x=c.inventory[id]||(c.inventory[id]={sum:0,samples:0});x.sum+=n(g.num);x.samples++;}c.samples++;}
  function restock(c,id,before,after){if(after<=before)return;const x=c.restock[id]||(c.restock[id]={events:0,units:0});x.events++;x.units+=after-before;}
  function record(s,c){if(!c||c.errors||c.day!==+s.data.dayCount||!s.financials?.[c.day])return false;const k=s.kinAssist||(s.kinAssist={}),a=k.analyticsB2||(k.analyticsB2={v:1,days:[]});if(a.v!==1||!Array.isArray(a.days))return false;if(a.days.some(r=>r.day===c.day))return false;
    const ids=new Set([...Object.keys(c.goods),...Object.keys(c.inventory),...Object.keys(s.sales||{})]),goods={};for(const id of ids){const p=c.goods[id]||{},inv=c.inventory[id],r=c.restock[id]||{};goods[id]={attempts:p.attempts||0,requested:p.requested||0,picked:p.picked||0,stockoutActions:p.stockoutActions||0,warehouseMissing:p.warehouseMissing||0,shelfMissing:p.shelfMissing||0,otherMissing:p.otherMissing||0,restocks:r.events||0,restocked:r.units||0,sold:integer(s.sales?.[id]?.num),stockSamples:inv?.samples||0,stockSum:inv?.sum||0};}
    a.days.push({day:c.day,samples:c.samples,goods});a.days=a.days.sort((a,b)=>a.day-b.day).slice(-30);return true;}
  function stats(s){const days=(s.kinAssist?.analyticsB2?.days||[]).filter(x=>Number.isSafeInteger(x.day)&&x.day<=+s.data.dayCount&&x.goods).sort((a,b)=>b.day-a.day).slice(0,7),tot={attempts:0,requested:0,picked:0,stockoutActions:0,warehouseMissing:0,shelfMissing:0,otherMissing:0,restocks:0,restocked:0,sold:0},goods={};let totalStock=0,turnSold=0;for(const d of days){for(const [id,g] of Object.entries(d.goods)){const t=goods[id]||(goods[id]={attempts:0,requested:0,picked:0,warehouseMissing:0,shelfMissing:0,otherMissing:0,sold:0,stock:0,sampledSold:0});for(const k of Object.keys(tot))tot[k]+=n(g[k]);for(const k of ['attempts','requested','picked','warehouseMissing','shelfMissing','otherMissing','sold'])t[k]+=n(g[k]);if(g.stockSamples>0){const average=n(g.stockSum)/g.stockSamples;totalStock+=average;turnSold+=n(g.sold);t.stock+=average;t.sampledSold+=n(g.sold);}}}return {days:days.map(x=>x.day),...tot,stockoutRate:tot.attempts?tot.stockoutActions/tot.attempts:null,pickRate:tot.requested?tot.picked/tot.requested:null,turnover:totalStock?turnSold/totalStock:null,goods:Object.entries(goods).map(([id,g])=>({id:+id,...g,missing:g.warehouseMissing+g.shelfMissing,turnover:g.stock?g.sampledSold/g.stock:null})).sort((a,b)=>b.missing-a.missing||b.sold-a.sold)};}
  // Original alternating strikes; estimate a single duel, not an entire attack wave.
  function duel(c,e){if(!e||!(e.hp>0&&e.damage>0)||!(c.hp>10&&c.damage>0))return null;const need=Math.ceil(e.hp/c.damage),enemyFirst=e.velocity>=c.velocity,hits=need-1+(enemyFirst?1:0),hp=c.hp-hits*e.damage;return {win:hp>0,hp:Math.max(0,hp),need,enemyFirst};}
  function securityPlan(rows,slots,enemy){const eligible=rows.filter(r=>r.eligible).map(r=>({...r,duel:duel(r,enemy)}));const maxima={damage:Math.max(1,...eligible.map(r=>r.damage)),hp:Math.max(1,...eligible.map(r=>r.hp)),recover:Math.max(1,...eligible.map(r=>r.recover)),velocity:Math.max(1,...eligible.map(r=>r.velocity)),security:Math.max(1,...eligible.map(r=>r.security))};for(const r of eligible){const v=k=>n(r[k])/maxima[k];r.score=(r.duel?.win?2:0)+(r.duel?r.duel.hp/Math.max(1,r.hp)*.25:0)+.32*v('damage')+.26*v('hp')+.17*v('recover')+.1*v('velocity')+.15*v('security');}eligible.sort((a,b)=>b.score-a.score||a.id-b.id);const fixed=rows.filter(r=>r.fixed&&r.current).length;return {slots,fixed,rows:eligible,excluded:rows.filter(r=>!r.eligible),recommended:eligible.slice(0,Math.max(0,slots-fixed)).map(r=>r.id)};}
  return {settled,marker,filename,queuePush,purchase,createCapture,sample,restock,record,stats,duel,securityPlan};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=KinBeta2;

  // Beta 2: a persistent Android SAF folder is device-local, not part of a portable save.
  const B2_PREF='kin.offline.beta2.external';
  const extB2={folder:'',enabled:false,last:null,lastAt:0,status:'尚未設定外部資料夾',queue:[],job:null,selecting:false,timer:null,retryAt:0,ready:false,dropped:0,ui:null};
  diag10.version='Beta 2';diag10.external={status:extB2.status,queued:0};
  function prefB2(){try{const p=JSON.parse(localStorage.getItem(B2_PREF)||'null');return p&&typeof p==='object'?p:{};}catch(_){return {};}}
  function persistB2(){try{localStorage.setItem(B2_PREF,JSON.stringify({folder:extB2.folder,enabled:extB2.enabled,last:extB2.last,lastAt:extB2.lastAt}));}catch(e){rememberError10('external preference',e);}}
  function statusB2(s){extB2.status=s;diag10.external={status:s,enabled:extB2.enabled,queued:extB2.queue.length,inFlight:!!extB2.job,lastAt:extB2.lastAt,dropped:extB2.dropped};if(extB2.ui)extB2.ui();}
  function refreshFolderB2(){const p=prefB2(),r=window.prompt('kin.backup.status','');if(typeof r!=='string'||r.startsWith('error:'))throw Error(r||'外部資料夾服務不可用');if(r==='unconfigured'){extB2.folder='';extB2.enabled=false;extB2.last=null;extB2.lastAt=0;statusB2('尚未選擇資料夾，或授權已撤銷');return false;}must(r.startsWith('content://'),'無法辨識資料夾授權');extB2.folder=r;extB2.enabled=p.folder===r?p.enabled!==false:true;extB2.last=p.folder===r?p.last??null:null;extB2.lastAt=p.folder===r?Number(p.lastAt)||0:0;persistB2();statusB2(extB2.enabled?'外部自動備份已啟用':'已暫停自動備份');return true;}
  function enqueueExternalB2(s,manual=false,reason='每日結算'){
    if(!extB2.ready||!extB2.folder||!extB2.enabled&&!manual)return false;
    const marker=KinBeta2.marker(s,KinBeta1.checksum);if(!manual&&(extB2.last===marker||extB2.job?.marker===marker||extB2.queue.some(x=>x.marker===marker)))return false;
    try{const text=Kin10Core.encode(s);verifySave10(text);const item={folder:extB2.folder,marker,manual,reason,text,bytes:Kin10Core.byteLength(text),name:KinBeta2.filename(s.data.dayCount)};extB2.dropped+=KinBeta2.queuePush(extB2.queue,item);statusB2('外部備份等待寫入'+(extB2.dropped?'；部分待寫快照因佇列上限合併，App 歷史仍保留':''));scheduleExternalB2();return true;}catch(e){statusB2('外部備份未建立：'+e.message);rememberError10('external prepare',e);return false;}
  }
  function scheduleExternalB2(delay=1000){if(!extB2.ready||extB2.timer!==null||extB2.job||!extB2.queue.length||document.hidden)return;extB2.timer=setTimeout(()=>{extB2.timer=null;drainExternalB2();},Math.max(delay,extB2.retryAt-Date.now(),0));}
  function drainExternalB2(){if(!extB2.ready||extB2.job||extB2.selecting||!extB2.queue.length||document.hidden)return;if(!idle10()||transferBusy10){scheduleExternalB2(1500);return;}if(Date.now()<extB2.retryAt){scheduleExternalB2();return;}
    const item=extB2.queue[0];if(item.folder!==extB2.folder||!extB2.enabled&&!item.manual){extB2.queue.shift();scheduleExternalB2();return;}extB2.job=item;statusB2('正在背景寫入並校驗 JSON…');try{const result=window.prompt('kin.backup.write',JSON.stringify({name:item.name,text:item.text}));must(result==='started',result||'無法開啟備份服務');extB2.queue.shift();}catch(e){extB2.job=null;extB2.retryAt=Date.now()+60000;statusB2('外部備份失敗，舊備份保留：'+e.message);rememberError10('external start',e);scheduleExternalB2();}}
  function finishExternalB2(kind,text){const item=extB2.job;if(!item){rememberError10('external callback','Prior job callback received after reload');return;}const matched=kind==='backup_done'?text.endsWith(item.name):kind==='backup_error'&&text.startsWith(item.name+'|');if(!matched){rememberError10('external callback','Unmatched job callback ignored');return;}extB2.job=null;
    if(kind==='backup_done'&&(text.startsWith('OK|')||text.startsWith('WARN|'))){extB2.last=item.marker;extB2.lastAt=Date.now();extB2.retryAt=0;persistB2();statusB2((text.startsWith('WARN|')?'JSON 已校驗，輪替有警告：':'外部 JSON 已寫入並讀回校驗：')+text.slice(text.indexOf('|')+1));}
    else{extB2.retryAt=Date.now()+60000;if(item.folder===extB2.folder&&(extB2.enabled||item.manual)){extB2.dropped+=KinBeta2.queuePush(extB2.queue,item);}statusB2('外部備份失敗，舊備份保留：'+String(text).slice(text.indexOf('|')+1));rememberError10('external write',text);}
    scheduleExternalB2();
  }
  function externalCatchUpB2(){if(!extB2.ready||!extB2.enabled||!extB2.folder||!idle10()||transferBusy10)return;try{const s=read();if(s?.data)enqueueExternalB2(s,false,'啟動／遷移補建');}catch(e){rememberError10('external catchup',e);}}
  function externalImportedB2(){// A different imported timeline can have the same day number. Never reuse its previous marker.
    extB2.last=null;extB2.queue=[];if(extB2.ready)persistB2();else try{const p=prefB2();p.last=null;p.lastAt=0;localStorage.setItem(B2_PREF,JSON.stringify(p));}catch(e){rememberError10('external import marker',e);}
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){externalCatchUpB2();scheduleExternalB2();}});
  // Instrument only the detached original settlement replay, never the displayed game or PVP.
  let captureB2=null;
  const purchaseFinishB2=YHVisitorPurchaseAction.prototype._finish;
  YHVisitorPurchaseAction.prototype._finish=function(){const c=captureB2;let row=null;if(c&&!this.mStore.isPVP&&!c.seen.has(this)){c.seen.add(this);try{const b=this.mBox,info=b.boxInfo,blocked=info.isObsolete||b.caseLogic.isNeedBuilding||this._caseInBattle(),warehouse=b.getGoodsInStock(),shelf=info.goodsInfo.num,qty=Number(warehouse?.num);let kind='other';if(!blocked&&Number.isFinite(qty)){if(qty<=0)kind='warehouse';else if(shelf<=0&&[BoxState.NORMAL,BoxState.RESTOCK,BoxState.SELL_OUT,BoxState.STOP].includes(info.state))kind='shelf';}row={id:b.goodsId,requested:this.mPurchaseCount,picked:this.mCurPurchaseCount,kind};}catch(_){c.errors++;}}
    const r=purchaseFinishB2.apply(this,arguments);if(row)try{KinBeta2.purchase(c,row);}catch(_){c.errors++;}return r;};
  const restockPropB2=YHBox.prototype.restockProp;
  YHBox.prototype.restockProp=function(){const c=captureB2;let before=null;if(c&&!this.mStore.isPVP)try{before=Number(this.boxInfo.goodsInfo.num);}catch(_){c.errors++;}const r=restockPropB2.apply(this,arguments);if(before!==null)try{KinBeta2.restock(c,this.goodsId,before,Number(this.boxInfo.goodsInfo.num));}catch(_){c.errors++;}return r;};
  const updateFrameB2=YHStoreGame.prototype.updateFrame;
  YHStoreGame.prototype.updateFrame=function(){const r=updateFrameB2.apply(this,arguments),c=captureB2;if(c&&!this.isPVP)try{const t=this.dayTime;if(this.state===YHStoreState.RUNNING||this.state===YHStoreState.NO_VISITOR){if(c.nextSample===null||t>=c.nextSample){KinBeta2.sample(c,this.userInfo.goods);c.nextSample=t+1800;}}}catch(_){c.errors++;}return r;};
  function settleWithAnalyticsB2(logic,ops,data){const c=KinBeta2.createCapture(+data.dayCount);captureB2=c;let r;try{r=logic.runStore(ops,data);}finally{captureB2=null;}return {r,c};}
  // Original security attack/restore formula and exact original slot unlock checks. Advisory only.
  function securityStatsB2(proxy,clerks){const cfg=proxy.configMgr.securityBaseConfig,unlocked=proxy.conditionFactory.check(cfg.battleStoreLv),slots=unlocked?cfg.securityNumCondition.filter(c=>proxy.conditionFactory.check([c])).length:0,enemyCfg=proxy.configMgr.getEnemyConfig(),input=[];
    function row(p){const info=p.cloneInfo(),damage=Math.round(Math.max(1,Number(info.ability.strength)*enemyCfg.damageRate*(1+p.getSkillEffectAccumulation(YHClerkSkillEffectType.battle_att_rete)))),recover=proxy.configMgr.getLvRange(YHLvRangeType.ROLE_RECOVER,p.ability.stamina).value*(enemyCfg.defRecoverRate+p.getSkillEffectAccumulation(YHClerkSkillEffectType.battle_recover_rate));return {id:p.id,name:p.name,hp:p.hp,maxHp:p.maxHp,damage,recover,velocity:p.velocity,security:p.strength+p.stamina,current:!!p.workTypes.battle};}
    for(const c of clerks||[]){const p=proxy.getClerk(c.id);if(!p)continue;const r=row(p),state=proxy.getClerkState(p.id);r.fixed=state>=0||p.cloneInfo().isObsolete===true||proxy.checkClerkInTrain(p.id);r.eligible=unlocked&&!r.fixed&&r.hp>10&&!p.haveSkillEffect(YHClerkSkillEffectType.not_battle);r.reason=!unlocked?'安保未解鎖':r.fixed?'特殊狀態／訓練':r.hp<=10?'HP 不足':!r.eligible?'技能禁止安保':'';input.push(r);}
    let enemy=null;try{const b=proxy.securityProxy.mDataInfo.userInfo.securityInfo.battleClerk;if(b){const c=clone8(b);Tools.copyClassFrame(YHClerkInfo,c);const e=new YHClerkProxy(c,proxy);e.refreshProxy();enemy=row(e);enemy.hp=enemy.maxHp;}}catch(e){rememberError10('security enemy',e);}
    const p=KinBeta2.securityPlan(input,slots,enemy);p.enemy=enemy;p.nativeCurrent=proxy.securityProxy.getSecurityClerks().length;p.nativeStrength=proxy.securityProxy.securityStrength();p.caseStrength=proxy.securityProxy.caseStrength();p.nativeRate=proxy.securityProxy.eventRateCtrlNum(p.caseStrength,p.nativeStrength);return p;}
  function securityDialogB2(ui){const p=securityStatsB2(ui.mStoreView.proxyMgr,ui.mClerkDatas);const selected=new Set(p.recommended);const lines=p.rows.slice(0,12).map((r,i)=>`${i+1}. ${r.name} #${r.id}${selected.has(r.id)?' ★建議':''}${r.current?' [現任]':''}\n攻擊 ${r.damage}｜HP ${r.hp}/${r.maxHp}｜恢復 ${r.recover.toFixed(1)}｜移速 ${r.velocity.toFixed(2)}${r.duel?'｜單場 '+(r.duel.win?'估勝':'估敗'):''}`);UIInfo.openInfo(`原版安保名額 ${p.nativeCurrent}/${p.slots}；特殊狀態現任保留 ${p.fixed}\n安保係數 ${p.nativeStrength}｜設施係數 ${p.caseStrength}｜事件控制係數 ${p.nativeRate}\n${p.enemy?'以存檔中原版敵人能力估算單場交替攻擊。':'目前無敵人資料，依攻擊、HP、恢復、移速與安保係數相對評估。'}\n${lines.join('\n')||'無可分配人員'}\n排除：${p.excluded.map(r=>r.name+' '+r.reason).join('、')||'無'}\n不自動換人；請先依原版介面卸任，再配置新安保。單場估算不保證整日勝率。`,'安保配置分析');}
  const adjustB2=YHAdjustUI.prototype.onCompleted;
  YHAdjustUI.prototype.onCompleted=function(){const r=adjustB2.apply(this,arguments);attachAction11(this,'安保分析',()=>securityDialogB2(this));return r;};
  // Compact, opt-in performance sampling; never modify simulation rate or random seeds.
  const perfB2={running:false,raf:0,frames:0,start:0,last:0,long:0,ms:[],result:'尚未測量'};
  function measureB2(done){if(perfB2.running)return;must(!document.hidden&&typeof requestAnimationFrame==='function','目前無法測量前景畫面');Object.assign(perfB2,{running:true,frames:0,start:0,last:0,long:0,ms:[]});const stop=msg=>{if(!perfB2.running)return;perfB2.running=false;perfB2.cancel=null;perfB2.result=msg;diag10.performance=msg;done(msg);};function frame(t){if(document.hidden||!perfB2.running){stop('測量已取消（離開前景）');return;}if(!perfB2.start)perfB2.start=t;if(perfB2.last){const dt=t-perfB2.last;perfB2.frames++;perfB2.ms.push(dt);if(dt>50)perfB2.long++;}perfB2.last=t;if(t-perfB2.start>=5000||perfB2.frames>=1200){const fps=perfB2.frames*1000/Math.max(1,t-perfB2.start),a=perfB2.ms.sort((a,b)=>a-b),p95=a[Math.max(0,Math.ceil(a.length*.95)-1)]||0,heap=performance.memory?.usedJSHeapSize;stop(`5 秒畫面回呼：${fps.toFixed(1)} Hz｜P95 ${p95.toFixed(1)} ms｜>50ms ${perfB2.long} 次${Number.isFinite(heap)?'｜JS heap '+(heap/1048576).toFixed(1)+' MiB':''}（非 GPU 實際 FPS）`);return;}perfB2.raf=requestAnimationFrame(frame);}perfB2.cancel=()=>{cancelAnimationFrame(perfB2.raf);stop('測量已取消（離開前景）');};perfB2.raf=requestAnimationFrame(frame);}
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&perfB2.cancel)perfB2.cancel();});
  const transferB2=installTransfer7;
  installTransfer7=function(panel){transferB2(panel);const previous=window.kinFileResult;const section=document.createElement('div');section.style.cssText='border-top:1px solid #b79b72;margin-top:12px;padding-top:10px;display:grid;gap:7px';const head=document.createElement('b');head.textContent='外部自動備份（1.8）';const detail=document.createElement('small');detail.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';const row=document.createElement('div');row.style.cssText='display:flex;flex-wrap:wrap;gap:6px';const make=(name,fn)=>{const b=document.createElement('button');b.textContent=name;b.onclick=async()=>{try{await fn();}catch(e){statusB2(e.message||String(e));rememberError10('external action',e);}};row.appendChild(b);return b;};
    const choose=make('選擇備份資料夾',()=>{must(idle10()&&!transferBusy10&&!extB2.job&&!extB2.selecting,'請先完成檔案操作');extB2.selecting=true;transferBusy10=true;statusB2('請選擇 Documents 內的專用資料夾');try{must(window.prompt('kin.backup.directory','')==='started','無法開啟資料夾選擇器');}catch(e){extB2.selecting=false;transferBusy10=false;throw e;}});
    const toggle=make('暫停自動備份',()=>{must(extB2.folder&&!extB2.selecting&&!extB2.job,'請先選擇資料夾並等待寫入完成');extB2.enabled=!extB2.enabled;if(!extB2.enabled)extB2.queue=extB2.queue.filter(x=>x.manual);persistB2();statusB2(extB2.enabled?'已啟用':'已暫停；外部檔案未刪除');if(extB2.enabled)externalCatchUpB2();});
    const manual=make('立即備份',async()=>{must(extB2.folder&&!extB2.selecting&&!transferBusy10&&idle10(),'請選擇資料夾並完成遊戲操作');transferBusy10=true;try{const main=welfareRunning();if(main)await main.addUserOp(null);must(idle10(),'遊戲尚未就緒');const s=read();must(s?.data,'尚無存檔');must(enqueueExternalB2(s,true,'手動外部快照'),'無法準備備份');}finally{transferBusy10=false;scheduleExternalB2();}});
    const clear=make('取消資料夾設定',()=>{must(!extB2.job&&!extB2.selecting&&!transferBusy10,'請先完成檔案操作');if(!confirm('停止外部備份？現有 JSON 不會刪除。'))return;must(window.prompt('kin.backup.clear','')==='cleared','無法清除資料夾設定');extB2.folder='';extB2.enabled=false;extB2.queue=[];extB2.last=null;extB2.lastAt=0;persistB2();statusB2('已取消；已存在的 JSON 保留。');});
    const note=document.createElement('small');note.textContent='使用 Android SAF 持久授權。每天結算後背景另存 JSON，先讀回核對再輪替本 App 在同一資料夾建立的 30 個位置；手動快照共用。請用本機 Documents 資料夾。一般 JSON 4 MiB，較大存檔自動使用無損壓縮（解壓最多16 MiB、檔案最多4 MiB）；若寫入或清理失敗會保留舊檔，不保證故障時恰為 30 份。取消設定不刪檔。';section.append(head,row,detail,note);panel.appendChild(section);
    extB2.ui=()=>{detail.textContent=extB2.status+'\n'+(extB2.folder?'資料夾：'+extB2.folder+'\n':'')+'待寫入 '+extB2.queue.length+' 份'+(extB2.lastAt?'｜上次已驗證 '+new Date(extB2.lastAt).toLocaleString('zh-TW'):'');choose.disabled=clear.disabled=extB2.selecting||!!extB2.job;manual.disabled=!extB2.folder||extB2.selecting;toggle.disabled=!extB2.folder||extB2.selecting||!!extB2.job;toggle.textContent=extB2.enabled?'暫停自動備份':'啟用自動備份';};
    window.kinFileResult=(kind,text)=>{if(kind==='backup_done'||kind==='backup_error'){finishExternalB2(kind,String(text));return;}if(kind==='backup_dir'||kind==='backup_dir_cancel'||kind==='backup_dir_error'){extB2.selecting=false;transferBusy10=false;if(kind==='backup_dir'){extB2.queue=[];extB2.folder=String(text);extB2.enabled=true;extB2.last=null;extB2.lastAt=0;extB2.retryAt=0;persistB2();statusB2('已選擇並儲存資料夾授權');externalCatchUpB2();}else {statusB2(kind==='backup_dir_cancel'?'已取消，原資料夾不變':'資料夾設定失敗：'+text);scheduleExternalB2();}return;}return previous?.(kind,text);};
    extB2.ready=true;try{refreshFolderB2();externalCatchUpB2();setTimeout(externalCatchUpB2,3000);}catch(e){statusB2('外部備份服務不可用：'+e.message);}extB2.ui();
    const statSection=document.createElement('div');statSection.style.cssText='border-top:1px solid #b79b72;margin-top:12px;padding-top:10px;display:grid;gap:7px';const b=document.createElement('button'),perf=document.createElement('button'),out=document.createElement('pre');b.textContent='精確經營統計（新結算日）';perf.textContent='測量 5 秒畫面流暢度';out.style.cssText='white-space:pre-wrap;font:12px sans-serif;max-height:320px;overflow:auto';b.onclick=()=>{try{const s=read(),d=KinBeta2.stats(s),pct=v=>v===null?'—':(v*100).toFixed(1)+'%',lines=d.goods.filter(g=>g.requested||g.sold).slice(0,15).map(g=>{let name;try{name=propName(g.id);}catch(_){name='#'+g.id;}return `${name}：售 ${g.sold}｜拿貨 ${g.picked}/${g.requested}｜缺貨 ${g.missing}（總庫 ${g.warehouseMissing}／貨架 ${g.shelfMissing}）`;});out.textContent=`已記錄 ${d.days.length} 個新版結算日（${d.days.join('、')}）\n實際購物行動 ${d.attempts}；有缺貨行動比 ${pct(d.stockoutRate)}\n拿貨件數 ${d.picked}/${d.requested}（${pct(d.pickRate)}）\n總庫耗盡缺 ${d.warehouseMissing} 件、貨架空缺 ${d.shelfMissing} 件、其他中斷 ${d.otherMissing} 件\n實際補貨 ${d.restocks} 次／${d.restocked} 件；成交 ${d.sold} 件\n估計日平均周轉 ${d.turnover===null?'—':d.turnover.toFixed(2)+' 次'}（每 30 遊戲分鐘抽樣存量）\n${lines.join('\n')}\n僅統計實際到達結束的原版拿貨行動，未計入未選中商品的潛在需求；拿貨不等同結帳成交。舊存檔無此資料，不回填假數據。`;}catch(e){out.textContent=e.message;}};perf.onclick=()=>{try{perf.disabled=true;measureB2(msg=>{out.textContent=msg;perf.disabled=false;});}catch(e){out.textContent=e.message;perf.disabled=false;}};statSection.append(b,perf,out);panel.appendChild(statSection);
  };

  /* Beta 3: persistent local AI ecology and archival event policies.
   * All NPCs are fictional. No fabricated remote accounts, payment receipts or server calls.
   * Original robot layouts/clerks/items remain immutable. Only simulated profile statistics evolve.
   */
  const B3_MAX_REPLAY_BYTES=512*1024, B3_MAX_REPLAYS=5;
  const b3json=v=>typeof v==='string'?JSON.parse(v):v;
  const b3int=(v,f=0)=>Number.isSafeInteger(+v)&&+v>=0?+v:f;
  const b3hash=(...args)=>{let h=2166136261;for(const c of args.join('|')){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;};
  const b3Settled=s=>Object.keys(s.financials||{}).map(Number).filter(x=>Number.isSafeInteger(x)&&x>=0&&x<=+s.data.dayCount).reduce((a,b)=>Math.max(a,b),-1);
  const b3World=(s,w)=>{
    const n=w.ecologyB3||(w.ecologyB3={v:1,firstDay:day(),lastSettled:b3Settled(s),profiles:{},map:3,season:w.season,visits:[],replays:{},eventCycle:-1});
    n.profiles=n.profiles||{};n.visits=Array.isArray(n.visits)?n.visits:[];n.replays=n.replays||{};
    for(const r of robots8())if(!n.profiles[r.accountId]){
      const d=JSON.parse(r.data);n.profiles[r.accountId]={days:b3int(d.dayCount,1),maxProfit:Math.max(0,1500*r.level),visits:0,returns:0,lastVisitDay:-1,lastReturnDay:-1,interactions:0};
    }
    // Migration does not reset an active season/map, friend relation, currency or old mail.
    if(n.season!==w.season){n.season=w.season;n.map=3;}
    if(![1,2,3,4].includes(+n.map))n.map=3;
    return n;
  };
  function b3Map(season){
    const pool=rows('pvpSeason').filter(x=>+x.id!==99).sort((a,b)=>+a.id-+b.id).map(x=>Number(String(x.map_1).split(',')[0])).filter(x=>[1,2,3,4].includes(x)&&rows('pvpMap').some(m=>+m.id===x));
    const cycle=pool.slice(-4);return cycle.length?cycle[((season%cycle.length)+cycle.length)%cycle.length]:3;
  }
  // Fixed, reproducible AI match counts; not claims of real server or actual NPC engine matches.
  function b3NPCScore(r,season,age){let score=0;for(let d=0;d<Math.max(0,Math.min(7,age+1));d++){
    const tries=1+b3hash(r.id,season,d,'tries')%Math.max(1,base8('rival_daily_times'));
    for(let k=0;k<tries;k++)score+=b3hash(r.id,season,d,k,'win')%100<Math.min(75,35+r.level*2)?base8('winRewardScore'):base8('loseRewardScore');
  }return score;}
  function b3Rank(s,w){
    const level=+s.data.storeLevel||1,all=robots8(),near=all.filter(r=>Math.abs(r.level-level)<=5),pool=near.length?near:all.slice().sort((a,b)=>Math.abs(a.level-level)-Math.abs(b.level-level)||a.id-b.id).slice(0,8);
    const age=Math.max(0,Math.min(6,Math.floor((now()-(seasonBase8+w.season*worldPeriod))/86400)));
    const a=pool.map(r=>({record_id:r.record_id,account_id:r.accountId,accountId:r.accountId,name:r.name,head:r.head,level:r.level,score:b3NPCScore(r,w.season,age)}));a.push(self8(s,w));return a.sort((a,b)=>b.score-a.score||a.record_id.localeCompare(b.record_id)).map((x,i)=>({...x,rank:i+1}));
  }
  function b3Mail(w,id,title,msg,expire=0,data=[]){
    if(w.mail.some(m=>String(m.id)===String(id)))return false;
    // Do not erase unread, unexpired gifts. Prune only consumed/expired/read notices if bounded storage is needed.
    if(w.mail.length>=60){const removable=w.mail.findIndex(m=>m.deleted||m.expire>0&&m.expire<=now()||m.isRead&&(!m.data?.length||m.status===1));if(removable>=0)w.mail.splice(removable,1);else return false;}
    w.mail.unshift({id,title,from:'奇喵商會・離線 AI',msg,content:msg,info:'',createTime:now(),expire,isRead:0,status:0,data:clone8(data)});return true;
  }
  function b3SeasonRollover(s,w){const n=b3World(s,w),next=slot8();if(next<=w.season)return;
    if(w.score>0){const rank=b3Rank(s,w).find(x=>x.record_id==='kin-self')?.rank||0,level=seasonLevel8(s),table=rows('pvpSeasonReward').slice().sort((a,b)=>+a.rank-+b.rank).find(x=>+x.rank>=rank);const coin=table?b3int(b3json(table['reward_'+level]||{})[150]):0;
      if(rank>0&&coin>0){w.coin+=coin;w.lastSeason={rank,coin,season:w.season,map:n.map,level};b3Mail(w,'season-'+w.season,'離線商會賽季結算','上季第 '+rank+' 名；已自動發放 '+coin+' 商會幣。郵件不會再次發放。');}}
    Object.assign(w,{season:next,score:0,totalWins:0,streak:0,maxStreak:0,rivalPeriod:-1,defeated:{}});n.season=next;n.map=b3Map(next);
  }
  function b3Activity(s,w){const n=b3World(s,w),age=Math.max(0,day()-n.firstDay),cycle=Math.floor(age/28),elapsed=age%28;
    const schedule=rows('eventsGo').find(x=>+x.id===1003&&+x.active===1&&+x.eventId===5),def=rows('eventsDef').find(x=>+x.id===5&&x.type==='login'),reward=rows('eventsConfig').find(x=>+x.eventId===5&&+x.id===1&&x.channels==='all');
    if(!schedule||!def||!reward)return {active:false,available:false,cycle,daysLeft:0,reward:[]};
    const stamp=v=>typeof v==='number'?v:Date.parse(String(v).replace(/^(\d{4})-(\d{1,2})-(\d{1,2}) /,(_,y,m,d)=>y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0')+'T')+'+08:00');
    const duration=Math.round((stamp(schedule.end)-stamp(schedule.begin))/86400000);
    if(!Number.isFinite(duration)||duration<=0||duration>7)return {active:false,available:false,cycle,daysLeft:0,reward:[]};
    let gifts;try{const condition=b3json(reward.condition);gifts=b3json(reward.reward);if(+condition.login!==1||!gifts.length||gifts.some(x=>![101,102,105,140].includes(+x.id)||!Number.isSafeInteger(+x.num)||+x.num<=0))throw Error('unsupported event');}catch(_){return {active:false,available:false,cycle,daysLeft:0,reward:[]};}
    return {active:elapsed<duration,available:elapsed<duration&&n.eventCycle<cycle,cycle,daysLeft:Math.max(0,duration-elapsed),expire:(n.firstDay+cycle*28+duration)*86400,reward:gifts};
  }
  function b3Settle(s,w,settledDay){const n=b3World(s,w);if(settledDay<=n.lastSettled)return false;n.lastSettled=settledDay;
    for(const r of robots8()){const p=n.profiles[r.accountId];p.days++;const mockProfit=r.level*(1000+b3hash(r.id,settledDay,'profit')%1001);p.lastProfit=mockProfit;p.maxProfit=Math.max(p.maxProfit,mockProfit);}
    // Return visits are local, friendly, non-economic notices. No unrequested sabotage or wallet changes.
    if(state(s).offlineVisitable10!==0){const v=n.visits.find(x=>!x.returned&&x.settledDay<settledDay&&w.friends.includes(x.target));if(v){const r=findRobot8(v.target);if(r&&b3Mail(w,'return-'+v.id,'AI 好友回訪',r.name+' 已回訪你的百貨店，祝今天生意興隆！此為本機模擬訊息。')){v.returned=true;n.profiles[v.target].returns++;n.profiles[v.target].lastReturnDay=settledDay;}}}
    const a=b3Activity(s,w);if(a.available&&b3Mail(w,'history-login-'+a.cycle,'歷史活動・登入好禮','復刻原版 2020 登入活動獎品。離線規則：每 28 日開放 6 日，每期完成一次營業結算後可領一次。',a.expire,a.reward))n.eventCycle=a.cycle;
    return true;
  }
  function b3Visit(s,w,id){const r=findRobot8(id);must(r&&w.friends.includes(id),'請先加入此 AI 好友');const n=b3World(s,w),p=n.profiles[id],d=JSON.parse(r.data),today=day();
    // Read-only store snapshot; no replacement of player archive or native running session.
    if(p.lastVisitDay<today){p.lastVisitDay=today;p.visits++;n.visits.unshift({id:id+'-'+today,target:id,day:today,settledDay:b3Settled(s),returned:false});n.visits=n.visits.slice(0,30);}
    return {id,name:r.name,level:r.level,profile:clone8(p),floors:Object.values(d.floors||{}).map((f,i)=>({floor:i+1,cases:Object.values(f.caseMap||{}).map(c=>({type:c.type,goods:Object.values(c.boxInfos||{}).map(b=>b.goodsInfo?.id).filter(Boolean)}))})),clerks:(d.clerks||[]).map(c=>({name:c.name,level:c.level,security:!!c.workTypes?.battle})),goods:Object.keys(d.goods||{}).map(Number)};
  }
  function b3Friend(r,w){const d=JSON.parse(r.data),events=w.interactions.filter(x=>x.target===r.accountId),p=w.ecologyB3?.profiles?.[r.accountId];return {accountId:r.accountId,account_id:r.accountId,record_id:r.record_id,name:r.name,head:r.head,level:r.level,lastLoginDays:0,dayCount:p?.days??(+d.dayCount||1),maxProfit:p?.maxProfit??1500*r.level,clerkCount:d.clerks.length,goodCount:Object.keys(d.goods||{}).length,visitorCount:Object.keys(d.visitors||{}).length,visitable:w.friends.includes(r.accountId),eventEnable:{0:!events.some(x=>x.event===InteractionType.security),1:!events.some(x=>[InteractionType.shock,InteractionType.poster].includes(x.event))},isFriend:w.friends.includes(r.accountId),isApply:w.friends.includes(r.accountId)};}
  function b3RecordReplay(s,w,id,out){const n=b3World(s,w);const entry={id,pvpData:clone8(out.pvpData),score:clone8(out.score),win:out.win};if(Kin10Core.byteLength(JSON.stringify(entry))>B3_MAX_REPLAY_BYTES)return false;
    n.replays[id]=entry;const order=w.records.map(x=>x.id);for(const k of Object.keys(n.replays))if(!order.includes(k))delete n.replays[k];
    const ids=order.filter(k=>n.replays[k]);while(ids.length>B3_MAX_REPLAYS||Kin10Core.byteLength(JSON.stringify(n.replays))>B3_MAX_REPLAY_BYTES)delete n.replays[ids.pop()];if(Kin10Core.byteLength(JSON.stringify(s))>Kin10Core.MAX_SAVE-65536)delete n.replays[id];return !!n.replays[id];
  }
  let b3ReplayBusy=false;
  async function b3Replay(entry){must(entry?.pvpData&&entry.score,'此戰績沒有完整回放資料（舊版或已輪替）');must(!b3ReplayBusy,'正在重播運算');b3ReplayBusy=true;
    try{const core=ConfigManager.instance.coreConfig,g=YHPVPGame.create(YHPVPInfo.create(clone8(entry.pvpData)),core);let steps=0;while(!g.isFinish()&&steps<120000){for(let k=0;k<500&&!g.isFinish();k++){g.updateFrame();steps++;}await new Promise(r=>setTimeout(r,0));}must(g.isFinish(),'回放運算未完成');const result=clone8(g.pvpResult),scores={},b=core.configs.PVPBaseConfig;for(const i of [0,1]){const f=result.mResultMap[i];must(f&&Number.isFinite(f.bill),'回放資料錯誤');const rate=core.configs.getLvRange(YHLvRangeType.STORE_RECORD_EFFECT_RATE,f.feedback).value;scores[i]=Math.round(rate*(Math.round(f.bill*b.score_bill_rate.rate)+Math.round((f.signMoney??0)*b.score_sign_money_rate.rate)));}return {scores,steps,result,consistent:scores[0]===entry.score[0]&&scores[1]===entry.score[1]};}finally{b3ReplayBusy=false;}
  }
  function b3Modal(title,lines,action){const node=document.createElement('div');node.style.cssText='position:fixed;inset:0;z-index:2147483646;background:#0009;display:grid;place-items:center;padding:16px;box-sizing:border-box';const box=document.createElement('div');box.style.cssText='background:#fff6e4;color:#583a22;border:2px solid #9b7048;border-radius:12px;max-height:85vh;width:min(92vw,520px);overflow:auto;padding:14px;box-sizing:border-box;touch-action:pan-y;user-select:text';const head=document.createElement('h3'),body=document.createElement('pre'),close=document.createElement('button');head.textContent=title;body.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.6 sans-serif';body.textContent=lines;close.textContent='返回遊戲';close.style.cssText='width:100%;padding:10px;margin-top:8px';close.onclick=()=>node.remove();box.append(head,body);if(action){const btn=document.createElement('button');btn.textContent=action.title;btn.style.cssText='width:100%;padding:10px';btn.onclick=async()=>{btn.disabled=true;try{body.textContent+='\n\n'+await action.run();}catch(e){body.textContent+='\n\n'+e.message;}finally{btn.disabled=false;}};box.appendChild(btn);}box.appendChild(close);node.appendChild(box);for(const ev of ['pointerdown','pointerup','touchstart','touchend','click'])node.addEventListener(ev,e=>e.stopPropagation());document.body.appendChild(node);return node;}
  function b3OpenVisit(id){try{must(idle10()&&!transferBusy10,'請先完成目前操作');const s=read(),w=get8(s),v=b3Visit(s,w,id);write(s);const name=id=>{try{return welfareView().resHelper.getPropName(id)||String(id);}catch(_){return String(id);}};const lines=[`等級 ${v.level}・模擬經營第 ${v.profile.days} 天`,`AI 模擬最高利潤 ${v.profile.maxProfit}・拜訪 ${v.profile.visits} 次・回訪 ${v.profile.returns} 次`,'','原版商店配置（唯讀）',...v.floors.flatMap(f=>['第 '+f.floor+' 層',...f.cases.map(c=>'・'+name(c.type)+(c.goods.length?'：'+c.goods.map(name).join('、'):''))]),'','員工',...v.clerks.map(c=>'・'+c.name+' Lv.'+c.level+(c.security?'（安保）':'')),'','不會切換或改寫你的店鋪；AI 數據是本機模擬。'];b3Modal(v.name,lines.join('\n'));}catch(e){notify7(e.message||String(e));}}
  YHFriendDetailUI.prototype._detailBtnHandle=function(){b3OpenVisit(String(this.mFriendInfo.accountId));};
  // Original battle record list: tap to view archival data and rerun, without invoking the live-reward UI.
  YHPVPRecordUI.prototype.onClickItem=function(){try{const idx=this.mList.selectedIndex,rec=this.mRecordList[idx];if(!rec)return;const s=read(),w=get8(s),entry=b3World(s,w).replays[rec.id];b3Modal('商會戰績・離線回放',`${rec.attacker.name} vs ${rec.defender.name}\n原始得分：${rec.point_add.score.join(' : ')}\n${entry?'已保存競賽地圖、雙方配置和亂數種子，可重跑原始引擎。':'舊戰績或回放已輪替，僅保留摘要。'}\n重播不消耗挑戰次數、不發獎。`,entry?{title:'重播原版引擎運算',run:async()=>{const r=await b3Replay(entry);return `回放結果 ${r.scores[0]} : ${r.scores[1]}；${r.consistent?'與原始戰績一致':'與原始戰績不同（保留原紀錄）'}；${r.steps} 幀。`;}}:null);}catch(e){notify7(e.message||String(e));}};
  // Native mail detail reads msg, not the old custom content field. Preserve old notices.
  const oldMailSetB3=UIMail.prototype._setContent;
  UIMail.prototype._setContent=function(){if(this.mMailInfo?.content&&!this.mMailInfo.msg){this.mContent.text=this.mMailInfo.content;return;}return oldMailSetB3.apply(this,arguments);};
  diag10.version='1.8';
  const oldTransferB3=installTransfer7;
  installTransfer7=function(panel){oldTransferB3(panel);const section=document.createElement('div'),b=document.createElement('button');section.style.cssText='border-top:1px solid #b79b72;padding-top:10px;margin-top:12px';b.textContent='離線生態／歷史活動狀態';b.onclick=()=>{try{const s=read(),w=get8(s),n=b3World(s,w),a=b3Activity(s,w);b3Modal('離線生態・1.8',[`AI 商店 ${Object.keys(n.profiles).length} 間；好友 ${w.friends.length} 位`,`商會地圖 ${n.map}；已保存回放 ${Object.keys(n.replays).length} 份`,`歷史登入好禮：${a.active?'開放中，剩 '+a.daysLeft+' 日':'本期未開放'}`,a.active?(a.available?'下一次完成正常營業結算後寄至原版郵箱。':'本期已寄送；請至原版郵箱查看。'):'每 28 天循環一次；每期最多領一次。','所有 AI、回訪及活動時程為本機模擬。'].join('\n'));}catch(e){notify7(e.message);}};section.appendChild(b);panel.appendChild(section);};

  // Recreate the native competition view from the saved, verified replay data.
  // Do not call NetPVPChallenge, YHPVPManager.onStartPVP, decCount or addUserOp.
  let releaseReplayBusy=false;
  function replayPayload1(rec,entry,checked){
    must(rec&&entry?.pvpData&&checked?.consistent&&checked.result,'原版回放資料不完整或分數不同');
    const a=clone8(rec.attacker),b=clone8(rec.defender);
    must(a&&b&&typeof a.name==='string'&&typeof b.name==='string','回放玩家資料不完整');
    return {pvpData:clone8(entry.pvpData),mapId:entry.pvpData.mapId,info:{0:a,1:b},result:clone8(checked.result),score:clone8(checked.scores),win:checked.scores[0]>checked.scores[1],point_add:{add_coin:0,add_score:0,score:[checked.scores[0],checked.scores[1]]}};
  }
  async function preloadReplay1(data){
    const map=ConfigManager.instance.coreConfig.configs.getPVPMapConfig(data.mapId);must(map&&Number.isFinite(+map.sceneId),'原版回放地圖缺失');
    for(const group of ['fuiPvp','fuiView','fuiPvpScene'+map.sceneId]){
      if(YmRes.instance.isGroupLoaded(group))continue;
      let timer;try{await Promise.race([Yield.wrapLoadGroup(group,0,500),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('原版回放素材載入逾時')),20000);})]);must(YmRes.instance.isGroupLoaded(group),'原版回放素材未載入');}finally{if(timer!==undefined)clearTimeout(timer);}
    }
  }
  async function nativeReplay1(rec,entry,owner,modal){
    must(idle10()&&!transferBusy10&&!releaseReplayBusy,'請先完成目前操作');
    releaseReplayBusy=true;let view,main,entered=false;
    try{
      const checked=await b3Replay(entry),data=replayPayload1(rec,entry,checked);
      view=owner?.mStoreView;must(view&&typeof view.setEnterPVP==='function','原版競賽畫面尚未就緒');
      await preloadReplay1(data);modal?.remove();view.setEnterPVP(true);entered=true;
      main=new YHPVPMain(data,ConfigManager.instance.coreConfig);
      await main.uiView.tillClose();
      return checked;
    }finally{
      if(main)try{if(!main.uiView.isClose&&main.uiView.view)main.uiView.closeBack();main.terminal();}catch(e){rememberError10('replay view cleanup',e);}
      if(entered)try{view.setEnterPVP(false);}catch(e){rememberError10('replay store restore',e);}
      releaseReplayBusy=false;
    }
  }
  YHPVPRecordUI.prototype.onClickItem=function(){try{
    const rec=this.mRecordList[this.mList.selectedIndex];if(!rec)return;const s=read(),w=get8(s),entry=b3World(s,w).replays[rec.id];
    const modal=b3Modal('商會戰績・1.0 回放',`${rec.attacker.name} vs ${rec.defender.name}\n原始得分：${rec.point_add.score.join(' : ')}\n${entry?'已保存原版競賽資料。可使用數字驗證，或開啟原版競賽畫面（不發獎）。':'舊戰績或回放已輪替，僅保留摘要。'}\n回放不消耗挑戰次數。`,entry?{title:'驗證原版引擎運算',run:async()=>{const r=await b3Replay(entry);return `回放 ${r.scores[0]} : ${r.scores[1]}；${r.consistent?'與原始戰績一致':'結果不同，保留原紀錄'}；${r.steps} 幀。`;}}:null);
    if(entry){const box=modal.firstElementChild,btn=document.createElement('button');btn.textContent='原版競賽動畫回放';btn.style.cssText='width:100%;padding:10px;margin-top:8px';btn.onclick=async()=>{btn.disabled=true;try{await nativeReplay1(rec,entry,this,modal);}catch(e){notify7('動畫回放未完成：'+(e.message||String(e)));rememberError10('native replay',e);}finally{btn.disabled=false;}};box.insertBefore(btn,box.lastElementChild);}
  }catch(e){notify7(e.message||String(e));}};

  const releaseTransfer1=installTransfer7;
  installTransfer7=function(panel){releaseTransfer1(panel);const b=document.createElement('button');b.textContent='1.8 存檔容量資訊';b.onclick=()=>{try{const s=read(),raw=JSON.stringify(s),wire=Kin10Core.encode(s);b3Modal('1.8 存檔容量',`目前遊戲資料 ${(KinRelease1.bytes(raw)/1048576).toFixed(3)} MiB\n外部 JSON ${(KinRelease1.bytes(wire)/1048576).toFixed(3)} MiB\n${wire.includes('"kin-offline-packed-1"')?'無損壓縮格式（1.0 以上可直接匯入）':'一般 JSON 格式'}\n解壓大小上限 16 MiB、Android 檔案橋接上限 4 MiB。實際可用空間取決於 WebView；不截斷遊戲資料。`);}catch(e){notify7(e.message||String(e));}};panel.appendChild(b);};
  // Release 1.1: restore the actual original first-charge event, independently of rechargeReward.
  // Local-only entitlement. The original goods/clerk/case are applied by YHUserGiftOp.
  const FIRST_GIFT_MAIL11='first-charge-1000-1';
  function firstGiftDefinition11(){
    try{
      const def=rows('eventsDef').find(x=>+x.id===0&&x.type==='recharge'&&x.range==='personal');
      const schedule=rows('eventsGo').find(x=>+x.id===1000&&+x.eventId===0&&+x.active===1);
      const x=rows('eventsConfig').find(x=>+x.eventId===0&&+x.id===1&&x.channels==='all'&&+x.limit===1);
      if(!def||!schedule||!x)return null;
      const c=typeof x.condition==='string'?JSON.parse(x.condition):x.condition,r=typeof x.reward==='string'?JSON.parse(x.reward):x.reward;
      // The archived event is complete. Fail closed if a future config changes its contract.
      if(+c.count!==60||!Array.isArray(r)||r.length!==3||r.map(a=>`${+a.id}:${+a.num}`).sort().join(',')!=='1922:1,5502:1,676:1')return null;
      if(!byId('clerkSPInfo',5502)||!byId('case',676)||!byId('goods',1922)||!YHPropType.isClerk(5502)||!YHPropType.isCase(676)||!YHPropType.isGoods(1922))return null;
      return {id:+x.id,eventId:0,diamond:+c.count,firstGift11:true,reward:r.map(a=>({id:+a.id,num:+a.num}))};
    }catch(e){return null;}
  }
  function firstGiftStatus11(s,q=shopState(s)){
    const def=firstGiftDefinition11(),n=Number(q.recharged)||0,count=Number.isSafeInteger(n)&&n>=0?n:0;
    // Preserve actual historical claims. 5502 has only this original acquisition source.
    const legacy=Number(s.events?.[1000]?.got?.[1])>=1||[...(s.data.clerks||[]),...(s.data.clerksHRMarket||[])].some(c=>+c.id===5502);
    const claimed=q.firstGift11?.claimed===true||legacy;
    return {def,count,claimed,legacy,eligible:!!def&&count>=def.diamond&&!claimed};
  }
  function ensureFirstGift11(s,w){
    const q=shopState(s),st=firstGiftStatus11(s,q);
    if(!st.def)return st;
    if(st.claimed){if(!q.firstGift11?.claimed)q.firstGift11={claimed:true,source:'legacy'};const old=w.mail.find(m=>m.id===FIRST_GIFT_MAIL11);if(old){old.status=1;old.isRead=1;}return st;}
    if(st.eligible){
      // Never discard unclaimed historical mail. If the mailbox is full, the native card is still claimable.
      const added=b3Mail(w,FIRST_GIFT_MAIL11,'首充大禮','累計離線兌換已達 60 鑽石。納美、塗鴉中型倉庫、珍珠奶茶各一份；永久限領一次。商城與郵箱共用領取狀態。',0,st.def.reward);
      if(added)w.mail.find(m=>m.id===FIRST_GIFT_MAIL11).from='奇喵百貨・離線商城';
    }
    return st;
  }
  function claimFirstGift11(s,w,main){
    must(main,'請在正常經營畫面領取');const q=shopState(s),st=firstGiftStatus11(s,q);
    must(st.def,'原版首充設定不完整');must(!st.claimed,'首充大禮已領取');must(st.eligible,'累計兌換尚未達 60 鑽石');
    // Same save commit as the original gift operation. Keep receipt even if mail is later pruned.
    q.firstGift11={claimed:true,source:'offline',at:shopNow()};
    const mail=w.mail.find(m=>m.id===FIRST_GIFT_MAIL11);if(mail){mail.status=1;mail.isRead=1;}
    return st.def.reward.map(x=>({...x}));
  }
  // Original first-charge card, plus ALL previous three cumulative rewards (including 60).
  YHRechargeReward.prototype.refresh=function(){
    const first=firstGiftDefinition11();this.mFirstRewardCom.visible=!!first;if(first)this.mFirstRewardCom.setData(first,1000,this.mStoreView,this.mMallMain);
    this.mActId=-9;this.mActList=rewardRows9().map(x=>({...x,eventId:ActType.add_up_act}));this.mRewardList.numItems=this.mActList.length;this.mTimeTitle.visible=false;this.mTimeText.visible=false;egret.clearTimeout(this.mTineFunKey);
  };
  const oldRewardState11=YHRechargeItem.prototype._syncState;
  YHRechargeItem.prototype._syncState=function(){if(!this.mActConfig?.firstGift11)return oldRewardState11.call(this);const s=read(),st=firstGiftStatus11(s);this.mTypeCtr.selectedIndex=st.claimed?2:st.eligible?1:0;};
  YHRechargeItem.prototype._refresh=function(){if(this.isDisposed)return;const s=read(),q=shopState(s),x=this.mActConfig,st=x.firstGift11?firstGiftStatus11(s,q):null;this.mRechargeCtr.selectedIndex=st?0:1;this.mTip.text=st?'首充大禮：納美・塗鴉中型倉庫・珍珠奶茶':'累計兌換 '+x.diamond+' 鑽石';this.mProcess.setVar('value1',String(st?.claimed?x.diamond:Math.min(q.recharged,x.diamond))).setVar('value2',String(x.diamond)).flushVars();this.mRewardList.numItems=x.reward.length;};
  YHRechargeItem.prototype._receive=async function(){return nativeRedeem9({type:this.mActConfig.firstGift11?'firstGift11':'claim',id:this.mActConfig.id},this.mMallMain);};
  const oldCanReceive11=GameActivityManager.prototype.haveCanReceive;
  GameActivityManager.prototype.haveCanReceive=function(){try{const s=read();if(s?.data&&firstGiftStatus11(s).eligible)return true;}catch(_){}return oldCanReceive11.call(this);};

  // 1.3: foreground-only, headless consecutive original-engine settlements.
  // All new-day charges, replenishment and settlement data commit together.
  const auto13Commands=new WeakSet();
  const AUTO13_BACKUP='kin.offline.auto13.before';
  let auto13Busy=false,auto13Preparing=false,auto13Stop=false,auto13InFlight=0;
  const auto13Yield=()=>new Promise(resolve=>setTimeout(resolve,0));
  function auto13Completed(s){const p=KinBeta1.phase(s);return p.active?p.day:p.day+1;}
  function auto13Points(s){const copy=clone8(s);KinBeta1.pointRecovery(copy,shopNow(),gc().pointRestoreOffset,capFor(shopState(copy)));return copy.point;}
  function auto13Target(s,target){must(Number.isSafeInteger(target)&&target>=1&&target<=1000000&&target>auto13Completed(s),'請輸入大於已結算天數的整數目標（最多 1,000,000 天）');return target;}
  function auto13Plan(s){
    const ops=clone8(s.userOps),open=gc().openStoreTime;
    if(s.tTime>open||ops.some(o=>o.type===YHUserOpType.REPLENISHMENT))return null;
    // Reproduce pre-opening game state after existing player operations. Do not
    // infer prices from static tables or overwrite an existing replenishment.
    for(const o of ops)if(o.uid==='kin-welfare-mail-'+FIRST_GIFT_MAIL11&&o.gameTime===NetLocalHandler.SEVER_ADD_OP_TIME)o.gameTime=Math.max(0,s.tTime);
    const game=YHStoreGame.create(YHUserInfo.create(clone8(s.data)),ConfigManager.instance.coreConfig);
    game.setUserOpLists(ops);game.updateToTargetTime(open);
    const pr=game.dataProxyMgr;pr.refreshProxy();
    must(!game.isFinish()&&!pr.checkBroke(),'店鋪已破產或原版開店狀態異常，請手動處理');
    const rh={getGoodsName:id=>String(id)},goods=pr.getCopiedOnSoldGoods(),off=pr.getCopiedOffSoldGoods();
    const active=Object.values(goods).filter(Boolean).map(g=>new YHGoodItemInfo(rh,pr,g,pr.getBoxByGood(g.id)));
    const inactive=Object.values(off).filter(Boolean).map(g=>new YHGoodItemInfo(rh,pr,g,pr.getBoxByGood(g.id)));
    const all=[...active,...inactive];
    const items=all.map(g=>({id:g.id,name:g.name,stock:g.haveNum,past:g.pastNum,cost:g.cost,pop:g.pop,basePop:g.goodsConfig.pop,supplier:g.goodsConfig.supplier,active:active.includes(g)}));
    const existing=all.reduce((n,g)=>n+Math.max(0,g.haveNum),0),cash=pr.getWalletPropNum(PropIds.bill);
    const lim={truck:pr.truckProxy.getTruckCapacity(),storage:pr.maxStock,existing:Math.max(existing,pr.curStock),cash:Math.max(0,cash),supplier:{}};
    for(const id of new Set(items.map(g=>g.supplier))){const c=pr.configMgr.getNpcConfig(id);if(c?.type===YHNpcType.GOODS_SUPPLIER&&!Tools.isNull(c.festival)&&!Tools.isNull(c.args)&&Number.isFinite(+c.args)){const sold=Number(pr.suppliers[id]?.getAllSales()||0),held=items.filter(g=>g.supplier===id).reduce((n,g)=>n+g.stock,0);lim.supplier[id]=Math.max(0,Math.floor(+c.args-sold-held));}}
    const plan=Kin11Core.plan(items,lim,Kin11Core.history(s));
    const fake={mOnSoldGoods:{0:active},mOffSoldGoods:inactive,mProxyMgr:pr,mBillNum:cash,mCurFloorId:0,mFakeBillCount:0,_refreshView:YHReplenishUI.prototype._refreshView,checkSupplierLimitCount:YHReplenishWindowUI.prototype.checkSupplierLimitCount,_checkFestivalInitNum:YHReplenishWindowUI.prototype._checkFestivalInitNum,checkFestivalLimitCount:YHReplenishWindowUI.prototype.checkFestivalLimitCount,_calSupplierGoodsNum:YHReplenishWindowUI.prototype._calSupplierGoodsNum};
    const additions=new Map(plan.rows.map(r=>[r.id,r.add]));for(const g of all)g.addNum=additions.get(g.id)||0;
    fake._refreshView(true);
    // Existing overstock or negative cash is allowed to sell down, but no extra
    // stock is ordered. Never auto-return, borrow, upgrade, hire or spend gems.
    must(fake.mAddNum===plan.units&&plan.units<=lim.truck&&plan.cost<=Math.max(0,cash)&&(plan.units===0||fake.mHaveNum<=lim.storage&&fake.mSubplusNum>=0),'原版進貨容量或資金驗證失敗');
    if(plan.units>0)must(fake.checkSupplierLimitCount(),'原版供應商限購檢查未通過');
    const op=new YHUserReplenishment();op.stockGoods=plan.rows.filter(r=>r.add>0).map(r=>PropInfo.create(r.id,r.add));op.returnGoods=[];op.addNun=plan.units;op.tTime=open;op.gameTime=game.dayTime;
    op.order=ops.reduce((n,o)=>Math.max(n,Number.isSafeInteger(o.order)?o.order+1:0),0);op.uid='kin-auto13-restock-'+s.data.dayCount;
    return {op:YHUserOp.ToNetData(op),units:plan.units,cost:plan.cost};
  }
  async function auto13Step(){
    const s=read();must(s?.data,'存檔尚未就緒');const p=KinBeta1.phase(s);
    if(!p.active){KinBeta1.checkStart(s);if(auto13Points(s)<12)return {stop:'經營點不足（每個新營業日需 12 點）'};}
    const cmd=new NetCommand(NetDayEnd.cmd,{guideRecord:s.guideRecord,redDots:s.redDots});cmd.isWaitShow=false;
    auto13Commands.add(cmd);
    // Reuse the existing verified settlement lifecycle, but do not dispatch its
    // response into the frozen live scene. Reload after the batch instead.
    const handler={_onNetFinish:()=>{}};
    await dayLifecycleB1(handler,cmd);
    if(cmd.result?.ret!==0)throw Error(cmd.result?.msg||'原版結算未成功');
    const after=read();must(after.tTime===-1&&+after.data.dayCount===(p.active?p.day:p.day+1)&&KinBeta1.phase(after).settled,'結算結果驗證失敗');
    return {day:+after.data.dayCount+1,profit:after.financials[after.data.dayCount]?.netProfit??null,cash:after.data.wallet.mCurrencyMap[101],points:after.point};
  }
  async function auto13Run(target,{progress=()=>{},backup=true,yieldDay=auto13Yield}={}){
    must(!auto13Busy,'已在連續模擬');const start=read();auto13Target(start,target);
    auto13Busy=true;auto13Stop=false;let count=0,last=null,reason='已完成目標',backupWarning='';
    try{
      if(backup){
        const text=Kin10Core.encode(start);verifySave10(text);
        // Dedicated pre-run backup is not overwritten by routine history rotation.
        verifiedWrite10(AUTO13_BACKUP,text);
        try{await Promise.race([takeHistory10('連續模擬前',start),new Promise((_,reject)=>setTimeout(()=>reject(Error('歷史備份逾時')),2000))]);}catch(e){backupWarning='歷史快照未建立；獨立模擬前 JSON 已校驗。';rememberError10('auto13 history',e);}
      }
      while(auto13Completed(read())<target){
        if(auto13Stop||document.hidden){reason=auto13Stop?'已手動停止':'已切至背景，停止模擬';break;}
        const result=await auto13Step();if(result.stop){reason=result.stop;break;}
        count++;last=result;progress({...result,count,target,backupWarning});
        // Let the WebView deliver the stop/visibility event between complete days.
        await yieldDay();
      }
    }catch(e){reason='模擬已安全停止：'+(e.message||String(e));rememberError10('auto13',e);}
    finally{auto13Busy=false;scheduleHistory10();scheduleExternalB2();}
    return {count,day:auto13Completed(read()),target,reason,last,backupWarning};
  }
  function auto13StopNow(){auto13Stop=true;}
  // Native game automatically charges the next day on login. For the exact
  // end-of-target state use its original closed-store screen once per session.
  const auto13OpenRestock=GameSession.prototype._openRestockView;
  GameSession.prototype._openRestockView=function(){
    const s=read(),p=s?.data&&KinBeta1.phase(s);
    if(p&&!p.active&&p.settled&&s.kinAssist?.auto13?.holdDay===p.day&&!this.kinAuto13HoldShown){this.kinAuto13HoldShown=true;this.mTodayGame=new YHStoreMain(this.mUserInfo.clone(),null,YHConstant.TTIME_STOP_RUNNING);return Promise.resolve();}
    return auto13OpenRestock.apply(this,arguments);
  };
  // Track native requests and reject unexpected background mutations while the
  // detached simulation owns the archive. The live scene is reloaded on exit.
  const auto13Send=NetLocalHandler.prototype.sendAsync;
  NetLocalHandler.prototype.sendAsync=async function(cmd){
    if(auto13Busy){try{denied7(this,cmd,'連續模擬中，請先停止',true);}finally{cmd.finishNow();}return;}
    auto13InFlight++;try{return await auto13Send.apply(this,arguments);}finally{auto13InFlight--;}
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&auto13Busy)auto13StopNow();});
  function openAuto13(){
    if(auto13Busy||auto13Preparing||document.getElementById('kin-auto13-modal'))return;
    const s=read();if(!s?.data)return notify7('存檔尚未就緒');
    const wrap=document.createElement('div');wrap.id='kin-auto13-modal';wrap.style.cssText='position:fixed;inset:0;z-index:2147483646;background:#000b;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;touch-action:none';
    const box=document.createElement('div');box.style.cssText='width:100%;max-width:460px;max-height:90%;overflow:auto;background:#fff7e7;color:#3e2e20;border:2px solid #b79b72;border-radius:12px;padding:18px;box-sizing:border-box;font:15px sans-serif;line-height:1.5;touch-action:pan-y';
    const title=document.createElement('h2');title.textContent='精確模擬快進';title.style.marginTop='0';
    const info=document.createElement('p');info.textContent='已完成第 '+auto13Completed(s)+' 天。輸入遊戲畫面顯示的天數（結算該日後停止）。沿用原版營業、事件與智慧進貨。快進時自動晉升符合原版條件的員工，薪資不足時加到可接受的最低金額；不會降薪。若員工仍將離職，本日不提交並停止。';
    const label=document.createElement('label');label.textContent='目標天數';const input=document.createElement('input');input.type='number';input.inputMode='numeric';input.min=String(auto13Completed(s)+1);input.max='1000000';input.step='1';input.value=String(auto13Completed(s)+1);input.style.cssText='display:block;width:100%;font-size:20px;padding:8px;box-sizing:border-box';label.appendChild(input);
    const estimate=document.createElement('p'),status=document.createElement('p');status.style.whiteSpace='pre-wrap';status.setAttribute('aria-live','polite');
    function estimateNow(){try{const a=read(),target=auto13Target(a,Number(input.value)),p=KinBeta1.phase(a),days=target-auto13Completed(a),cost=12*(days-(p.active?1:0)),pts=auto13Points(a);estimate.textContent='需結算 '+days+' 天／新增營業日需 '+cost+' 經營點；目前約 '+pts+' 點。'+(cost>pts?' 點數不足時會提前停止。':'');}catch(e){estimate.textContent=e.message;}}
    input.addEventListener('input',estimateNow);estimateNow();
    const bar=document.createElement('progress');bar.max=1;bar.value=0;bar.style.cssText='width:100%;height:20px;display:none';
    const go=document.createElement('button'),stop=document.createElement('button'),close=document.createElement('button');go.textContent='開始快進';stop.textContent='完成本日後停止';close.textContent='關閉';stop.disabled=true;
    for(const b of [go,stop,close])b.style.cssText='margin:6px 6px 0 0;padding:10px;font-size:15px';
    close.onclick=()=>{if(!auto13Preparing&&!auto13Busy)wrap.remove();};stop.onclick=()=>{auto13StopNow();stop.disabled=true;status.textContent+='\n停止要求已收到，保留已完成結算。';};
    go.onclick=async()=>{
      if(auto13Busy||auto13Preparing)return;let main=null,wasWait=false,locked=false,ran=false;
      try{
        const current=read(),target=auto13Target(current,Number(input.value));
        must(idle10()&&!transferBusy10&&!extB2.job&&!extB2.selecting&&!pendingHistory10&&auto13InFlight===0&&!document.hidden,'請先完成正在處理的遊戲或備份操作');
        const gm=GameManager.getInstance();main=gm.session?.mTodayGame;
        must(gm.state===GameMode.normal&&main instanceof YHStoreMain&&main.storeView?.isInit()&&!main.isChase&&(main.isStopRunning||(!main.isEnd()&&!main.game.isFinish()))&&!main.mSendOpCommand&&!main.mWaitUI&&!main.mSendOpQueue?.length,'請在一般營業或進貨畫面開啟，並等待目前操作完成');
        auto13Preparing=true;transferBusy10=true;locked=true;go.disabled=true;input.disabled=true;close.disabled=true;status.textContent='正在同步目前操作並建立模擬前備份…';
        wasWait=main.mIsWait;main.setWait(true);
        if(!main.isEnd())await main.addUserOp(null);
        must(!main.mSendOpCommand&&!main.mSendOpQueue?.length&&!document.hidden,'原版操作尚未同步或已切至背景');
        const initial=auto13Completed(read());bar.max=target-initial;bar.value=0;bar.style.display='block';stop.disabled=false;ran=true;
        const result=await auto13Run(target,{progress:r=>{bar.value=r.count;status.textContent='已完成第 '+r.day+' / '+target+' 天\n本日淨利：'+(r.profit??'—')+'　鈔票：'+r.cash+'\n剩餘經營點：'+r.points+(r.backupWarning?'\n'+r.backupWarning:'');}});
        status.textContent=result.reason+'\n已結算至第 '+result.day+' 天（本次 '+result.count+' 天）'+(result.last?'\n目前鈔票：'+result.last.cash+'　剩餘經營點：'+result.last.points:'')+(result.backupWarning?'\n'+result.backupWarning:'');
        // Do not unpause a stale main. A real reload rehydrates native data.
        go.style.display='none';stop.style.display='none';close.textContent='返回遊戲（重新載入）';close.onclick=()=>location.reload();
      }catch(e){status.textContent=e.message||String(e);if(ran){close.textContent='返回遊戲（重新載入）';close.onclick=()=>location.reload();go.style.display='none';}}
      finally{if(locked){auto13Preparing=false;transferBusy10=false;if(!ran&&main){main.setWait(wasWait);main.resetTime();}close.disabled=false;stop.disabled=true;if(!ran){go.disabled=false;input.disabled=false;}}}
    };
    box.append(title,info,label,estimate,bar,status,go,stop,close);wrap.appendChild(box);document.body.appendChild(wrap);
  }
  const auto13Transfer=installTransfer7;
  installTransfer7=function(panel){
    auto13Transfer(panel);const section=document.createElement('div');section.style.cssText='margin:12px 0;border-top:1px solid #b79b72;padding-top:10px;display:grid;gap:8px';
    const title=document.createElement('b');title.textContent='精確模擬快進（1.3）';const start=document.createElement('button');start.textContent='快進到指定天數';start.style.padding='10px';start.onclick=openAuto13;
    const note=document.createElement('small');note.textContent='不播放營業動畫；保留正常經營點消耗。若員工將因心情過低離職，該日不提交並停止。模擬前存檔可從「存檔與診斷」匯出。';
    section.append(title,start,note);panel.insertBefore(section,panel.children[1]||null);
  };
  window.KinAuto13=Object.freeze({open:openAuto13,get busy(){return auto13Busy;}});

  // Keep the original resource-store card reusable when its reward becomes available.
  const resourceGiftRefresh14=YHMallPropItem.prototype.giftRefresh;
  YHMallPropItem.prototype.giftRefresh=function(owner,id){
    const result=resourceGiftRefresh14.call(this,owner,id);
    this.touchable=!!(this.isReward&&this.mTypeCtrl.selectedIndex===MallPropType.free);
    return result;
  };
  // The local reward service has already synchronized the durable daily counter.
  // The original callback increments a second time, so refresh from the save instead.
  YHMallPropUI.prototype._netHandler=function(result){
    if(!result||result.ret!==0){notify7(result?.msg||'領取未完成，請稍後再試');return;}
    syncWelfare(read());
    GameManager.getInstance().session.setServerPoint(result);
    if(!GameManager.getInstance().isRunning()){
      this._initProp();
      this.mStoreView.redDotHandler.clickTarget(61);
      FloatingManager.instance.addFloating(this.mStoreView.lanConfigMgr.getLanguageText('on_gift_get'));
      return;
    }
    this.mStoreView.addUserOp(null,YmFun.c(this).fun(this._initProp));
    this.mStoreView.redDotHandler.clickTarget(61);
  };

  // A one-time manual correction. The legacy save does not identify which days
  // were played offline, so the player supplies the number instead of guessing.
  const POINT_ADJUST15_BACKUP='kin.offline.point-adjust15.before';
  function pointAdjust15Current(save){
    const copy=clone8(save);
    KinBeta1.pointRecovery(copy,shopNow(),gc().pointRestoreOffset,capFor(copy.kinAssist?.shop));
    return copy;
  }
  function pointAdjust15(count){
    must(Number.isSafeInteger(count)&&count>0&&count<=Math.floor(Number.MAX_SAFE_INTEGER/2),'請輸入有效的離線營業次數');
    must(idle10()&&!transferBusy10&&!extB2.job&&!extB2.selecting&&!pendingHistory10&&auto13InFlight===0,'請先完成其他遊戲或備份操作');
    const raw=egret.localStorage.getItem('local'),s=verifySave10(raw);
    must(!s.kinAssist?.pointAdjust15,'此存檔已執行過一次性追扣');
    const deduction=count*2,current=pointAdjust15Current(s),nextPoint=current.point-deduction;
    must(Number.isSafeInteger(s.point)&&Number.isSafeInteger(nextPoint),'經營點超出安全範圍');
    const backup=Kin10Core.encode(s);verifySave10(backup);
    verifiedWrite10(POINT_ADJUST15_BACKUP,backup);
    must(egret.localStorage.getItem('local')===raw,'存檔已變更，請重新計算');
    s.kinAssist=s.kinAssist||{};
    s.point=nextPoint;
    s.lastPointRestore=current.lastPointRestore;
    s.kinAssist.pointAdjust15={v:1,count,deducted:deduction,day:+s.data.dayCount,at:Date.now()};
    const next=JSON.stringify(s);verifySave10(next);
    try{verifiedWrite10('local',next);}
    catch(e){try{if(egret.localStorage.getItem('local')!==raw)verifiedWrite10('local',raw);}catch(_){throw Error('寫入及回復失敗，請使用追扣前備份');}throw e;}
    return {count,deducted:deduction,point:nextPoint};
  }
  const transferBeforePoint15=installTransfer7;
  installTransfer7=function(panel){
    transferBeforePoint15(panel);
    const section=document.createElement('div');section.style.cssText='margin-top:12px;border-top:1px solid #b79b72;padding-top:8px;display:grid;gap:7px';
    const title=document.createElement('b');title.textContent='一次性補扣經營點';
    const note=document.createElement('small');note.textContent='舊存檔沒有記錄離線營業次數。請填寫確定應補扣的次數，每次扣 2 點，可成為負數。每份存檔只能執行一次，請先匯出目前存檔。補扣前備份可在「存檔與診斷」匯出。';
    const input=document.createElement('input');input.type='number';input.min='1';input.step='1';input.inputMode='numeric';input.placeholder='離線營業次數';
    const button=document.createElement('button');button.textContent='執行一次性補扣';
    const status=document.createElement('div');status.style.cssText='white-space:pre-wrap';
    button.onclick=()=>{try{
      const text=String(input.value).trim();must(/^[1-9]\d*$/.test(text),'請輸入有效的離線營業次數');const count=Number(text);
      const s=read();must(s?.data,'存檔尚未就緒');must(!s.kinAssist?.pointAdjust15,'此存檔已執行過一次性追扣');
      const current=pointAdjust15Current(s).point;
      must(Number.isSafeInteger(count)&&count<=Math.floor(Number.MAX_SAFE_INTEGER/2)&&Number.isSafeInteger(current-count*2),'次數或點數超出安全範圍');
      if(!confirm('補扣 '+count+' 次 × 2 點，共 '+(count*2)+' 點。\n目前約 '+current+' 點，補扣後約 '+(current-count*2)+' 點。\n同一存檔只能執行一次，請確認次數。'))return;
      const r=pointAdjust15(count);status.textContent='已補扣 '+r.deducted+' 點，目前 '+r.point+' 點。請匯出更新後存檔，再重新載入遊戲。';
      button.disabled=true;input.disabled=true;GameManager.getInstance().session?.setServerPoint?.({point:r.point,lastPointRestore:read().lastPointRestore});
    }catch(e){status.textContent=e.message||String(e);}};
    section.append(title,note,input,button,status);panel.appendChild(section);
  };

  // The old daily ledger only keeps the current UTC day's claims. This is a
  // player-confirmed estimate, never a claim that old eligibility is known.
  const POINT_MAKEUP16_BACKUP='kin.offline.point-makeup16.before';
  function pointMakeup16PerSlot(){
    const a=welfareCfg().getDailyConfig(1),b=welfareCfg().getDailyConfig(2);
    must(a&&b&&+a.propId===104&&+b.propId===104&&+a.times_per_day===1&&+b.times_per_day===1&&Number.isSafeInteger(+a.num)&&+a.num>0&&+a.num===+b.num,'原版時段獎勵設定不完整');
    return +a.num;
  }
  function pointMakeup16Estimate(save){
    const start=save?.kinAssist?.welfare?.createdDay,today=day();
    if(!Number.isSafeInteger(start)||start<0||start>today)return null;
    const days=today-start,slots=days*2,perSlot=pointMakeup16PerSlot(),points=slots*perSlot;
    if(!Number.isSafeInteger(slots)||!Number.isSafeInteger(points))return null;
    return {startDay:start,endDay:today,days,slots,perSlot,points};
  }
  function pointMakeup16(slots){
    const perSlot=pointMakeup16PerSlot();
    must(Number.isSafeInteger(slots)&&slots>0&&slots<=Math.floor(Number.MAX_SAFE_INTEGER/perSlot),'請輸入有效的補發時段次數');
    must(idle10()&&!transferBusy10&&!extB2.job&&!extB2.selecting&&!pendingHistory10&&auto13InFlight===0,'請先完成其他遊戲或備份操作');
    const raw=egret.localStorage.getItem('local'),s=verifySave10(raw);
    must(!s.kinAssist?.pointMakeup16,'此存檔已執行過一次性補發');
    const current=pointAdjust15Current(s),granted=slots*perSlot,nextPoint=current.point+granted;
    must(Number.isFinite(nextPoint)&&Math.abs(nextPoint)<=Number.MAX_SAFE_INTEGER,'經營點超出安全範圍');
    const backup=Kin10Core.encode(s);verifySave10(backup);verifiedWrite10(POINT_MAKEUP16_BACKUP,backup);
    must(egret.localStorage.getItem('local')===raw,'存檔已變更，請重新計算');
    s.kinAssist=s.kinAssist||{};s.point=nextPoint;s.lastPointRestore=current.lastPointRestore;
    s.kinAssist.pointMakeup16={v:1,slots,perSlot,granted,at:Date.now(),basis:'player-confirmed-estimate',policy:'full-credit-may-exceed-cap'};
    const next=JSON.stringify(s);verifySave10(next);
    try{verifiedWrite10('local',next);}
    catch(e){try{if(egret.localStorage.getItem('local')!==raw)verifiedWrite10('local',raw);}catch(_){throw Error('寫入及回復失敗，請使用補發前備份');}throw e;}
    return {slots,perSlot,granted,point:nextPoint};
  }
  const transferBeforeMakeup16=installTransfer7;
  installTransfer7=function(panel){
    transferBeforeMakeup16(panel);
    const section=document.createElement('div');section.style.cssText='margin-top:12px;border-top:1px solid #b79b72;padding-top:8px;display:grid;gap:7px';
    const title=document.createElement('b');title.textContent='一次性補發經營點';
    const detail=document.createElement('div');detail.style.cssText='white-space:pre-wrap';
    const input=document.createElement('input');input.type='number';input.min='1';input.step='1';input.inputMode='numeric';input.placeholder='要補發的時段次數';
    const button=document.createElement('button');button.textContent='確認補發經營點';
    const status=document.createElement('div');status.style.cssText='white-space:pre-wrap';
    try{
      const s=read();must(s?.data,'存檔尚未就緒');const estimate=pointMakeup16Estimate(s);
      const shownDay=Math.max(0,+s.data.dayCount+1);
      if(estimate){
        const startDate=new Date(estimate.startDay*86400000).toISOString().slice(0,10);
        detail.textContent='目前遊戲顯示第 '+shownDay+' 天；福利記錄起始 UTC 日期：'+startDate+'。\n至本 UTC 日之前約 '+estimate.days+' 個日期；按每天兩個時段估算 '+estimate.slots+' 次、'+estimate.points+' 點。\n這是粗估：舊檔沒有歷日領取、進入時段或當時點數上限紀錄，實際可領金額無法還原。遊戲天數也不等於現實天數。請自行調整時段次數。';
        if(estimate.slots>0)input.value=String(estimate.slots);
      }else detail.textContent='目前遊戲顯示第 '+shownDay+' 天；存檔沒有可用的福利起始日期，無法估算。請自行輸入要補發的時段次數。';
      if(s.kinAssist?.pointMakeup16){button.disabled=true;input.disabled=true;status.textContent='此存檔已執行過一次性補發。';}
    }catch(e){detail.textContent=e.message||String(e);}
    const note=document.createElement('small');note.textContent='每個時段 40 點，補發全額可能超過平時點數上限；與 1.5 的一次性補扣分開。每份存檔只能補發一次。執行前請先匯出目前 JSON，補發前備份可在「存檔與診斷」匯出。';
    button.onclick=()=>{try{
      const text=String(input.value).trim();must(/^[1-9]\d*$/.test(text),'請輸入有效的補發時段次數');const slots=Number(text),perSlot=pointMakeup16PerSlot();
      const s=read();must(s?.data,'存檔尚未就緒');must(!s.kinAssist?.pointMakeup16,'此存檔已執行過一次性補發');
      const current=pointAdjust15Current(s).point,granted=slots*perSlot;
      must(Number.isSafeInteger(slots)&&Number.isSafeInteger(granted)&&Number.isFinite(current+granted)&&Math.abs(current+granted)<=Number.MAX_SAFE_INTEGER,'次數或點數超出安全範圍');
      if(!confirm('補發 '+slots+' 個時段 × '+perSlot+' 點，共 '+granted+' 點。\n目前約 '+current+' 點，補發後約 '+(current+granted)+' 點。\n舊檔沒有完整漏領紀錄，請自行確認估算次數；同一存檔只能補發一次。'))return;
      const r=pointMakeup16(slots);status.textContent='已補發 '+r.granted+' 點，目前 '+r.point+' 點。請匯出更新後存檔。';button.disabled=true;input.disabled=true;
      GameManager.getInstance().session?.setServerPoint?.({point:r.point,lastPointRestore:read().lastPointRestore});
    }catch(e){status.textContent=e.message||String(e);}};
    section.append(title,detail,note,input,button,status);panel.appendChild(section);
  };

  // Use the original salary range lookup to find the smallest whole-number
  // salary with a nonnegative salary-mood effect. The original salary UI only
  // permits raises, so an already acceptable salary is never reduced.
  function auto17SalaryRaise(clerk){
    const info=clerk.clerkInfo,config=clerk.store.YHConfigs;
    const salary=Math.round(Number(info.salary)),expected=Number(info.targetSalary)+Number(info.extraTargetSalary||0);
    must(Number.isSafeInteger(salary)&&salary>=0&&Number.isFinite(expected)&&expected>=0,'員工薪資資料異常，請手動檢查');
    const mood=amount=>{
      const range=config.getLvRange(YHLvRangeType.SALARY_EXPECT_LV,amount/expected);
      must(range&&Number.isFinite(+range.value2),'無法讀取原版薪資心情設定');
      return +range.value2;
    };
    if(mood(salary)>=0)return 0;
    must(expected>0,'員工期望薪資異常，請手動檢查');
    let lo=salary,hi=Math.max(salary+1,Math.ceil(expected));
    must(Number.isSafeInteger(hi)&&mood(hi)>=0,'無法計算可接受的員工薪資');
    while(lo+1<hi){const mid=lo+Math.floor((hi-lo)/2);if(mood(mid)>=0)hi=mid;else lo=mid;}
    return hi-salary;
  }

  // A detached preview schedules the same original user operations that a
  // player could issue. The actual settlement replays the complete operation
  // list with the unchanged engine; a mismatch or departure refuses the day.
  function auto17PlanSettlement(logic,ops,data,notBefore){
    const clerkProto=YHClerk.prototype,promoteProto=YHPromoteClerkHandler.prototype,salaryProto=YHChangeSalaryHandler.prototype;
    const oldRun=clerkProto._doClerkRun,oldCheck=clerkProto._doClerkPromote,oldPromote=promoteProto._executeImpl,oldSalary=salaryProto._executeImpl;
    must([oldRun,oldCheck,oldPromote,oldSalary].every(x=>typeof x==='function'),'無法啟用快進員工管理');
    const generated=[],departures=new Set(),promoting=new Set(),raising=new Set();
    const manualPromotion=new Map();
    for(const op of ops)if(op.type===YHUserOpType.PROMOTE_CLERK)manualPromotion.set(op.clerkId,(manualPromotion.get(op.clerkId)||0)+1);
    const manualSalary=new Set(ops.filter(o=>o.type===YHUserOpType.CHANGE_SALARY_CLERK).map(o=>o.clerkId));
    const existingUids=new Set(ops.map(o=>o.uid).filter(x=>x!=null));
    let order=ops.reduce((n,o)=>Math.max(n,Number.isSafeInteger(o.order)?o.order+1:0),0),serial=0;
    const eligible=c=>!c.mIsHelp&&c.store.dataProxyMgr.getClerkState(c.id)<10;
    function enqueue(c,op){
      const list=c.store.turnInfo.userOps,step=Number(YHGameConfig.getInstance().logicInterval);
      must(list&&Number.isFinite(step)&&step>0&&Number.isSafeInteger(order),'無法排入原版員工操作');
      op.clerkId=c.id;op.order=order++;
      op.gameTime=Math.max(Number(notBefore)||0,c.store.dayTime+step);
      while(list.toUserOps().some(x=>x.type===op.type&&x.gameTime===op.gameTime&&(x.order==null||x.order===op.order)))op.gameTime+=step;
      do{op.uid='kin-auto17-'+data.dayCount+'-'+(++serial);}while(existingUids.has(op.uid));
      existingUids.add(op.uid);c.store.addUserOp(op);
      must(list.toUserOps().includes(op),'原版員工操作排程失敗');
      generated.push(YHUserOp.ToNetData(op));
    }
    function salary(c){
      if(!c||!eligible(c)||manualSalary.has(c.id)||manualPromotion.has(c.id)||promoting.has(c.id)||raising.has(c.id))return;
      const amount=auto17SalaryRaise(c);if(amount<=0)return;
      const op=new YHUserChangeSalaryOp();op.addSalary=amount;raising.add(c.id);enqueue(c,op);
    }
    clerkProto._doClerkRun=function(){const before=this.clerkInfo.state,result=oldRun.apply(this,arguments);if(before!==ClerkWorkState.FIRE&&this.clerkInfo.state===ClerkWorkState.FIRE)departures.add(this.id);return result;};
    clerkProto._doClerkPromote=function(){
      const result=oldCheck.apply(this,arguments);
      if(eligible(this)){
        if(this.proxy.isCouldUpgrade()){
          if(!manualPromotion.has(this.id)&&!promoting.has(this.id)){
            const op=new YHUserPromoteClerkOp();promoting.add(this.id);enqueue(this,op);
          }
        }else salary(this);
      }
      return result;
    };
    promoteProto._executeImpl=function(){
      const id=this.mOp.clerkId,clerk=this.mStore.clerkMgr.getClerkById(id);
      if(promoting.has(id))must(clerk&&eligible(clerk)&&clerk.proxy.isCouldUpgrade(),'員工狀態已改變，無法依原版條件晉升');
      const result=oldPromote.apply(this,arguments);
      if(promoting.has(id)){must(result===true,'自動晉升未成功，請手動檢查員工');promoting.delete(id);}
      const waiting=manualPromotion.get(id)||0;
      if(waiting>1)manualPromotion.set(id,waiting-1);else if(waiting===1)manualPromotion.delete(id);
      if(result===true)salary(this.mStore.clerkMgr.getClerkById(id));return result;
    };
    salaryProto._executeImpl=function(){
      const id=this.mOp.clerkId,clerk=this.mStore.clerkMgr.getClerkById(id);
      if(raising.has(id))must(clerk&&eligible(clerk),'員工狀態已改變，無法依原版條件加薪');
      const result=oldSalary.apply(this,arguments);
      if(raising.has(id)){must(result===true,'自動加薪未成功，請手動檢查員工');raising.delete(id);salary(this.mStore.clerkMgr.getClerkById(id));}
      return result;
    };
    try{
      const preview=settleWithAnalyticsB2(logic,clone8(ops),clone8(data));
      must(departures.size===0,'有 '+departures.size+' 名員工將因心情過低離職，該日未提交；請先檢查員工心情');
      KinBeta1.checkResult(preview.r,+data.dayCount);
      return {preview,generated};
    }finally{
      clerkProto._doClerkRun=oldRun;clerkProto._doClerkPromote=oldCheck;
      promoteProto._executeImpl=oldPromote;salaryProto._executeImpl=oldSalary;
    }
  }
  function auto17GuardedSettlement(logic,ops,data,notBefore){
    const planned=auto17PlanSettlement(logic,ops,data,notBefore);
    if(!planned.generated.length)return planned.preview;
    const proto=YHClerk.prototype,original=proto._doClerkRun,departures=new Set();
    proto._doClerkRun=function(){const before=this.clerkInfo.state,result=original.apply(this,arguments);if(before!==ClerkWorkState.FIRE&&this.clerkInfo.state===ClerkWorkState.FIRE)departures.add(this.id);return result;};
    try{
      const replay=settleWithAnalyticsB2(logic,clone8(ops).concat(clone8(planned.generated)),clone8(data));
      must(departures.size===0,'原版重播發現員工將離職，該日未提交');
      KinBeta1.checkResult(replay.r,+data.dayCount);
      // Class tags differ for an operation constructed live versus one read
      // back through the engine's base-op deserializer; they are not game data.
      const gameData=(key,value)=>key==='__class__'||key==='__types__'?undefined:value;
      const same=(a,b)=>{
        if(a===b)return true;
        if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
        const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.prototype.hasOwnProperty.call(b,k)&&same(a[k],b[k]));
      };
      must(same(JSON.parse(JSON.stringify(planned.preview.r,gameData)),JSON.parse(JSON.stringify(replay.r,gameData))),'員工操作重播結果不一致，該日未提交');
      return replay;
    }finally{proto._doClerkRun=original;}
  }

  // 1.8: the stock HUD asks for the online-gift countdown several times per rendered frame.
  // Parse the save once per change instead of once per call; the countdown itself stays live.
  const ONLINE_RECHECK18=1000;
  const online18={rev:0,seen:-1,checked:0,raw:null,day:NaN,slot:NaN,value:null};
  for(const name of ['setItem','removeItem']){
    const original=egret.localStorage[name];
    egret.localStorage[name]=function(key){try{return original.apply(this,arguments);}finally{if(key==='local')online18.rev++;}};
  }
  function onlineState18(){
    const c=online18,at=Date.now(),d=day(),slot=slot8();
    if(c.seen===c.rev&&c.day===d&&c.slot===slot&&at>=c.checked&&at-c.checked<ONLINE_RECHECK18)return c.value;
    // Recheck the stored text periodically so a write that bypassed the wrapper cannot leave a stale value.
    const rev=c.rev,raw=egret.localStorage.getItem('local');
    if(c.seen<0||c.raw!==raw||c.day!==d||c.slot!==slot){
      c.seen=-1;const s=JSON.parse(raw),w=s?get8(s):null;
      c.value=w?{online:w.online,claims:w.onlineClaims}:null;c.raw=raw;c.day=d;c.slot=slot;
    }
    c.seen=rev;c.checked=at;return c.value;
  }
  YHOnlineGiftMananger.prototype.getOnlineLeftTime=function(){const w=onlineState18();if(!w)return null;return w.claims>=4?null:Math.max(0,(w.claims+1)*300-w.online-(document.hidden?0:Math.max(0,Math.min(10,Math.floor((Date.now()-onlineTick8)/1000)))));};
  // Stock Egret issues one draw call per colour-filtered quad (tinted nine-slices, progress bars, greyed icons).
  // Consecutive quads with the same texture and equal colour uniforms can share a call: the vertices, shader,
  // uniforms and order stay identical, so the pixels do too. Blur, glow and custom filters keep the stock path.
  const sameFields18=(a,b)=>{if(a===b)return true;if(!a||!b)return false;for(const k in a)if(a[k]!==b[k])return false;for(const k in b)if(!(k in a))return false;return true;};
  const sameColor18=(a,b)=>a===b||a.$uniforms&&b.$uniforms&&sameFields18(a.$uniforms.matrix,b.$uniforms.matrix)&&sameFields18(a.$uniforms.colorAdd,b.$uniforms.colorAdd);
  const commands18=!egret.nativeRender&&egret.web?.WebGLDrawCmdManager?.prototype;
  if(commands18){
    const push18=commands18.pushDrawTexture;
    commands18.pushDrawTexture=function(texture,count,filter,width,height){
      const last=filter&&filter.type==='colorTransform'&&this.drawDataLen?this.drawData[this.drawDataLen-1]:null;
      if(last&&last.type===0&&last.texture===texture&&last.filter?.type==='colorTransform'&&last.textureWidth===width&&last.textureHeight===height&&sameColor18(last.filter,filter)){last.count+=count===undefined?2:count;return;}
      return push18.apply(this,arguments);
    };
  }

  function installPanel(){
    if(document.getElementById('kin-assist'))return;
    // Alpha 4: movable, edge-docking helper. Its position is independent of the game save.
    const btn=document.createElement('button');btn.id='kin-assist';btn.type='button';btn.textContent='助';
    btn.setAttribute('aria-label','離線助手（拖曳移動，點擊開啟）');btn.setAttribute('aria-expanded','false');btn.setAttribute('aria-controls','kin-assist-panel');
    btn.style.cssText='position:fixed;z-index:9999;left:0;top:0;width:44px;height:44px;box-sizing:border-box;border:1px solid #c6ab82;border-radius:50%;background:#3c3027ed;color:#fff5dc;padding:0;font:bold 18px sans-serif;box-shadow:0 2px 7px #0006;display:flex;align-items:center;justify-content:center;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;cursor:grab;';
    const panel=document.createElement('div');panel.id='kin-assist-panel';panel.style.cssText='display:none;position:fixed;z-index:10000;inset:12% 6% auto;padding:16px;background:#fff7e7;color:#3e2e20;border:2px solid #b79b72;border-radius:12px;box-shadow:0 4px 20px #0008;font:14px sans-serif;max-height:70%;overflow:auto;touch-action:pan-y';
    panel.innerHTML='<div style="font-size:17px;font-weight:bold">離線助手 <button id="kin-close" style="float:right">關閉</button></div><p>廣告直接完成，保留原始獎勵、次數與冷卻。未復原的廣告不會扣除次數。</p><div id="kin-render" style="font-size:12px;color:#655344"></div><div id="kin-usage"></div><p id="kin-backup-status"></p><button id="kin-backup">建立本機存檔備份</button> <button id="kin-restore">還原備份</button><p style="font-size:12px">App 內備份會隨移除 App 而消失；請使用下方 JSON 檔案匯出保存至文件資料夾。每天 UTC 00:00（台灣 08:00）重置廣告次數。</p>';
    document.body.append(btn,panel);installTransfer7(panel);
    const el=id=>panel.querySelector('#'+id);
    function refresh(){const canvas=document.querySelector('.egret-player canvas');const stage=egret.MainContext.instance.stage;el('kin-render').textContent='渲染：'+egret.Capabilities.renderMode.toUpperCase()+' / '+(canvas?canvas.width+'×'+canvas.height:'--')+' / 目標 '+(stage?stage.frameRate:'--')+' FPS';const s=live();el('kin-usage').textContent='';for(const id of SUPPORTED){if(!cfg(id))continue;const line=document.createElement('div');line.style.margin='6px 0';line.textContent=(LABELS[id]||('廣告 '+id))+'：剩餘 '+remaining(id,s)+' / '+cfg(id).times_per_day+(id!==140&&cost(id,s)>gc().adAsDiamond?'（需 '+cost(id,s)+' 鑽石）':'');el('kin-usage').appendChild(line);}const cd=Math.max(0,300-(now()-(s.lastDiamond||0)));const line=document.createElement('div');line.textContent='鑽石冷卻：'+cd+' 秒';el('kin-usage').appendChild(line);let b;try{b=JSON.parse(egret.localStorage.getItem(BACKUP));}catch(_){}el('kin-backup-status').textContent=b?'備份時間：'+new Date(b.at).toLocaleString('zh-TW'):'尚未建立備份';el('kin-restore').disabled=!b;}
    const POS='kin.offline.assist.position.v1', MARGIN=6, THRESHOLD=7;
    let pos={side:'right',y:null}, drag=null, lastPointerEnd=-Infinity;
    try{const saved=JSON.parse(localStorage.getItem(POS));if(saved&&(saved.side==='left'||saved.side==='right')&&Number.isFinite(saved.y))pos={side:saved.side,y:Math.max(0,Math.min(1,saved.y))};}catch(_){}
    function bounds(){return {x:Math.max(MARGIN,document.documentElement.clientWidth-btn.offsetWidth-MARGIN),y:Math.max(MARGIN,document.documentElement.clientHeight-btn.offsetHeight-MARGIN)};}
    function clamp(v,min,max){return Math.max(min,Math.min(max,v));}
    function move(x,y){const b=bounds();btn.style.left=clamp(x,MARGIN,b.x)+'px';btn.style.top=clamp(y,MARGIN,b.y)+'px';}
    function dock(){const b=bounds();move(pos.side==='left'?MARGIN:b.x,pos.y===null?48:MARGIN+pos.y*(b.y-MARGIN));}
    function savePosition(){try{localStorage.setItem(POS,JSON.stringify(pos));}catch(_) {}}
    function snap(){const b=bounds(),r=btn.getBoundingClientRect();pos={side:r.left+btn.offsetWidth/2<document.documentElement.clientWidth/2?'left':'right',y:b.y===MARGIN?0:clamp((r.top-MARGIN)/(b.y-MARGIN),0,1)};dock();savePosition();}
    function setOpen(open){if(open)refresh();panel.style.display=open?'block':'none';btn.setAttribute('aria-expanded',String(open));}
    function toggle(){setOpen(panel.style.display==='none');}
    btn.addEventListener('pointerdown',e=>{
      if(drag||!e.isPrimary||(e.pointerType==='mouse'&&e.button!==0))return;
      e.stopPropagation();e.preventDefault();const r=btn.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top,moved:false};btn.setPointerCapture(e.pointerId);btn.style.cursor='grabbing';
    });
    btn.addEventListener('pointermove',e=>{
      if(!drag||e.pointerId!==drag.id)return;e.stopPropagation();e.preventDefault();const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!drag.moved&&Math.hypot(dx,dy)<THRESHOLD)return;drag.moved=true;move(drag.left+dx,drag.top+dy);
    });
    function finishDrag(e,cancelled){if(!drag||e.pointerId!==drag.id)return;e.stopPropagation();if(e.cancelable)e.preventDefault();const moved=drag.moved;drag=null;lastPointerEnd=performance.now();btn.style.cursor='grab';if(btn.hasPointerCapture(e.pointerId))btn.releasePointerCapture(e.pointerId);if(moved)snap();else if(!cancelled)toggle();}
    btn.addEventListener('pointerup',e=>finishDrag(e,false));btn.addEventListener('pointercancel',e=>finishDrag(e,true));btn.addEventListener('lostpointercapture',e=>finishDrag(e,true));
    // Pointer-up handles touch/mouse. A detail=0 click supports keyboard and accessibility activation.
    btn.addEventListener('click',e=>{e.stopPropagation();e.preventDefault();if(e.detail===0&&!e.pointerType&&performance.now()-lastPointerEnd>500)toggle();});
    for(const name of ['touchstart','touchmove','touchend','touchcancel','mousedown','mouseup'])btn.addEventListener(name,e=>e.stopPropagation(),{passive:true});
    panel.addEventListener('pointerdown',e=>e.stopPropagation());panel.addEventListener('click',e=>e.stopPropagation());
    window.addEventListener('resize',()=>{if(!drag)dock();});
    dock();el('kin-close').onclick=()=>setOpen(false);
    el('kin-backup').onclick=async()=>{if(transferBusy10||!idle10())return;transferBusy10=true;try{const main=welfareRunning();if(main)await main.addUserOp(null);const s=read();must(s?.data&&idle10(),'遊戲尚未就緒');verifySave10(Kin10Core.encode(s));verifiedWrite10(BACKUP,JSON.stringify({at:Date.now(),save:s}));refresh();el('kin-backup-status').textContent+='（已校驗）';}catch(e){el('kin-backup-status').textContent='備份失敗：'+e.message;}finally{transferBusy10=false;}};
    el('kin-restore').onclick=async()=>{if(transferBusy10||!idle10())return;transferBusy10=true;try{const b=JSON.parse(egret.localStorage.getItem(BACKUP)),current=state(read()),old=state(b.save);must(b.save?.data,'備份不完整');if(current.day===old.day){for(const id of SUPPORTED)old.used[id]=Math.max(old.used[id]||0,current.used[id]||0);old.today=Math.max(old.today||0,current.today||0);}for(const id of SUPPORTED)old.lifetime[id]=Math.max(old.lifetime[id]||0,current.lifetime[id]||0);old.lastDiamond=Math.max(old.lastDiamond||0,current.lastDiamond||0);old.count=Math.max(old.count||0,current.count||0);if(current.lastProfitDay===b.save.data.dayCount)old.lastProfitDay=current.lastProfitDay;await restoreSelected10(Kin10Core.encode(b.save),'本機還原前');}catch(e){el('kin-backup-status').textContent='還原失敗：'+e.message;}finally{transferBusy10=false;}};
  }
  const origInit=YHStoreView.prototype.onCompleted;
  YHStoreView.prototype.onCompleted=function(){const r=origInit.apply(this,arguments);installPanel();return r;};
})();

// Alpha 3: render optimization and local diagnostics.
(function(){
  const missing = new Set(['hotUp_loop','popDown_loop','hotDown_loop']);
  const warned = new Set();
  const original = fgui.UIPackage.prototype.getItemAsset;
  fgui.UIPackage.prototype.getItemAsset=function(item){
    if(!item || !missing.has(item.name)) return original.call(this,item);
    const result=this.getItemAssetImpl(item);
    if(result==null && !warned.has(item.name)){warned.add(item.name);console.warn('Missing original cosmetic effect: '+item.name);}
    return result;
  };
})();
