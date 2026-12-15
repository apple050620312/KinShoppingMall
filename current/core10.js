/* Alpha 10 candidate: independent, testable economy and history policy. */
const Kin10Core = (() => {
  'use strict';
  const MAX_SAVE = 16 * 1024 * 1024, MAX_HISTORY = 30, MAX_HISTORY_BYTES = 24 * 1024 * 1024;
  const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
  const integer = (v,lo=0) => Number.isSafeInteger(Number(v)) && Number(v)>=lo && (typeof v==='number'||typeof v==='string'&&/^\d+$/.test(v));
  const dayOf = s => integer(s?.data?.dayCount,-1) ? Number(s.data.dayCount) : NaN;
  const levelOf = s => integer(s?.data?.storeLevel) ? Number(s.data.storeLevel) : NaN;
  const settlementDays = s => Object.keys(s?.financials||{}).filter(k=>/^(0|[1-9]\d*)$/.test(k)&&integer(k)&&Number(k)<=dayOf(s)&&s.financials[k]&&typeof s.financials[k]==='object'&&!Array.isArray(s.financials[k])).map(Number).sort((a,b)=>a-b);
  const clone = x => JSON.parse(JSON.stringify(x));
  function events(q,e){q.events.push(e);if(q.events.length>100)q.events.splice(0,q.events.length-100);}
  function updateBonus(q,s,at=Date.now()){
    const ds=settlementDays(s),highest=ds.length?ds[ds.length-1]:-1,lv=levelOf(s);
    if(!Number.isSafeInteger(dayOf(s))||!Number.isSafeInteger(lv))throw Error('Invalid settlement data');
    if(!q.a10){q.a10={v:1,lastDay:highest,lastLevel:lv,progress:0,bonus:0,events:[],transactions:[]};return q.a10;}
    const b=q.a10;
    if(b.v!==1||!Number.isSafeInteger(b.lastDay)||b.lastDay< -1||!integer(b.lastLevel)||!integer(b.progress)||b.progress>9||!integer(b.bonus)||!Array.isArray(b.events)||!Array.isArray(b.transactions))throw Error('Invalid Alpha10 voucher ledger');
    // New rewards require new settlement records. First install/import from A9 establishes a baseline.
    const count=ds.filter(d=>d>b.lastDay).length;
    if(count){
      const steps=Math.floor((b.progress+count)/10),amount=steps*3;
      b.progress=(b.progress+count)%10;b.lastDay=highest;
      if(amount){b.bonus+=amount;events(b,{kind:'ten-days',amount,day:highest,at});}
      if(lv>b.lastLevel){
        let amount=0;for(let l=b.lastLevel+1;l<=lv;l++){amount+=Math.min(10,3+Math.floor(l/5));if(l-b.lastLevel>=100)break;}
        b.lastLevel=lv;b.bonus+=amount;events(b,{kind:'level',amount,level:lv,day:highest,at});
      }
    }
    return b;
  }
  function credit(q){const days=Object.keys(q?.days||{}).filter(k=>/^(0|[1-9]\d*)$/.test(k)&&integer(k)&&q.days[k]===1).length;const bonus=q?.a10?.bonus??0,spent=q?.spent??0;if(!integer(bonus)||!integer(spent))throw Error('Invalid voucher balance');return Math.max(0,days+Number(bonus)-Number(spent));}
  function recordPurchase(q,entry){const b=q.a10;if(!b||!Array.isArray(b.transactions))throw Error('No voucher ledger');b.transactions.push({...entry});if(b.transactions.length>100)b.transactions.splice(0,b.transactions.length-100);}
  function encode(s){return JSON.stringify({format:'kin-offline-save-1',save:s});}
  function checksum(text){let h=2166136261;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,'0');}
  const byteLength=text=>new TextEncoder().encode(text).byteLength;
  function parse(text){
    if(typeof text!=='string'||byteLength(text)>MAX_SAVE)throw Error('JSON 解壓後超過 16 MiB');
    const p=JSON.parse(text.replace(/^\uFEFF/,''),(k,v)=>{if(k==='__proto__'||k==='prototype'||k==='constructor')throw Error('存檔含不允許的欄位');return v;});
    if(!p||typeof p!=='object'||Array.isArray(p)||p.format!==undefined&&p.format!=='kin-offline-save-1')throw Error('存檔格式不相容');
    const s=own(p,'save')?p.save:p,d=s?.data,w=d?.wallet?.mCurrencyMap;
    if(!s||Array.isArray(s)||!d||!Number.isSafeInteger(dayOf(s))||!Number.isSafeInteger(levelOf(s))||levelOf(s)>10000||!w||typeof w!=='object'||Array.isArray(w)||!Object.values(w).every(x=>typeof x==='number'&&Number.isFinite(x))||!Array.isArray(d.clerks)||!Array.isArray(s.userOps)||!Number.isFinite(s.point)||s.point<0||!Number.isFinite(s.lastPointRestore)||s.lastPointRestore<0)throw Error('存檔結構不完整');
    if(s.kinAssist?.shop?.a10)updateBonus(clone(s.kinAssist.shop),s);
    return s;
  }
  function snapshot(s,reason,at=Date.now()){
    const text=encode(s),bytes=byteLength(text);parse(text);
    return {at,day:dayOf(s),settledDay:settlementDays(s).at(-1)??-1,level:levelOf(s),reason:String(reason).slice(0,60),bytes,hash:checksum(text),text};
  }
  function checkSnapshot(row){if(!row||typeof row.text!=='string'||checksum(row.text)!==row.hash||byteLength(row.text)!==row.bytes)throw Error('歷史備份已損壞');return parse(row.text);}
  function prune(rows){let bytes=0,count=0;const remove=[];for(const r of [...rows].sort((a,b)=>(b.id??0)-(a.id??0))){const size=Number(r.bytes)||0;if(size<1||count>=MAX_HISTORY||bytes+size>MAX_HISTORY_BYTES){remove.push(r.id);continue;}count++;bytes+=size;}return remove;}
  function createHistory(idb){
    let opening=null;
    function open(){if(opening)return opening;opening=new Promise((resolve,reject)=>{if(!idb){reject(Error('此 WebView 不支援 IndexedDB'));return;}const r=idb.open('kin-offline-history-v1',1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('snapshots'))r.result.createObjectStore('snapshots',{keyPath:'id',autoIncrement:true});};r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>{db.close();opening=null;};resolve(db);};r.onerror=()=>reject(r.error||Error('歷史備份開啟失敗'));r.onblocked=()=>reject(Error('歷史備份資料庫被占用'));}).catch(e=>{opening=null;throw e;});return opening;}
    function done(tx){return new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onabort=tx.onerror=()=>reject(tx.error||Error('歷史備份交易失敗'));});}
    function req(r){return new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error||Error('歷史備份讀取失敗'));});}
    async function list(){const db=await open(),tx=db.transaction('snapshots','readonly'),fin=done(tx),rows=await req(tx.objectStore('snapshots').getAll());await fin;return rows.sort((a,b)=>b.id-a.id).map(({text,...meta})=>meta);}
    async function get(id){const db=await open(),tx=db.transaction('snapshots','readonly'),fin=done(tx),[r]=await Promise.all([req(tx.objectStore('snapshots').get(Number(id))),fin]);checkSnapshot(r);return r;}
    async function add(row,{oncePerDay=false,oncePerVersion=false}={}){
      checkSnapshot(row);const db=await open(),tx=db.transaction('snapshots','readwrite'),fin=done(tx),store=tx.objectStore('snapshots');let result=null;
      // Keep requests in the same transaction; no async gap after the IDB callback.
      const scan=store.getAll();scan.onsuccess=()=>{const rows=scan.result;if(rows.some(r=>r.hash===row.hash&&r.text===row.text||oncePerDay&&r.id===Math.max(...rows.filter(x=>x.reason==='每日結算').map(x=>x.id))&&(r.settledDay??r.day)===(row.settledDay??row.day)||oncePerVersion&&r.reason==='Alpha 10 首次快照'))return;const add=store.add(row);add.onsuccess=()=>{result=add.result;for(const id of prune([...rows,{...row,id:result}]))store.delete(id);};};
      await fin;return result;
    }
    return {list,get,add};
  }
  return {MAX_SAVE,MAX_HISTORY,MAX_HISTORY_BYTES,dayOf,levelOf,settlementDays,updateBonus,credit,recordPurchase,encode,checksum,byteLength,parse,snapshot,checkSnapshot,prune,createHistory};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Kin10Core;
