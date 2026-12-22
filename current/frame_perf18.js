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
