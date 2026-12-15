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
