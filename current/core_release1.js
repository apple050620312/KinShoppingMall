/* 1.0 preservation codec: bounded, deterministic, lossless UTF-8 LZSS.
 * Not encryption or authenticity. The SHA256 archive manifest is separate. */
const KinRelease1=(()=>{
  'use strict';
  const FORMAT='kin-offline-packed-1',CODEC='lzss16-utf8-base64-v1',MAX_RAW=16*1024*1024,MAX_WIRE=4*1024*1024,THRESHOLD=512*1024;
  const utf8=s=>new TextEncoder().encode(s),bytes=s=>utf8(s).length;
  const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,'0');};
  const ensure=(p,m)=>{if(!p)throw Error(m);};
  function compress(a){
    ensure(a.length<=MAX_RAW,'存檔解壓後超過 16 MiB');
    const out=new Uint8Array(a.length+Math.ceil(a.length/8)+1),last=new Int32Array(65536);last.fill(-1);
    const key=i=>((a[i]*251+a[i+1])*251+a[i+2])&65535;
    let i=0,o=0;
    while(i<a.length){const flag=o++;let bits=0;
      for(let b=0;b<8&&i<a.length;b++){
        let n=0,d=0;
        if(i+3<=a.length){const k=key(i),prev=last[k];last[k]=i;d=i-prev;if(prev>=0&&d>=1&&d<=65535){const max=Math.min(258,a.length-i);while(n<max&&a[prev+n]===a[i+n])n++;}}
        if(n>=3){bits|=1<<b;out[o++]=d&255;out[o++]=d>>>8;out[o++]=n-3;for(let j=1;j<n&&i+j+3<=a.length;j++)last[key(i+j)]=i+j;i+=n;}
        else out[o++]=a[i++];
      }
      out[flag]=bits;
    }
    return out.subarray(0,o);
  }
  function decompress(src,n){
    ensure(Number.isSafeInteger(n)&&n>=0&&n<=MAX_RAW,'不支援的解壓大小');const out=new Uint8Array(n);let i=0,o=0;
    while(o<n){ensure(i<src.length,'壓縮存檔截斷');const flag=src[i++];let b=0;
      for(;b<8&&o<n;b++){
        if(flag&(1<<b)){ensure(i+3<=src.length,'壓縮存檔截斷');const d=src[i]|(src[i+1]<<8),len=src[i+2]+3;i+=3;ensure(d>0&&d<=o&&o+len<=n,'壓縮存檔參照無效');for(let k=0;k<len;k++){out[o]=out[o-d];o++;}}
        else{ensure(i<src.length,'壓縮存檔截斷');out[o++]=src[i++];}
      }
      ensure((flag>>>b)===0,'壓縮存檔尾端標記無效');
    }
    ensure(i===src.length,'壓縮存檔有額外資料');return out;
  }
  function base64(a){let chunks=[];for(let i=0;i<a.length;i+=16384)chunks.push(String.fromCharCode(...a.subarray(i,i+16384)));return btoa(chunks.join(''));}
  function unbase64(s){ensure(typeof s==='string'&&s.length<=MAX_WIRE&&s.length%4===0&&/^[A-Za-z0-9+/]*={0,2}$/.test(s),'壓縮存檔編碼無效');let v=atob(s);ensure(btoa(v)===s,'壓縮存檔編碼不完整');const a=new Uint8Array(v.length);for(let i=0;i<v.length;i++)a[i]=v.charCodeAt(i);return a;}
  function pack(text){ensure(typeof text==='string','存檔格式錯誤');const raw=utf8(text);ensure(raw.length<=MAX_RAW,'存檔解壓後超過 16 MiB');ensure(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(raw)===text,'存檔文字無法無損轉碼');const payload=base64(compress(raw));return JSON.stringify({format:FORMAT,codec:CODEC,bytes:raw.length,checksum:hash(text),payload});}
  function unpack(text){
    ensure(typeof text==='string','存檔格式錯誤');if(!text.includes('"'+FORMAT+'"'))return text;
    let p;try{p=JSON.parse(text.replace(/^\uFEFF/,''));}catch(e){throw Error('壓縮存檔 JSON 損壞');}
    if(p?.format!==FORMAT)return text;
    ensure(text.length<=MAX_WIRE&&bytes(text)<=MAX_WIRE,'壓縮 JSON 檔案超過 4 MiB');ensure(p.codec===CODEC&&typeof p.checksum==='string'&&/^[0-9a-f]{8}$/.test(p.checksum)&&Object.keys(p).length===5,'壓縮存檔版本不支援');
    const value=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(decompress(unbase64(p.payload),p.bytes));ensure(hash(value)===p.checksum,'壓縮存檔完整性檢查失敗');return value;
  }
  function portable(text){const n=bytes(text);ensure(n<=MAX_RAW,'存檔解壓後超過 16 MiB');if(n<=MAX_WIRE)return text;const p=pack(text);ensure(bytes(p)<=MAX_WIRE,'壓縮後仍超過 4 MiB，未截斷存檔；請保留現有進度及聯絡維護者');return p;}
  function storageText(text){ensure(typeof text==='string','存檔格式錯誤');const n=bytes(text);ensure(n<=MAX_RAW-4096,'存檔已達 16 MiB 安全上限，未覆蓋');if(n<THRESHOLD)return text;const p=pack(text);if(n>MAX_WIRE-65536)ensure(p.length<=MAX_WIRE-65536,'壓縮後仍無足夠匯出空間，未覆蓋現有存檔');return p.length<text.length&&p.length<=MAX_WIRE?p:text;}
  // Egret expects synchronous plain JSON. Wrap only active save and rollback backup keys.
  // The physical storage write is single-key atomic. Never remove old data to create space.
  function wrapStorage(api,keys){const get=api.getItem,set=api.setItem,cache=new Map(),target=new Set(keys);api.getItem=function(key){const stored=get.call(this,key);if(!target.has(key)||typeof stored!=='string')return stored;const c=cache.get(key);if(c?.stored===stored)return c.logical;let logical=stored;try{logical=unpack(stored);}catch(_){/* Preserve corrupt raw data for the existing startup rescue. */}cache.set(key,{stored,logical});return logical;};api.setItem=function(key,text){if(!target.has(key))return set.apply(this,arguments);const c=cache.get(key);if(c&&c.logical===text&&get.call(this,key)===c.stored)return true;const stored=storageText(text);const r=set.call(this,key,stored);ensure(r!==false&&get.call(this,key)===stored,'本機存檔寫入失敗或空間不足');cache.set(key,{stored,logical:text});return r;};return api;}
  return {FORMAT,CODEC,MAX_RAW,MAX_WIRE,THRESHOLD,bytes,hash,compress,decompress,pack,unpack,portable,storageText,wrapStorage};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=KinRelease1;
