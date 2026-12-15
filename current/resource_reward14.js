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
