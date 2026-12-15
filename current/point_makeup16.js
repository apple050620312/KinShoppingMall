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
