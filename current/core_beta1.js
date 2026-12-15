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
    const raw=JSON.stringify(s),meta={schema:SCHEMA,game:'kin-shopping-mall',writer:'1.1',at,algorithm:'fnv1a32-utf16',checksum:checksum(raw)};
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
