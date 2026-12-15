from pathlib import Path
import sys,zipfile
here=Path(__file__).resolve().parent
with zipfile.ZipFile(sys.argv[1]) as z:s=z.read('assets/game/offline.js').decode()
def rep(a,b):
 global s
 assert s.count(a)==1,(a[:100],s.count(a));s=s.replace(a,b,1)
# Decode bound and transport bound are deliberately separate. Keep native SAF DEX's 4MiB physical limit.
rep('const MAX_SAVE = 4 * 1024 * 1024, MAX_HISTORY','const MAX_SAVE = 16 * 1024 * 1024, MAX_HISTORY')
rep("if(typeof text!=='string'||byteLength(text)>MAX_SAVE)throw Error('JSON 超過 4 MiB');","if(typeof text!=='string'||byteLength(text)>MAX_SAVE)throw Error('JSON 解壓後超過 16 MiB');")
rep("const FORMAT='kin-offline-save-1',SCHEMA=1,MAX=4*1024*1024;","const FORMAT='kin-offline-save-1',SCHEMA=1,MAX=16*1024*1024;")
rep("ensure(typeof text==='string'&&bytes(text)<=MAX,'JSON 超過 4 MiB');","ensure(typeof text==='string'&&bytes(text)<=MAX,'JSON 解壓後超過 16 MiB');")
rep("writer:'beta2'","writer:'1.0'")
rep('  const legacyParseB1=Kin10Core.parse;\n  Kin10Core.parse=text=>KinBeta1.parse(text,legacyParseB1);\n  Kin10Core.encode=s=>KinBeta1.encode(s,legacyParseB1);', (here/'core_release1.js').read_text()+'''\n  const legacyParseB1=Kin10Core.parse;
  Kin10Core.parse=text=>KinBeta1.parse(KinRelease1.unpack(text),legacyParseB1);
  Kin10Core.encode=s=>KinRelease1.portable(KinBeta1.encode(s,legacyParseB1));
  KinRelease1.wrapStorage(egret.localStorage,['local',BACKUP]);
''')
# Rescue corrupted raw data only if the file bridge can carry it.
rep('Kin10Core.byteLength(raw)<=KinBeta1.MAX','Kin10Core.byteLength(raw)<=KinRelease1.MAX_WIRE')
# Backup validation of an optional replay must not grow the decoded save beyond our bound.
rep('return {scores,steps,consistent:scores[0]===entry.score[0]&&scores[1]===entry.score[1]};','return {scores,steps,result,consistent:scores[0]===entry.score[0]&&scores[1]===entry.score[1]};')
# Correct the source config used by native seasonal screens to reflect actual offline schedule.
rep("if(n==='pvpSeason')return r.map(x=>+x.id===99?{...x,name:'離線商會・AI 賽季',start:seasonBase8+slot8()*worldPeriod,end:seasonBase8+(slot8()+1)*worldPeriod,top_show_end:seasonBase8+(slot8()+1)*worldPeriod,map_1:'3,3,3',map_2:'3,3,3',map_3:'3,3,3',map_4:'3,3,3'}:x);", "if(n==='pvpSeason'){let map=3;try{const w=read()?.kinAssist?.world8;map=w?.season===slot8()?(w.ecologyB3?.map||3):w?b3Map(slot8()):3;}catch(_){}const maps=[map,map,map].join(',');return r.map(x=>+x.id===99?{...x,name:'離線商會・AI 賽季',start:seasonBase8+slot8()*worldPeriod,end:seasonBase8+(slot8()+1)*worldPeriod,top_show_end:seasonBase8+(slot8()+1)*worldPeriod,map_1:maps,map_2:maps,map_3:maps,map_4:maps}:x);}")
rep("const idle10=()=>!busy&&!shopBusy&&!runningMatch8&&!dayBusyB1;","const idle10=()=>!busy&&!shopBusy&&!runningMatch8&&!dayBusyB1&&!releaseReplayBusy;")
# Preserve original inner UI labels; backup prefix still Beta2 for SAF compatibility.
s=s.replace('Beta 3 首次快照','1.0 首次快照').replace('存檔救援 · Beta 3','存檔救援 · 1.0').replace('存檔與診斷（Beta 2）','存檔與診斷（1.0）').replace('外部自動備份（Beta 3）','外部自動備份（1.0）').replace('離線生態・Beta 3','離線生態・1.0').replace("diag10.version='Beta 3';","diag10.version='1.0';")
s=s.replace('4 MiB 上限；若寫入','一般 JSON 4 MiB，較大存檔自動使用無損壓縮（解壓最多16 MiB、檔案最多4 MiB）；若寫入')
# Insert before panel is initialized, after B3 hooks exist.
rep('  function installPanel(){',(here/'replay_release1.js').read_text()+'''\n  const releaseTransfer1=installTransfer7;
  installTransfer7=function(panel){releaseTransfer1(panel);const b=document.createElement('button');b.textContent='1.0 存檔容量資訊';b.onclick=()=>{try{const s=read(),raw=JSON.stringify(s),wire=Kin10Core.encode(s);b3Modal('1.0 存檔容量',`目前遊戲資料 ${(KinRelease1.bytes(raw)/1048576).toFixed(3)} MiB\\n外部 JSON ${(KinRelease1.bytes(wire)/1048576).toFixed(3)} MiB\\n${wire.includes('"kin-offline-packed-1"')?'無損壓縮格式（1.0 以上可直接匯入）':'一般 JSON 格式'}\\n解壓大小上限 16 MiB、Android 檔案橋接上限 4 MiB。實際可用空間取決於 WebView；不截斷遊戲資料。`);}catch(e){notify7(e.message||String(e));}};panel.appendChild(b);};
  function installPanel(){''')
Path(sys.argv[2]).write_text(s,encoding='utf-8')
