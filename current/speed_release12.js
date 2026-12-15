// 1.2: local-only operating clock; never change gameTime, logicInterval or RNG.
(function(){
  'use strict';
  const RATES=[1,2,4,8,16], MAX_WALL_MS=150, MAX_TICKS=12;
  let rate=1;
  const clocks=new WeakMap(),controls=new WeakMap();
  const proto=YHStoreMain.prototype, viewProto=YHStoreView.prototype;
  const nativeReset=proto.resetTime,nativeUpdate=proto.onUpdate;
  function eligible(main){
    const mgr=GameManager.getInstance(),g=main&&main.game,v=main&&main.storeView;
    return !!(mgr.state===GameMode.normal&&mgr.session?.mTodayGame===main&&g&&v&&v.isInit()&&v.state===YHViewState.START_STORE&&!main.isEnd()&&!main.isChase&&!main.isPreBuild&&!main.isStopRunning&&!g.isFinish()&&(g.state===YHStoreState.RUNNING||g.state===YHStoreState.NO_VISITOR));
  }
  function blocked(main){return document.hidden||main.mSysPauseState||main.isPause;}
  function selectRate(value){if(!RATES.includes(value))return false;rate=value;return true;}
  proto.resetTime=function(){const result=nativeReset.apply(this,arguments);clocks.set(this,{wall:this.mStartTime,elapsed:0,managed:false});return result;};
  proto.onUpdate=function(){
    // Paused/background time must never become accelerated simulation debt.
    if(blocked(this)){this.resetTime();refreshControl(this.storeView);return;}
    let c=clocks.get(this),now=egret.getTimer();
    if(!c){c={wall:this.mStartTime,elapsed:0,managed:false};clocks.set(this,c);}
    if(!eligible(this)){
      if(c.managed)this.resetTime();
      const result=nativeUpdate.apply(this,arguments);refreshControl(this.storeView);return result;
    }
    if(rate===1&&!c.managed){
      const result=nativeUpdate.apply(this,arguments);
      if(clocks.get(this)===c){c.wall=now;c.elapsed=Math.max(0,this.mCurTime-this.mStartTime);}
      refreshControl(this.storeView);return result;
    }
    c.managed=true;
    const interval=1000*YHGameConfig.getInstance().targetLogicInterval;
    const delta=Math.max(0,Math.min(MAX_WALL_MS,now-c.wall));c.wall=now;
    // During async native op synchronization do not run ahead or create a backlog.
    const waiting=this.mSendOpCommand!=null||this.mWaitUI!=null||(this.mSendOpQueue&&this.mSendOpQueue.length>0);
    if(!waiting){
      const room=Math.max(0,(this.mLogicExeCount+MAX_TICKS)*interval-c.elapsed);
      c.elapsed+=Math.min(delta*rate,room);
    }
    // Adjust only this operating session's origin. Native onUpdate, native fixed
    // ticks, native view interpolation and native op synchronization remain intact.
    this.mStartTime=now-c.elapsed;
    const result=nativeUpdate.apply(this,arguments);
    // sendUserOp may synchronously write the real mCurTime; the origin remains valid.
    refreshControl(this.storeView);return result;
  };
  // Native FairyGUI controls, attached to the store view, not a DOM assistant.
  function button(label,width,action){
    const g=new fgui.GComponent();g.setSize(width,54);g.opaque=true;
    const bg=new fgui.GGraph();bg.setSize(width,54);bg.drawRect(2,0xD1AC6D,1,0x493C31,.96,[10]);bg.touchable=false;g.addChild(bg);
    const t=new fgui.GTextField();t.autoSize=0;t.setSize(width,54);t.fontSize=23;t.bold=true;t.color=0xFFFFFF;t.align='center';t.verticalAlign='middle';t.text=label;t.touchable=false;g.addChild(t);
    for(const event of [egret.TouchEvent.TOUCH_BEGIN,egret.TouchEvent.TOUCH_MOVE,egret.TouchEvent.TOUCH_END,egret.TouchEvent.TOUCH_CANCEL])g.addEventListener(event,e=>e.stopPropagation(),g);
    g.addClickListener(e=>{e.stopPropagation();action();},g);
    return {g,bg,t};
  }
  function refreshControl(view){try{refreshControlImpl(view);}catch(e){console.warn('Native speed control refresh failed',e);rate=1;}}
  function refreshControlImpl(view){
    const c=view&&controls.get(view);if(!c)return;
    const m=view.main,visible=eligible(m)&&!blocked(m);
    c.root.visible=visible;if(!visible){c.expanded=false;c.menu.visible=false;return;}
    const width=view.view.width,top=Math.max(0,-view.view.y);
    c.root.setXY(Math.max(8,Math.floor((width-c.root.width)/2)),top+186);
    const label='倍速 '+rate+'×';if(c.toggle.t.text!==label)c.toggle.t.text=label;
    c.menu.visible=c.expanded;
    for(const item of c.items){const active=item.rate===rate;if(item.active!==active){item.active=active;item.bg.drawRect(2,0xD1AC6D,1,active?0x327A5B:0x493C31,.96,[10]);}}
  }
  function installControl(view){
    if(controls.has(view)||view.isVisit)return;
    try{
      const root=new fgui.GComponent();root.name='kin-native-speed-12';root.setSize(344,112);root.opaque=false;
      const menu=new fgui.GComponent();menu.setSize(344,54);menu.setXY(0,58);menu.opaque=false;menu.visible=false;
      const c={root,menu,expanded:false,items:[]};
      c.toggle=button('倍速 '+rate+'×',138,()=>{if(!eligible(view.main)||blocked(view.main))return;c.expanded=!c.expanded;refreshControl(view);});c.toggle.g.setXY(103,0);root.addChild(c.toggle.g);
      for(let i=0;i<RATES.length;i++){const r=RATES[i],b=button(r+'×',64,()=>{if(!eligible(view.main)||blocked(view.main))return;selectRate(r);c.expanded=false;refreshControl(view);});b.rate=r;b.g.setXY(i*70,0);menu.addChild(b.g);c.items.push(b);}
      root.addChild(menu);view.view.addChild(root);controls.set(view,c);refreshControl(view);
    }catch(e){console.warn('Native speed control unavailable',e);rate=1;}
  }
  const completed=viewProto.onCompleted;viewProto.onCompleted=function(){const result=completed.apply(this,arguments);installControl(this);return result;};
  const checkPause=viewProto.checkPause;viewProto.checkPause=function(){const result=checkPause.apply(this,arguments);refreshControl(this);return result;};
  const setState=viewProto.setState;viewProto.setState=function(){const result=setState.apply(this,arguments);refreshControl(this);return result;};
  const endView=viewProto.endView;viewProto.endView=function(){const c=controls.get(this);if(c){controls.delete(this);try{c.root.removeFromParent();c.root.dispose();}catch(e){console.warn('Native speed control cleanup failed',e);}}return endView.apply(this,arguments);};
  document.addEventListener('visibilitychange',()=>{const m=GameManager.getInstance().session?.mTodayGame;if(m instanceof YHStoreMain){m.resetTime();refreshControl(m.storeView);}});
  // Private diagnostic/test API: no save schema, currency, point recovery or billing changes.
  window.KinSpeed12=Object.freeze({rates:Object.freeze(RATES.slice()),get rate(){return rate;},selectRate,eligible,installControl,refreshControl});
})();
