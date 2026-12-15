const assert=require('node:assert/strict'),fs=require('node:fs');const K=require('./core10');
const clone=x=>JSON.parse(JSON.stringify(x));
const base=process.argv[2]?K.parse(fs.readFileSync(process.argv[2],'utf8')):{data:{dayCount:90,storeLevel:'6',wallet:{mCurrencyMap:{101:1234,102:56}},clerks:[]},financials:Object.fromEntries(Array.from({length:90},(_,i)=>[i+1,{}])),userOps:[],point:10,lastPointRestore:10000};
function ok(n){console.log('PASS',n)}
assert.equal(K.dayOf(base),90);assert.equal(K.levelOf(base),6);ok('source save validated, level string supported');
const s=clone(base),q={days:Object.fromEntries(K.settlementDays(s).map(d=>[d,1])),spent:10};let b=K.updateBonus(q,s);const start=K.credit(q);assert.equal(b.bonus,0);assert.equal(start,Object.keys(q.days).length-10);ok('migration does not retroactively reward');
for(let d=91;d<=100;d++){s.data.dayCount=d;s.financials[d]={};q.days[d]=1;K.updateBonus(q,s);K.updateBonus(q,s);}
assert.equal(b.bonus,3);assert.equal(b.progress,0);assert.equal(K.credit(q),start+13);ok('10 real settlements earn 10+3; repeated calls cannot double reward');
s.data.dayCount=101;s.financials[101]={};q.days[101]=1;s.data.storeLevel='7';K.updateBonus(q,s);assert.equal(b.bonus,7);K.updateBonus(q,s);assert.equal(b.bonus,7);ok('new level 7 gives 4 bonus exactly once');
const after=K.credit(q);s.data.dayCount=110;s.data.storeLevel='8';K.updateBonus(q,s);assert.equal(K.credit(q),after);ok('day or level field alone does not grant bonus without settlement');
const bad=clone(q);bad.a10.progress=10;assert.throws(()=>K.updateBonus(bad,s));ok('corrupt bonus ledger rejected');
for(let n=0;n<120;n++)K.recordPurchase(q,{id:n});assert.equal(q.a10.transactions.length,100);assert.equal(q.a10.transactions[0].id,20);ok('bounded transaction history');
const fresh=clone(base);fresh.data.dayCount=-1;fresh.data.storeLevel=0;fresh.financials={};assert.equal(K.parse(K.encode(fresh)).data.dayCount,-1);assert.equal(K.updateBonus({days:{},spent:0},fresh).lastDay,-1);ok('original new-game day -1 and level 0 are valid');
const text=K.encode(base),r=K.snapshot(base,'manual');assert.deepEqual(K.checkSnapshot(r),base);assert.throws(()=>K.checkSnapshot({...r,text:r.text+' '}));ok('history checksum detects corruption');
assert.throws(()=>K.parse('{"__proto__":{"x":1}}'));assert.throws(()=>K.parse('{}'));assert.throws(()=>K.parse(' '.repeat(K.MAX_SAVE+1)));ok('malformed and oversize imports rejected');
const rows=Array.from({length:40},(_,i)=>({id:i+1,bytes:100}));assert.deepEqual(K.prune(rows),[10,9,8,7,6,5,4,3,2,1]);assert.equal(K.prune(rows.map(r=>({...r,bytes:4*1024*1024}))).length,34);ok('retention 30 records and 24 MiB');
const restored=K.parse(K.encode({...s,kinAssist:{shop:q}}));assert.equal(restored.kinAssist.shop.a10.bonus,7);ok('JSON roundtrip preserves voucher ledger');
console.log('All core tests passed');
