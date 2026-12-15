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
