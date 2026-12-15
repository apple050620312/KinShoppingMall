/* Alpha 11 advisory algorithms. All recommendations are read-only until the user applies a draft. */
const Kin11Core=(()=>{
  'use strict';
  const roles=['cashier','restock','carry','build','server'];
  const count=v=>Number.isFinite(+v)?Math.max(0,Math.floor(+v)):0;
  const finite=v=>typeof v==='number'&&Number.isFinite(v);
  const lastDay=s=>Object.keys(s.financials||{}).filter(k=>/^\d+$/.test(k)&&+k<=+s.data.dayCount&&s.financials[k]&&typeof s.financials[k]==='object').map(Number).sort((a,b)=>b-a)[0];
  // Capture only an actual settlement, not a new day or intermediate user op. Old saves have only last-day sales.
  function record(s){const day=lastDay(s);if(day===undefined||!s.sales)return false;const a=s.kinAssist||(s.kinAssist={});const h=a.analytics11||(a.analytics11={v:1,days:[]});if(h.v!==1||!Array.isArray(h.days))throw Error('Invalid analytics ledger');if(h.days.some(r=>r.day===day))return false;
    const sold={},stock={},ordered={};for(const [id,x] of Object.entries(s.sales||{}))sold[id]=count(x?.num);for(const [id,x] of Object.entries(s.data.goods||{}))if(+x.num>=0)stock[id]=count(x.num);for(const [id,x] of Object.entries(s.data.pastGoods||{}))if(+x.num>=0)ordered[id]=count(x.num);
    h.days.push({day,sold,stock,ordered});h.days=h.days.sort((a,b)=>a.day-b.day).slice(-30);return true;}
  function history(s){const out=(s.kinAssist?.analytics11?.days||[]).filter(r=>Number.isInteger(r.day)&&r.day<=+s.data.dayCount&&r.sold&&r.stock).sort((a,b)=>b.day-a.day);const d=lastDay(s);if(d!==undefined&&!out.some(r=>r.day===d)){const t=JSON.parse(JSON.stringify(s));record(t);return (t.kinAssist.analytics11.days||[]).sort((a,b)=>b.day-a.day);}return out;}
  // Demand from observed sales, not fabricated demand. A zero-stock finish is only a possible shortage.
  function plan(items,limits,hist){const seen=new Set();if(items.some(i=>seen.has(i.id)||!seen.add(i.id)))throw Error('Duplicate product in native list');
    let units=0,cost=0;const cap=Math.min(100000,count(limits.truck),Math.max(0,count(limits.storage)-count(limits.existing))),budget=count(limits.cash),supplierUsed=Object.create(null);
    const rows=items.filter(i=>i.active&&finite(i.cost)&&i.cost>=0&&Number.isFinite(i.stock)&&i.stock>=0).map(i=>{let w=0,sum=0,short=0,n=0;for(const h of hist.slice(0,7)){if(!Object.hasOwn(h.sold,i.id)&&!Object.hasOwn(h.stock,i.id))continue;const sales=count(h.sold[i.id]);if(!sales&&!count(h.ordered?.[i.id])&&!count(h.stock[i.id]))continue;const weight=Math.max(1,7-n);sum+=sales*weight;w+=weight;n++;if(h.stock[i.id]===0&&sales>0)short++;}const average=w?sum/w:0;const delta=finite(i.pop)&&finite(i.basePop)?Math.max(-.15,Math.min(.35,(i.pop-i.basePop)/Math.max(20,Math.abs(i.basePop))*.30)):0;const multiplier=Math.max(.8,1.08+Math.min(.22,n?short/n*.22:0)+delta);const target=Math.ceil(w?average*multiplier:Math.max(3,Math.min(10,count(i.past)||count(i.shelf)||3)));return {...i,average,target,need:Math.min(100000,Math.max(0,target-count(i.stock))),add:0,samples:n,short,delta};});
    // First maximize the number of affordable units under each shared supplier limit.
    // All eligible goods may be ordered in multiple units, so cheapest-first gives
    // the maximum feasible load. The following swaps keep that load unchanged.
    const room=r=>Number.isFinite(limits.supplier?.[r.supplier])?Math.max(0,Math.floor(limits.supplier[r.supplier])-(supplierUsed[r.supplier]||0)):cap;
    for(const r of [...rows].sort((a,b)=>a.cost-b.cost||a.id-b.id)){
      const affordable=r.cost===0?cap:Math.max(0,Math.floor((budget-cost)/r.cost));
      let n=Math.min(cap-units,room(r),affordable);
      while(n>0&&cost+n*r.cost>budget)n--;
      if(!n)continue;r.add+=n;units+=n;cost+=n*r.cost;supplierUsed[r.supplier]=(supplierUsed[r.supplier]||0)+n;
      if(units>=cap)break;
    }
    // Distribute the load toward observed demand, preserving the maximum unit
    // count and only trading when the cash and supplier checks still pass.
    const weights=rows.reduce((n,r)=>n+Math.max(1,r.target),0);
    const inventory=rows.reduce((n,r)=>n+count(r.stock),0)+units;
    const desired=new Map(rows.map(r=>[r,Math.max(r.need,Math.max(0,Math.ceil(inventory*Math.max(1,r.target)/Math.max(1,weights))-count(r.stock)))]));
    const receivers=[...rows].sort((a,b)=>(desired.get(b)-b.add)-(desired.get(a)-a.add)||a.id-b.id);
    for(const r of receivers){
      let need=Math.max(0,desired.get(r)-r.add);
      if(!need)continue;
      const donors=[...rows].filter(d=>d!==r&&d.add>desired.get(d)).sort((a,b)=>b.cost-a.cost||a.id-b.id);
      for(const d of donors){
        const delta=r.cost-d.cost,same=d.supplier===r.supplier;
        const affordable=delta<=0?cap:Math.max(0,Math.floor((budget-cost)/delta));
        let n=Math.min(need,d.add-desired.get(d),same?cap:room(r),affordable);
        while(n>0&&cost+n*delta>budget)n--;
        if(!n)continue;d.add-=n;r.add+=n;cost+=n*delta;need-=n;
        if(!same){supplierUsed[d.supplier]-=n;supplierUsed[r.supplier]=(supplierUsed[r.supplier]||0)+n;}
        if(!need)break;
      }
    }
    return {rows:rows.sort((a,b)=>a.id-b.id),units,cost,cap,budget,unfilled:rows.reduce((a,r)=>a+Math.max(0,r.need-r.add),0)};
  }
  // Normalize each role against the team, choose up to four allowed jobs, retain current security.
  function staff(input){const a=input.map(c=>({...c,allowed:roles.filter(r=>c.allowed.includes(r)),proposed:[]}));const eligible=a.filter(c=>!c.fixed&&!c.security);const top=Object.fromEntries(roles.map(r=>[r,Math.max(1e-9,...eligible.map(c=>Number(c.score[r])||0))]));
    const value=(c,r)=>(Number(c.score[r])||0)/top[r]*(1+Math.min(.15,Math.max(-.15,(Number(c.likes?.[r])||0)/100)));
    for(const c of eligible)c.proposed=c.allowed.slice().sort((r,t)=>value(c,t)-value(c,r)||roles.indexOf(r)-roles.indexOf(t)).slice(0,4);
    // Ensure role coverage where possible without exceeding role count or assigning forbidden jobs.
    const cover=()=>Object.fromEntries(roles.map(r=>[r,eligible.filter(c=>c.proposed.includes(r)).length]));
    for(const role of roles){const cc=cover();if(cc[role])continue;let best=null;for(const c of eligible){if(!c.allowed.includes(role))continue;if(c.proposed.length<4){best={c,drop:null,loss:-1};break;}for(const drop of c.proposed){if(cc[drop]<=1)continue;const loss=value(c,drop)-value(c,role);if(!best||loss<best.loss)best={c,drop,loss};}}if(best){best.c.proposed=best.c.proposed.filter(r=>r!==best.drop);best.c.proposed.push(role);}}
    for(const c of a){if(c.fixed||c.security)c.proposed=(c.current||[]).slice();c.proposed.sort((r,t)=>roles.indexOf(r)-roles.indexOf(t));}return {rows:a,coverage:cover()};
  }
  function stats(s){const days=Object.entries(s.financials||{}).filter(([d,x])=>/^\d+$/.test(d)&&+d<=+s.data.dayCount&&x&&finite(x.netProfit)).sort((a,b)=>+b[0]-+a[0]).slice(0,7).reverse().map(([d,x])=>({day:+d,profit:x.netProfit,revenue:finite(x.goodsIncome)?x.goodsIncome:null,goodsCost:finite(x.goodsCost)?x.goodsCost:null}));const h=history(s).slice(0,7);let possible=0,observed=0;for(const r of h)for(const [id,num] of Object.entries(r.sold)){if(num>0){observed++;if(r.stock[id]===0)possible++;}}return {days,mean:days.length?days.reduce((n,x)=>n+x.profit,0)/days.length:null,possible,observed,salesDays:h.length};}
  return {roles,lastDay,record,history,plan,staff,stats};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Kin11Core;
