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
    if(!p.active){KinBeta1.checkStart(s);if(auto13Points(s)<10)return {stop:'經營點不足（每個新營業日需 10 點）'};}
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
    const info=document.createElement('p');info.textContent='已完成第 '+auto13Completed(s)+' 天。輸入遊戲畫面顯示的天數（結算該日後停止）。沿用原版營業、員工、事件與智慧進貨，不會代買鑽石、借款或改建。';
    const label=document.createElement('label');label.textContent='目標天數';const input=document.createElement('input');input.type='number';input.inputMode='numeric';input.min=String(auto13Completed(s)+1);input.max='1000000';input.step='1';input.value=String(auto13Completed(s)+1);input.style.cssText='display:block;width:100%;font-size:20px;padding:8px;box-sizing:border-box';label.appendChild(input);
    const estimate=document.createElement('p'),status=document.createElement('p');status.style.whiteSpace='pre-wrap';status.setAttribute('aria-live','polite');
    function estimateNow(){try{const a=read(),target=auto13Target(a,Number(input.value)),p=KinBeta1.phase(a),days=target-auto13Completed(a),cost=10*(days-(p.active?1:0)),pts=auto13Points(a);estimate.textContent='需結算 '+days+' 天／新增營業日需 '+cost+' 經營點；目前約 '+pts+' 點。'+(cost>pts?' 點數不足時會提前停止。':'');}catch(e){estimate.textContent=e.message;}}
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
    const note=document.createElement('small');note.textContent='不播放營業動畫；保留正常經營點消耗。停止後重新載入，不會自動進入下一天。模擬前存檔可從「存檔與診斷」匯出。';
    section.append(title,start,note);panel.insertBefore(section,panel.children[1]||null);
  };
  window.KinAuto13=Object.freeze({open:openAuto13,get busy(){return auto13Busy;}});
