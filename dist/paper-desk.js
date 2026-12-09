'use strict';
(function(){
  const engine=globalThis.MarketplacePaper, $=id=>document.getElementById('pd-'+id);
  if(!engine||!$('form'))return;
  const date=new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const day=new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',dateStyle:'medium'});
  const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2});
  const pct=x=>(x>0?'+':'')+x.toFixed(2)+'%';
  const step=900000, utc=(x,f=day)=>f.format(new Date(x));
  let result=null,current=null,uploaded=null,request=0,dirty=false;
  const historyCache=new Map();
  function note(message,error=false){$('status').textContent=message;$('status').classList.toggle('pd-error',error)}
  function options(){
    const p={mode:$('mode').value};
    for(const k of ['capital','allocation','fee','slip','stop','halt'])p[k]=$(k).valueAsNumber;
    return p;
  }
  async function readSource(name){
    if(name==='practice')return {bars:engine.practice(),label:'Synthetic practice data',interval:step};
    if(name==='csv'){
      if(!uploaded)throw Error('Import a candle CSV first.');
      return uploaded;
    }
    if(!/^(rolling-)?(BTC|ETH)-USD$/.test(name))throw Error('Choose a supported market.');
    const live=name.startsWith('rolling-'), pair=name.replace('rolling-','');
    if(!live&&historyCache.has(pair))return historyCache.get(pair);
    const end=live?Math.floor((Date.now()-10000)/step)*step:Date.UTC(2026,10,10);
    const start=end-9*86400000, found=new Map();
    await Promise.all([0,1,2].map(async i=>{
      const lo=start+i*3*86400000, hi=lo+3*86400000;
      const args=new URLSearchParams({granularity:'900',start:new Date(lo).toISOString(),end:new Date(hi).toISOString()});
      const r=await fetch('https://api.exchange.coinbase.com/products/'+pair+'/candles?'+args,{signal:AbortSignal.timeout(12000),credentials:'omit',referrerPolicy:'no-referrer'});
      if(!r.ok)throw Error('Coinbase returned HTTP '+r.status+'.');
      const raw=await r.json();
      if(!Array.isArray(raw)||!raw.every(a=>Array.isArray(a)&&a.length>=5))throw Error('Unexpected response from Coinbase.');
      for(const [time,l,h,o,c] of raw){const t=Number(time)*1000;if(t>=lo&&t<hi)found.set(t,{t,o,h,l,c});}
    }));
    const bars=engine.validate([...found.values()].sort((a,b)=>a.t-b.t));
    const misses=Math.round((end-start)/step)-bars.length;
    const data={bars,label:pair+' · Coinbase 15-minute spot '+(live?'· latest available closed bars':'· fixed window'),interval:step,misses,live};
    if(!live)historyCache.set(pair,data);return data;
  }
  function clear(){result=null;current=null;$('dataset').textContent='';$('results').hidden=true}
  async function make(){
    if(!$('form').reportValidity())return;
    const id=++request,name=$('source').value,p=options();
    dirty=false;$('run').disabled=true;clear();note('Loading data and replaying decisions…');
    try{
      const data=await readSource(name);
      if(id!==request)return;
      const run=engine.replay(data.bars,p);
      current=data;result=run;$('results').hidden=false;
      const first=data.bars[0],last=data.bars[data.bars.length-1];
      $('dataset').textContent=data.label+' · '+utc(first.t)+' to '+utc(last.t)+' UTC · '+data.bars.length.toLocaleString()+' bars'+(data.misses?' · '+data.misses+' missing (not filled)':'');
      $('step').max=String(run.rows.length-1);
      move(run.rows.length-1);
      note(dirty?'Replay complete using the previous settings. Run again to apply the changes.':data.live?'Replay complete. Run again to fetch new closed bars. This is not an order feed.':'Replay complete. Drag the slider to inspect any decision.');
    }catch(err){
      if(id!==request)return;
      clear();const msg=err?.name==='TimeoutError'||err?.name==='TypeError'?'Price feed did not respond.':err.message||'Could not run the replay.';
      note(msg+(name==='csv'||name==='practice'?'':' Try again, import a CSV, or choose explicitly labeled practice data.'),true);
    }finally{if(id===request)$('run').disabled=false}
  }
  function updateSvg(rows,idx){
    const svg=$('svg'), ns='http://www.w3.org/2000/svg', x0=68,x1=704,y0=18,y1=193;
    const left=rows[0],end=rows[idx],len=idx+1;
    let lo=result.p.capital,hi=lo;
    for(let i=0;i<len;i++){const r=rows[i];lo=Math.min(lo,r.equity,r.baseline);hi=Math.max(hi,r.equity,r.baseline)}
    const pad=Math.max((hi-lo)*.08,hi*.002);lo-=pad;hi+=pad;
    const x=i=>x0+(x1-x0)*(idx?i/idx:0), y=v=>y1-(y1-y0)*(v-lo)/(hi-lo);
    const shape=(name,props,text)=>{const n=document.createElementNS(ns,name);for(const [k,v] of Object.entries(props))n.setAttribute(k,v);if(text)n.textContent=text;return n};
    svg.replaceChildren();
    for(let j=0;j<=4;j++){const yy=y1-j*(y1-y0)/4,v=lo+j*(hi-lo)/4;svg.append(shape('line',{x1:x0,y1:yy,x2:x1,y2:yy,stroke:'#31584a'}),shape('text',{x:8,y:yy+4},Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:2}).format(v)))}
    for(const [key,color,dash] of [['baseline','#f4cb76','4 4'],['equity','#b7ee8d','']]){
      const stride=Math.max(1,Math.floor(idx/640));let d='M'+x(0)+','+y(left[key]);
      for(let i=stride;i<idx;i+=stride)d+=' L'+x(i).toFixed(1)+','+y(rows[i][key]).toFixed(1);
      if(idx)d+=' L'+x(idx)+','+y(end[key]);
      svg.append(shape('path',{d,fill:'none',stroke:color,'stroke-width':2,'stroke-dasharray':dash}),shape('circle',{cx:x(idx),cy:y(end[key]),r:3,fill:color}));
    }
    svg.append(shape('text',{x:x0,y:213},utc(left.t,date)),...(idx?[shape('text',{x:x1,y:213,'text-anchor':'end'},utc(end.t,date))]:[]));
    svg.setAttribute('aria-label','Strategy '+usd.format(end.equity)+' and buy-and-hold '+usd.format(end.baseline)+' at the selected bar.');
  }
  function e(tag,value){const el=document.createElement(tag);if(value!=null)el.textContent=value;return el}
  function log(rows,idx){
    const shown=[];const filtered=$('fills').checked;
    for(let i=idx;i>=0&&shown.length<18;i--)if(!filtered||rows[i].fill)shown.push(rows[i]);
    const final=rows[idx];
    $('log-caption').textContent=(filtered?'Recent simulated executions':'Recent decisions at bar close')+' · '+final.skips.toLocaleString()+' no-entry decisions to this point. Export for the full trace.';
    $('log').replaceChildren(...shown.map(r=>{
      const li=e('li'), t=e('time',utc(r.t,date)+' UTC');t.dateTime=new Date(r.t).toISOString();
      const tag=e('b',filtered?r.fill.side:r.action);if(tag.textContent==='SELL')tag.className='pd-sell';
      const body=e('div',filtered?'Filled at the recorded open plus modeled costs.':r.reason);
      if(r.fill){
        const fill=r.fill;
        const txt='Paper '+fill.side.toLowerCase()+' at '+usd.format(fill.price)+' · Fee '+usd.format(fill.fee)+(fill.realized==null?'':' · Net '+usd.format(fill.realized));
        body.append(e('small',txt));
      }else if(r===rows[rows.length-1]&&['BUY','SELL'].includes(r.action)){
        body.append(e('small','No following bar: this signal was not executed.'));
      }
      li.append(t,tag,body);return li;
    }));
    if(!shown.length)$('log').append(e('li','No executions at this point.'));
  }
  function move(idx){
    if(!result)return;
    const rows=result.rows;
    idx=Math.max(0,Math.min(rows.length-1,idx));$('step').value=idx;
    const r=rows[idx],capital=result.p.capital,value=(r.equity/capital-1)*100,bench=(r.baseline/capital-1)*100;
    for(const [id,n] of [['return',value],['bench',bench]]){
      $(id).textContent=pct(n);$(id).className=n<0?'pd-bad':n>0?'pd-good':'';
    }
    $('bench-detail').textContent=result.p.allocation+'% allocation, rest in cash';
    $('equity').textContent=usd.format(r.equity)+' estimated exit value';
    $('dd').textContent=r.maxDD.toFixed(2)+'%';
    $('trades').textContent=r.trades.toLocaleString();
    $('wins').textContent=r.trades?(100*r.wins/r.trades).toFixed(0)+'% profitable after costs':'No completed round trips';
    $('date').textContent='Bar opened '+utc(r.t,date)+' UTC · '+(idx+1).toLocaleString()+' of '+rows.length.toLocaleString();
    $('step').setAttribute('aria-valuetext','Bar '+(idx+1)+' of '+rows.length+'; '+utc(r.t,date)+' UTC');
    $('state').textContent=r.halted?'DRAWDOWN PAUSE':r.state;
    $('costs').textContent='Fill costs: '+usd.format(r.fees+r.slipCost);
    $('prev').disabled=idx===0;$('next').disabled=idx===rows.length-1;$('all').disabled=idx===rows.length-1;
    updateSvg(rows,idx);log(rows,idx);
  }
  $('step').addEventListener('input',()=>move(Number($('step').value)));
  $('fills').addEventListener('change',()=>{if(result)log(result.rows,Number($('step').value))});
  for(const [id,get] of [['prev',()=>Number($('step').value)-1],['next',()=>Number($('step').value)+1],['all',()=>result.rows.length-1]])$(id).addEventListener('click',()=>move(get()));
  $('export').addEventListener('click',()=>{
    if(!result)return;
    const url=URL.createObjectURL(new Blob([engine.csv(result,Number($('step').value),current.interval)],{type:'text/csv'}));
    const a=e('a');a.href=url;a.download='marketplace-paper-decisions.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  });
  $('file').addEventListener('change',async ev=>{
    const file=ev.target.files[0];if(!file)return;
    try{
      if(file.size>4500000)throw Error('Choose a CSV smaller than 4.5 MB.');
      const bars=engine.parseCSV(await file.text());
      const interval=bars[1].t-bars[0].t;
      uploaded={bars,label:'Imported CSV · '+file.name,interval:bars.every((b,i)=>!i||b.t-bars[i-1].t===interval)?interval:null};
      const choice=$('source').querySelector('[value="csv"]');choice.disabled=false;choice.hidden=false;choice.selected=true;await make();
    }catch(err){note(err.message,true)}finally{ev.target.value=''}
  });
  $('form').addEventListener('submit',ev=>{ev.preventDefault();make()});
  $('form').addEventListener('change',()=>{dirty=true;if(result)note('Settings changed. Run again to apply them. The chart still shows the previous run.');});
  const ticket=$('order');
  ticket.addEventListener('input',()=>{$('order-summary').textContent=''});
  ticket.addEventListener('submit',ev=>{
    ev.preventDefault();
    try{
      const t=engine.orderPreview({pair:$('pair').value,side:$('side').value,units:$('units').valueAsNumber,
        limit:$('limit').valueAsNumber,fee:$('order-fee').valueAsNumber,cap:$('max-order').valueAsNumber});
      const q=t.symbol.split('-')[1], amount=n=>n.toLocaleString('en-US',{maximumSignificantDigits:10})+' '+q;
      $('order-summary').textContent=(t.over?'Over your cap. ':'Within your stated cap. ')+t.symbol+
        ' · Notional '+amount(t.gross)+' · Fee estimate '+amount(t.cost)+
        ' · '+(t.side==='buy'?'Estimated total debit ':'Estimated proceeds ')+amount(t.estimate)+'. Nothing was sent.';
    }catch(err){$('order-summary').textContent=err.message}
  });
  let started=false;
  function activate(){if(location.hash==='#paper'&&!started){started=true;make()}}
  window.addEventListener('hashchange',activate);activate();
})();
