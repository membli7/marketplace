'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {replay,practice,WARM,parseCSV,csv,orderPreview}=require('../dist/paper-engine');
const close=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,a+' != '+b);
test('replay produces deterministic trades, skips, fees and a hold benchmark',()=>{
  const a=replay(practice()),b=replay(practice()),e=a.rows.at(-1);
  assert.deepEqual(a,b); assert.ok(e.trades>0&&e.skips>0&&e.fees>0);
  assert.ok(e.maxDD>0&&e.baseline>0&&e.equity>0);
});
test('previous decisions do not read future bars',()=>{
  const bars=practice(), short=replay(bars.slice(0,120)), long=replay(bars);
  assert.deepEqual(short.rows,long.rows.slice(0,short.rows.length));
});
test('all fills occur at a later bar open with adverse slippage and the stated fee',()=>{
  const bars=practice(),run=replay(bars,{fee:5,slip:5});
  for(const r of run.rows.filter(r=>r.fill)){
    assert.equal(r.fill.signalTime,bars[r.i-1].t);
    assert.ok(r.t>r.fill.signalTime);
    assert.equal(r.fill.price,bars[r.i].o*(1+(r.fill.side==='BUY'?1:-1)*.0005));
    close(r.fill.fee,r.fill.q*r.fill.price*.0005);
    assert.ok(r.cash>=-1e-7&&r.q>=0);
  }
});
test('a signal on the final candle does not fabricate a fill',()=>{
  const bars=practice(), signal=replay(bars).rows.find(r=>r.i>WARM&&r.action==='BUY');
  const without=replay(bars.slice(0,signal.i+1)), withNext=replay(bars.slice(0,signal.i+2));
  assert.equal(without.rows.at(-1).action,'BUY');
  assert.equal(without.rows.at(-1).fill,null);
  assert.equal(withNext.rows.at(-1).fill.side,'BUY');
});
test('adverse fills and fees can turn a small apparent gain into a net loss',()=>{
  const b=practice(), defaultRun=replay(b,{fee:5,slip:5});
  const firstBuy=defaultRun.rows.find(r=>r.fill?.side==='BUY').i;
  const entryCost=100*1.0005*1.0005;
  b[firstBuy]={...b[firstBuy],o:100,h:102,l:98,c:98};
  b[firstBuy+1]={...b[firstBuy+1],o:100.1,h:102,l:97,c:100.1};
  const run=replay(b,{fee:5,slip:5,allocation:100,capital:entryCost,stop:1});
  const buy=run.rows.find(r=>r.fill?.side==='BUY'),sell=run.rows.find(r=>r.fill?.side==='SELL');
  assert.equal(buy.i,firstBuy);close(buy.fill.q,1);assert.equal(sell.i,firstBuy+1);
  close(sell.fill.realized,-0.100099975);
});
test('a drawdown pause blocks all later entries',()=>{
  const run=replay(practice(),{halt:.2,allocation:100,fee:50,slip:50});
  const i=run.rows.findIndex(r=>r.halted);
  assert.ok(i>=0);assert.ok(run.rows.slice(i).every(r=>r.action!=='BUY'));
});
test('CSV validation rejects duplicate timestamps, malformed prices and short series',()=>{
  const bars=practice().slice(0,WARM+10), body=bars.map(r=>[new Date(r.t).toISOString(),r.o,r.h,r.l,r.c].join(',')).join('\n');
  const table='time,open,high,low,close\n'+body;
  assert.deepEqual(parseCSV(table),bars);
  assert.throws(()=>parseCSV(table+'\n'+body.split('\n').at(-1)),/duplicate/);
  assert.throws(()=>parseCSV(table.replace(/,100,/,',bad,')),/Invalid prices/);
  assert.throws(()=>parseCSV(table.split('\n').slice(0,3).join('\n')),/Provide between/);
});
test('export contains the visible replay prefix and distinguishes signal from fill',()=>{
  const run=replay(practice()); const partial=csv(run,3,900000);
  assert.equal(partial.trim().split('\n').length,5);
  assert.match(partial,/fill_signal_bar_open_utc/);
});
test('order review adds the buy fee, subtracts the sell fee and rejects over-cap orders',()=>{
  const o={pair:'btc/usd',side:'buy',units:.5,limit:100,fee:20,cap:50};
  const buy=orderPreview(o);assert.equal(buy.symbol,'BTC-USD');close(buy.estimate,50.1);assert.equal(buy.over,true);
  const sell=orderPreview({...o,side:'sell'});close(sell.estimate,49.9);assert.equal(sell.over,false);
  assert.throws(()=>orderPreview({...o,pair:'BTC-BTC'}),/valid pair/);
});
test('passive benchmark buys with a matched allocation and holds the rest in cash',()=>{
  const b=practice(),p={capital:1000,allocation:25,fee:10,slip:5}, first=replay(b,p).rows[0];
  const q=250/(b[WARM].o*1.0005*1.001);
  close(first.baseline,750+q*b[WARM].c*.9995*.999);
});
