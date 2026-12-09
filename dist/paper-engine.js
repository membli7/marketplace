'use strict';
(function(root){
  const WARM=32, CAP=20000;
  const defaults=Object.freeze({capital:1000,allocation:25,fee:10,slip:5,stop:1.5,halt:6,mode:'adaptive'});
  function config(o={}){
    const p={...defaults,...o};
    for(const [k,min,max] of [['capital',1,1e7],['allocation',1,100],['fee',0,500],['slip',0,500],['stop',0.1,30],['halt',0.2,90]]){
      if(!Number.isFinite(p[k])||p[k]<min||p[k]>max)throw Error(k+' must be between '+min+' and '+max+'.');
    }
    if(!['adaptive','trend'].includes(p.mode))throw Error('Choose a supported strategy.');
    return p;
  }
  function validate(rows){
    if(!Array.isArray(rows)||rows.length<WARM+2||rows.length>CAP)throw Error('Provide between '+(WARM+2)+' and '+CAP+' price bars.');
    for(let i=0;i<rows.length;i++){
      const b=rows[i];
      if(!Number.isSafeInteger(b.t)||b.t<946684800000||b.t>4102444800000||
        (i&&b.t<=rows[i-1].t)||![b.o,b.h,b.l,b.c].every(v=>Number.isFinite(v)&&v>=1e-12&&v<=1e12)||
        b.h<Math.max(b.o,b.c,b.l)||b.l>Math.min(b.o,b.c))throw Error('Invalid prices, duplicate or out-of-order timestamp at bar '+(i+1)+'.');
    }
    return rows;
  }
  function parseCSV(text){
    const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
    if(lines.length>CAP+1)throw Error('CSV has too many rows.');
    const cells=line=>line.split(',').map(s=>s.trim().replace(/^"([^"]*)"$/,'$1'));
    const h=cells(lines.shift()).map(s=>s.toLowerCase());
    const ts=['time','timestamp','date'].map(k=>h.indexOf(k)).find(i=>i!==-1);
    const cols=['open','high','low','close'].map(k=>h.indexOf(k));
    if(ts===undefined||cols.some(i=>i===-1))throw Error('CSV needs time (UTC ISO, epoch seconds or milliseconds), open, high, low and close.');
    return validate(lines.filter(line=>line.trim()).map(line=>{
      const z=cells(line), raw=z[ts]||'';
      let t=NaN;
      if(/^\d{10}$/.test(raw))t=Number(raw)*1000;
      else if(/^\d{13}$/.test(raw))t=Number(raw);
      else if(/^\d{4}-\d\d-\d\d$|^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/i.test(raw))t=Date.parse(raw);
      const [o,h,l,c]=cols.map(i=>Number(z[i]));
      return {t,o,h,l,c};
    }));
  }
  function classify(b,i){
    const mean=(n,key='c')=>{let s=0;for(let j=i+1-n;j<=i;j++)s+=b[j][key];return s/n};
    const c=b[i].c, mid=mean(24), fast=mean(8);
    let tr=0,path=0;
    for(let j=i-13;j<=i;j++)tr+=Math.max(b[j].h-b[j].l,Math.abs(b[j].h-b[j-1].c),Math.abs(b[j].l-b[j-1].c));
    for(let j=i-7;j<=i;j++)path+=Math.abs(b[j].c-b[j-1].c);
    const atr=tr/14, move=c-b[i-8].c;
    const gap=atr?(fast-mid)/atr:0, dev=atr?(c-mid)/atr:0, efficiency=path?Math.abs(move)/path:0;
    let state='UNCLEAR';
    if(atr&&gap>=0.5&&move>0&&efficiency>=0.40)state='TREND UP';
    else if(atr&&gap<=-0.5&&move<0&&efficiency>=0.40)state='TREND DOWN';
    else if(atr&&Math.abs(gap)<=0.65&&efficiency<=0.34&&atr/c<=0.02)state='RANGE';
    return {state,gap,dev,efficiency};
  }
  function replay(rows,options={}){
    const b=validate(rows), p=config(options), f=p.fee/10000, sl=p.slip/10000;
    let cash=p.capital, q=0, entry=0, entryCost=0, play='', peak=cash, maxDD=0;
    let halted=false, pending=null, fees=0, slipCost=0, trades=0, wins=0, skips=0;
    const out=[], t0=b[WARM].o, benchmarkBudget=p.capital*p.allocation/100;
    const benchCash=p.capital-benchmarkBudget, benchQ=benchmarkBudget/(t0*(1+sl)*(1+f));
    for(let i=WARM;i<b.length;i++){
      const bar=b[i];
      let fill=null;
      if(pending?.side==='BUY'){
        const price=bar.o*(1+sl), size=(cash*p.allocation/100)/(price*(1+f)), fee=size*price*f;
        q=size;entry=price;entryCost=size*price+fee;cash-=entryCost;play=pending.play;
        fees+=fee;const s=size*(price-bar.o);slipCost+=s;
        fill={side:'BUY',price,q:size,fee,slippage:s,signalTime:pending.signalTime,realized:null};
      }else if(pending?.side==='SELL'){
        const price=bar.o*(1-sl), fee=q*price*f, net=q*price-fee, realized=net-entryCost;
        fees+=fee;const s=q*(bar.o-price);slipCost+=s;cash+=net;trades++;if(realized>0)wins++;
        fill={side:'SELL',price,q,fee,slippage:s,signalTime:pending.signalTime,realized};q=0;play='';
      }
      pending=null;
      const liveValue=q*bar.c*(1-sl)*(1-f), equity=cash+liveValue;
      const baseline=benchCash+benchQ*bar.c*(1-sl)*(1-f);
      peak=Math.max(peak,equity);
      const dd=(peak-equity)/peak*100;maxDD=Math.max(maxDD,dd);if(dd>=p.halt)halted=true;
      const m=classify(b,i);
      let action=q?'HOLD':'SKIP', reason;
      if(q){
        const loss=100*(bar.c/entry-1);
        if(halted){action='SELL';reason='Account drawdown threshold reached.'}
        else if(loss<=-p.stop){action='SELL';reason='Close crossed the loss threshold.'}
        else if(m.state==='TREND DOWN'){action='SELL';reason='Downtrend detected; this desk stays long or in cash.'}
        else if(play==='range'&&(m.dev>=0||m.state!=='RANGE')){action='SELL';reason='Range trade reached its mean or the range ended.'}
        else if(play==='trend'&&(m.gap<=0||m.state==='RANGE')){action='SELL';reason='Trend weakened or shifted into a range.'}
        else reason='No exit rule triggered.';
      }else{
        if(halted)reason='Drawdown limit reached; new entries are paused.';
        else if(m.state==='TREND UP'){action='BUY';reason='Uptrend confirmed by distance and directional movement.'}
        else if(p.mode==='adaptive'&&m.state==='RANGE'&&m.dev<=-0.9){action='BUY';reason='Range setup: close is below its recent mean.'}
        else if(m.state==='RANGE')reason=p.mode==='adaptive'?'Range detected, but no discounted entry.':'Range ignored in trend-only mode.';
        else if(m.state==='TREND DOWN')reason='Downtrend; no shorting in this spot model.';
        else reason='Mixed evidence; no position opened.';
      }
      if(action==='BUY'||action==='SELL')pending={side:action,play:m.state==='RANGE'?'range':'trend',signalTime:bar.t};
      if(action==='SKIP')skips++;
      out.push({i,t:bar.t,close:bar.c,...m,action,reason,fill,cash,q,equity,baseline,dd,maxDD,fees,slipCost,trades,wins,skips,halted});
    }
    return {p, rows:out};
  }
  function practice(){
    let z=91, prev=100;
    return Array.from({length:430},(_,i)=>{
      z=(Math.imul(z,1664525)+1013904223)>>>0;
      const cycle=Math.floor(i/75)%5, shock=(z/4294967296-0.5)*0.006;
      const trend=[.0021,0,-.0023,0,.001][cycle], wave=cycle===1||cycle===3?Math.sin(i*0.65)*0.002:0;
      const o=prev,hair=.0015,c=o*(1+trend+wave+shock);prev=c;
      return {t:Date.UTC(2026,0,1)+900000*i,o,c,h:Math.max(o,c)*(1+hair),l:Math.min(o,c)*(1-hair)};
    });
  }
  function csv(run,n,interval){
    const head='bar_open_utc,bar_close_utc,close,regime,decision,reason,fill_at_bar_open,fill_signal_bar_open_utc,simulated_fill_price,filled_units,fill_fee,fill_slippage,trade_net,cash,units,liquidation_value,passive_value,drawdown_pct';
    const s=run.rows.slice(0,n+1).map(r=>{
      const quote=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
      const iso=t=>new Date(t).toISOString();
      return [iso(r.t),interval?iso(r.t+interval):'',r.close,r.state,r.action,r.reason,r.fill?.side,
        r.fill?iso(r.fill.signalTime):'',r.fill?.price,r.fill?.q,r.fill?.fee,r.fill?.slippage,r.fill?.realized,
        r.cash,r.q,r.equity,r.baseline,r.dd].map(quote).join(',');
    });
    return [head,...s].join('\n')+'\n';
  }
  function orderPreview({pair,side,units,limit,fee,cap}){
    const symbol=String(pair).trim().toUpperCase().replace('/','-');
    if(!/^[A-Z0-9]{2,12}-[A-Z0-9]{2,12}$/.test(symbol)||symbol.split('-')[0]===symbol.split('-')[1]||
       !['buy','sell'].includes(side)||![units,limit,fee,cap].every(Number.isFinite)||
       units<1e-12||units>1e9||limit<1e-12||limit>1e12||fee<0||fee>500||cap<1e-12||cap>1e7){
      throw Error('Enter a valid pair, side, units, limit price, fee and maximum value.');
    }
    const gross=units*limit,cost=gross*fee/10000;
    const estimate=side==='buy'?gross+cost:gross-cost;
    const used=side==='buy'?estimate:gross;
    return {symbol,side,units,limit,gross,cost,estimate,cap,over:used>cap+Number.EPSILON*Math.max(cap,used)*4};
  }
  const api={WARM, defaults, validate, parseCSV, replay, practice, csv, orderPreview};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.MarketplacePaper=api;
})(globalThis);
