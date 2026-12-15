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
