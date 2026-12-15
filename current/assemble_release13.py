#!/usr/bin/env python3
from pathlib import Path
import sys,zipfile
here=Path(__file__).resolve().parent
with zipfile.ZipFile(sys.argv[1]) as z:s=z.read('assets/game/offline.js').decode()
assert s==(here/'offline_release12.js').read_text()
# Remove the entire 1.2 clock/UI hook, rather than disabling its buttons.
suffix='\n'+(here/'speed_release12.js').read_text()
assert s.endswith(suffix)
s=s[:-len(suffix)]
assert 'KinSpeed12' not in s
def once(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b,1)
for a,b in [("writer:'1.2'","writer:'1.3'"),("diag10.version='1.2';","diag10.version='1.3';"),('1.2 首次快照','1.3 首次快照'),('存檔救援 · 1.2','存檔救援 · 1.3'),('存檔與診斷（1.2）','存檔與診斷（1.3）'),('外部自動備份（1.2）','外部自動備份（1.3）'),('離線生態・1.2','離線生態・1.3'),('1.2 存檔容量','1.3 存檔容量')]:s=s.replace(a,b)
once('const idle10=()=>!busy&&!shopBusy&&!runningMatch8&&!dayBusyB1&&!releaseReplayBusy;', 'const idle10=()=>!busy&&!shopBusy&&!runningMatch8&&!dayBusyB1&&!releaseReplayBusy&&!auto13Busy;')
once('KinBeta1.pointRecovery(s,shopNow(),gc().pointRestoreOffset,capFor(q));\n      if(cmd.node===NetDayStart.cmd){', '''KinBeta1.pointRecovery(s,shopNow(),gc().pointRestoreOffset,capFor(q));
      const sim13=auto13Commands.has(cmd);let simStarted=false;
      if(sim13&&!KinBeta1.phase(s).active){KinBeta1.checkStart(s);must(s.point>=10,'經營點不足');must(s.userOps.length===0,'結算後仍有待處理操作，請先手動確認');s.data.dayCount++;s.tTime=0;s.point-=10;simStarted=true;}
      if(cmd.node===NetDayStart.cmd){''')
once('s.userOps=p.restockOp?[p.restockOp]:[];s.data.dayCount++;s.tTime=0;s.point-=10;', 's.userOps=p.restockOp?[p.restockOp]:[];s.data.dayCount++;s.tTime=0;s.point-=10;if(s.kinAssist?.auto13)delete s.kinAssist.auto13.holdDay;')
once('const before=KinBeta1.checkEnd(s),worldBeforeB3=', 'const before=KinBeta1.checkEnd(s);if(sim13){const draft=auto13Plan(s);if(draft)s.userOps.push(draft.op);}const worldBeforeB3=')
once('s.userOps=[];s.tTime=-1;\n        // Reward', 's.userOps=[];s.tTime=-1;if(sim13)s.kinAssist.auto13={v:1,holdDay:before.day};\n        // Reward')
once('if(cmd.node===NetDayStart.cmd)diag10.settlement.started++;else{diag10.settlement.committed++;', 'if(cmd.node===NetDayStart.cmd)diag10.settlement.started++;else{if(simStarted)diag10.settlement.started++;diag10.settlement.committed++;')
# Add the dedicated portable snapshot to the existing native picker, not a competing callback.
once("controls.push(ex,im,snap,refresh,exportOld,restoreOld);fileRow.append(ex,im);", "const exportAuto13=btn('匯出模擬前 JSON',operation(async()=>{const text=egret.localStorage.getItem(AUTO13_BACKUP);must(text,'尚未建立模擬前備份');verifySave10(text);start('export',text);}));controls.push(ex,im,snap,refresh,exportOld,restoreOld,exportAuto13);fileRow.append(ex,im,exportAuto13);")
once('  function installPanel(){',(here/'auto_release13.js').read_text()+'\n  function installPanel(){')
Path(sys.argv[2]).write_text(s,encoding='utf-8')
