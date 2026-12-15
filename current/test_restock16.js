'use strict';
const assert=require('node:assert/strict');
const K=require(process.env.KIN_RESTOCK_SOURCE||'./core11_release16');
const item=(id,cost,supplier=1,extra={})=>({id,cost,supplier,stock:0,past:1,active:true,...extra});
const limits=(truck,storage,existing,cash,supplier={})=>({truck,storage,existing,cash,supplier});
const check=(name,fn)=>{fn();console.log('PASS '+name);};

check('fills available warehouse space beyond predicted demand',()=>{
  const p=K.plan([item(1,1),item(2,2)],limits(100,80,10,1000),[]);
  assert.equal(p.cap,70);assert.equal(p.units,70);assert.equal(p.rows.reduce((n,r)=>n+r.add,0),70);assert.equal(p.unfilled,0);
});
check('truck capacity limits a larger warehouse',()=>{
  const p=K.plan([item(1,1)],limits(30,100,10,1000),[]);assert.equal(p.units,30);assert.equal(p.cap,30);
});
check('warehouse capacity limits a larger truck',()=>{
  const p=K.plan([item(1,1)],limits(100,50,35,1000),[]);assert.equal(p.units,15);
});
check('budget allocates the maximum feasible number of units',()=>{
  const p=K.plan([item(1,2),item(2,9)],limits(10,10,0,14),[]);
  assert.equal(p.units,7);assert.ok(p.cost<=14);assert.equal(p.rows.find(r=>r.id===1).add,7);
});
check('shared supplier limits and independent suppliers are respected',()=>{
  const p=K.plan([item(1,1,1),item(2,2,1),item(3,3,2)],limits(20,20,0,100,{1:4,2:6}),[]);
  assert.equal(p.units,10);assert.ok(p.rows[0].add+p.rows[1].add<=4);assert.ok(p.rows[2].add<=6);
});
check('inactive products and invalid costs are never ordered',()=>{
  const p=K.plan([item(1,1,1,{active:false}),item(2,-1),item(3,Number.NaN),item(4,2)],limits(10,10,0,30),[]);
  assert.deepEqual(p.rows.map(r=>r.id),[4]);assert.equal(p.units,10);
});
check('free goods can use capacity even without cash',()=>{
  const p=K.plan([item(1,0),item(2,1)],limits(8,8,0,0),[]);assert.equal(p.units,8);assert.equal(p.cost,0);
});
check('full or overfull storage does not order or return goods',()=>{
  for(const existing of [10,12]){const p=K.plan([item(1,1)],limits(10,10,existing,100),[]);assert.equal(p.units,0);assert.equal(p.cost,0);}
});
check('without eligible affordable goods capacity remains unused',()=>{
  assert.equal(K.plan([item(1,3)],limits(10,10,0,2),[]).units,0);
  assert.equal(K.plan([],limits(10,10,0,100),[]).units,0);
});
check('additional inventory favors historically demanded products where affordable',()=>{
  const hist=[{sold:{1:20,2:4},stock:{1:0,2:0},ordered:{1:20,2:4}}];
  const p=K.plan([item(1,1),item(2,1)],limits(100,100,0,1000),hist);
  assert.equal(p.units,100);assert.ok(p.rows[0].add>p.rows[1].add);assert.ok(p.rows[1].add>0);
});
check('duplicate native product is rejected',()=>assert.throws(()=>K.plan([item(1,1),item(1,1)],limits(10,10,0,50),[])));
check('planning does not change inputs or create orders',()=>{
  const goods=[item(1,2),item(2,3)],lim=limits(9,20,1,30),hist=[];const before=JSON.stringify([goods,lim,hist]);
  K.plan(goods,lim,hist);assert.equal(JSON.stringify([goods,lim,hist]),before);
});
// Independently enumerate all small possible orders to check maximum capacity under money and shared-supplier limits.
check('small exhaustive scenarios maximize feasible units without exceeding any constraint',()=>{
  for(let truck=1;truck<=5;truck++)for(let cash=0;cash<=12;cash++)for(let supplier1=0;supplier1<=3;supplier1++){
    const cap=truck,goods=[item(1,1,1),item(2,3,1),item(3,2,2)],lim=limits(truck,truck,0,cash,{1:supplier1,2:3});
    let maximum=0;for(let a=0;a<=cap;a++)for(let b=0;b<=cap;b++)for(let c=0;c<=cap;c++){
      const n=a+b+c;if(n<=cap&&a+b<=supplier1&&c<=3&&a+3*b+2*c<=cash)maximum=Math.max(maximum,n);
    }
    const p=K.plan(goods,lim,[]),[a,b,c]=p.rows.map(r=>r.add);
    assert.equal(p.units,maximum,JSON.stringify({truck,cash,supplier1}));assert.equal(a+b+c,p.units);
    assert.ok(p.cost<=cash&&a+b<=supplier1&&c<=3&&p.units<=cap);
  }
});
console.log('Smart restock capacity regression suite passed.');
