#!/usr/bin/env python3
"""Build the 1.1 offline JS from exact, verified 1.0 APK."""
from pathlib import Path
import sys,zipfile
here=Path(__file__).resolve().parent
with zipfile.ZipFile(sys.argv[1]) as z:s=z.read('assets/game/offline.js').decode()
def rep(a,b):
 global s
 assert s.count(a)==1,(a[:100],s.count(a));s=s.replace(a,b,1)
rep('b3World(s,w);b3SeasonRollover(s,w);','b3World(s,w);b3SeasonRollover(s,w);ensureFirstGift11(s,w);')
rep("q.recharged+=x.diamond;msg='已兌換 '+x.diamond+' 鑽石';", "q.recharged+=x.diamond;const first=firstGiftStatus11(save,q);if(first.eligible)get8(save);msg='已兌換 '+x.diamond+' 鑽石'+(first.eligible?'；首充大禮可領取':'');")
rep("    }else if(action.type==='claim'){", "    }else if(action.type==='firstGift11'){\n      must(id===1,'首充獎勵編號錯誤');gifts.push(...claimFirstGift11(save,get8(save),main));msg='已領取首充大禮';\n    }else if(action.type==='claim'){")
rep("queueWelfareGift(s,m.data.map(x=>[+x.id,+x.num]),'mail-'+id);m.status=1;m.isRead=1;", "if(id===FIRST_GIFT_MAIL11){must(!busy&&!shopBusy&&!dayBusyB1&&!runningMatch8,'請先完成其他操作');const gifts=claimFirstGift11(s,w,welfareRunning());const op=new YHUserGiftOp();op.uid='kin-welfare-mail-'+id;op.spends=[];op.gifts=gifts;op.is_show=true;enqueue8(s,op);}else queueWelfareGift(s,m.data.map(x=>[+x.id,+x.num]),'mail-'+id);m.status=1;m.isRead=1;")
# A first-charge mail claim is durable before the native client fetches queued ops.
# If settlement arrives first (e.g. immediately after restoring an exported save),
# give that one pending gift an actual native time on the detached settlement copy.
rep('const measured=settleWithAnalyticsB2(logic,clone8(s.userOps),clone8(s.data));', "const settlementOps=clone8(s.userOps);for(const op of settlementOps)if(op.uid==='kin-welfare-mail-'+FIRST_GIFT_MAIL11&&op.gameTime===NetLocalHandler.SEVER_ADD_OP_TIME)op.gameTime=Math.max(0,s.tTime);const measured=settleWithAnalyticsB2(logic,settlementOps,clone8(s.data));")
rep("writer:'1.0'", "writer:'1.1'")
rep('  function installPanel(){',(here/'first_gift_release11.js').read_text()+'\n  function installPanel(){')
s=s.replace("diag10.version='1.0';","diag10.version='1.1';").replace('1.0 首次快照','1.1 首次快照').replace('存檔救援 · 1.0','存檔救援 · 1.1').replace('存檔與診斷（1.0）','存檔與診斷（1.1）').replace('外部自動備份（1.0）','外部自動備份（1.1）').replace('離線生態・1.0','離線生態・1.1').replace('1.0 存檔容量','1.1 存檔容量')
Path(sys.argv[2]).write_text(s,encoding='utf-8')
