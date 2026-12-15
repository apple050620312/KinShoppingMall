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
