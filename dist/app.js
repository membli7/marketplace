'use strict';
const $=id=>document.getElementById(id);
function node(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e}
function button(label,action){const b=node('button',label);b.onclick=action;return b}
function link(label,url){const a=node('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a}
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
function save(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{alert('Browser storage is full or unavailable. Your change could not be saved.');return false}}
let jobs=[],boardVersion=0,detailVersion=0,started=false;
function route(){const page=location.hash.slice(1);const section=[...document.querySelectorAll('main section')].find(s=>s.id===page)||$('markets');document.querySelectorAll('main section').forEach(s=>s.hidden=s!==section);document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+section.id));if(section.id==='work'&&!started){started=true;loadJobs()}if(section.id==='markets'&&!$('chart').firstChild)drawWatch()}
async function getJSON(url){const r=await fetch(url,{signal:AbortSignal.timeout(14000)});if(!r.ok)throw Error();return r.json()}
function boardUrl(){return 'https://boards-api.greenhouse.io/v1/boards/'+$('employer').value+'/jobs'}
async function loadJobs(){const version=++boardVersion;++detailVersion;jobs=[];$('jobs').replaceChildren();$('detail').replaceChildren();$('board').href='https://job-boards.greenhouse.io/'+$('employer').value;$('jobstatus').textContent='Checking the employer’s board…';
 try{const data=await getJSON(boardUrl()+'?departments=true');if(version!==boardVersion)return;if(!Array.isArray(data.jobs))throw Error();jobs=data.jobs;showJobs()}catch{if(version===boardVersion)$('jobstatus').textContent='The live board could not be reached. Open the employer board below to check openings directly.'}}
function showJobs(){const term=$('query').value.trim().toLowerCase();const rows=jobs.filter(j=>[j.title,j.location?.name,...(j.departments||[]).map(d=>d.name)].join(' ').toLowerCase().includes(term));$('jobstatus').textContent=rows.length+' matching openings from the employer’s Greenhouse board.';$('jobs').replaceChildren(...rows.map(j=>{const row=node('div');row.className='row';const info=node('div');info.append(node('strong',j.title),node('small',j.location?.name||'Location unspecified'));row.append(info,button('Requirements',()=>jobDetails(j)));return row}))}
function plain(html){const box=document.createElement('template');box.innerHTML=html;let fragment=box.content;if(!fragment.querySelector('*')){const unescaped=fragment.textContent;box.innerHTML=unescaped;fragment=box.content}fragment.querySelectorAll('style,script').forEach(e=>e.remove());fragment.querySelectorAll('p,li,br,h1,h2,h3,h4,div').forEach(e=>e.append('\n'));return fragment.textContent.trim()}
async function jobDetails(j){const version=++detailVersion;const box=node('article');box.append(node('h2',j.title),node('p',j.location?.name||'Location unspecified'));if(/^https:\/\//i.test(j.absolute_url))box.append(link('View posting and apply',j.absolute_url));const content=node('pre','Loading full job description…');box.append(content);$('detail').replaceChildren(box);box.scrollIntoView({block:'start'});try{const detail=await getJSON(boardUrl()+'/'+Number(j.id)+'?questions=true');if(version!==detailVersion)return;content.textContent=plain(detail.content||'')||'See the employer’s posting for requirements.';const qs=(detail.questions||[]).filter(q=>q.required);if(qs.length)box.append(node('h3','Required application fields'),node('pre',qs.map(q=>'• '+q.label).join('\n')))}catch{if(version===detailVersion)content.textContent='Open the employer posting above for full requirements and application instructions.'}}
$('employer').onchange=loadJobs;$('refresh').onclick=loadJobs;$('query').oninput=()=>{if(jobs.length)showJobs()};
const defaultWatch=['NASDAQ:AAPL','NYSE:IBM','NSEKE:SCOM'];
const storedWatch=read('mp.watch',defaultWatch);
let watch=Array.isArray(storedWatch) ? storedWatch.filter(s=>typeof s==='string' && /^[A-Z0-9_]+:[A-Z0-9._!-]+$/i.test(s)) : defaultWatch;
let current=watch[0];
function drawWatch(){
  $('watch').replaceChildren(...watch.map(s=>button(s,()=>{current=s;drawWatch()})));
  const chart=$('chart');
  chart.replaceChildren();
  if(!current){chart.append(node('p','Add a ticker to view its chart.'));return}
  const frame=node('iframe');
  frame.title=current+' TradingView chart';
  frame.height=410;
  frame.referrerPolicy='no-referrer';
  frame.setAttribute('sandbox','allow-scripts allow-same-origin');
  const settings={width:'100%',height:410,symbol:current,interval:'D',timezone:'Africa/Nairobi',theme:'light',allow_symbol_change:false,style:'1'};
  frame.src='https://www.tradingview-widget.com/embed-widget/advanced-chart/?locale=en#'+encodeURIComponent(JSON.stringify(settings));
  chart.append(node('h2',current),link('Open chart on TradingView','https://www.tradingview.com/chart/?symbol='+encodeURIComponent(current)),node('p','Prices and delays depend on exchange coverage.'),frame,
    button('Remove from watchlist',()=>{
      const next=watch.filter(s=>s!==current);
      if(save('mp.watch',next)){watch=next;current=watch[0];drawWatch()}
    }));
}
$('addstock').onsubmit=e=>{e.preventDefault();const symbol=$('ticker').value.trim().toUpperCase();const next=[...new Set([...watch,symbol])];if(save('mp.watch',next)){watch=next;current=symbol;$('ticker').value='';drawWatch()}};
const sideLabel=node('label','Scenario side'),sideInput=node('select');sideInput.id='plan-side';
for(const value of ['long','short']){const option=node('option',value==='long'?'Long':'Short');option.value=value;sideInput.append(option)}sideLabel.append(sideInput);$('plan').append(sideLabel);
for(const [id,label,defaultValue] of [['entry','Entry price',''],['stop','Stop price',''],['target','Target price',''],['units','Units (unless risk sizing)','1'],['fees','Total round-trip fees','0'],['balance','Account balance (optional)',''],['risk','Risk % (optional)','']]){const l=node('label',label),i=node('input');i.id=id;i.type='number';i.min=id==='fees'?'0':'0.00000001';i.step='any';i.value=defaultValue;i.required=!['balance','risk','units'].includes(id);if(id==='risk')i.max='100';l.append(i);$('plan').append(l)}$('plan').append(node('button','Analyze trade'));
$('plan').oninput=()=>{
 $('units').disabled=!!($('balance').value && $('risk').value);$('analysis').textContent='Inputs changed. Analyze trade to update the scenario.'};
$('plan').onsubmit=e=>{
 e.preventDefault();const box=$('analysis');
 try{
  const inputs={side:$('plan-side').value};
  for(const id of ['entry','stop','target','units','fees','balance','risk'])inputs[id]=$(id).value.trim()===''?undefined:Number($(id).value);
  const s=MarketplaceRisk.scenario(inputs),fmt=n=>n.toLocaleString(undefined,{maximumSignificantDigits:10});
  box.replaceChildren(node('h2','Scenario review · '+inputs.side),node('p','Position size: '+fmt(s.units)+' units · Entry notional: '+fmt(s.notional)),node('p','Break-even price per unit: '+fmt(s.breakEven)),node('p','Planned loss at your stop: '+fmt(s.downside)+' · Net result at your target: '+fmt(s.upside)),node('p','Reward-to-risk ratio: '+fmt(s.ratio)),node('p',s.budget===null?'Uses your entered units.':'Risk budget: '+fmt(s.budget)+' including total fees; calculated units replace the entered units.'),node('p','Assumes fills at your entered prices and fixed total fees. Fractional units may need rounding down to the instrument’s allowed size. Gaps, slippage, borrowing costs and taxes can change the outcome.'));
  if(s.upside<0)box.append(node('p','The target does not cover your total fees.'));
 }catch(err){box.textContent=err.message}
};
const shops=[['Jumia Kenya','https://www.jumia.co.ke/catalog/?q='],['eBay','https://www.ebay.com/sch/i.html?_nkw='],['Amazon','https://www.amazon.com/s?k='],['Etsy','https://www.etsy.com/search?q='],['Jiji Kenya','https://jiji.co.ke/search?query=']];function shopLinks(){$('shopslist').replaceChildren(...shops.map(([name,url])=>link(name,url+encodeURIComponent($('product').value.trim()))))}$('product').oninput=shopLinks;shopLinks();
const storedCaptures=read('mp.captures',[]);
let captures=Array.isArray(storedCaptures) ? storedCaptures.filter(valid) : [];
function valid(r){return r&&r.format==='marketplace-reader-v1'&&['Job','Market','Shopping'].includes(r.kind)&&typeof r.title==='string'&&r.title.trim()&&r.title.length<=200&&typeof r.text==='string'&&r.text.trim()&&r.text.length<=60000&&typeof r.source==='string'&&/^https?:\/\//i.test(r.source)&&Number.isFinite(Date.parse(r.capturedAt))}
function captureCard(r){const box=node('article'),d=node('details');d.append(node('summary','Read captured text'),node('pre',r.text));box.append(node('small',r.kind+' · Captured '+new Date(r.capturedAt).toLocaleString()),node('h2',r.title),link('Open source page',r.source),d);return box}
function showCaptures(){$('captures').replaceChildren(...captures.map((r,i)=>{const box=captureCard(r);box.append(button('Remove capture',()=>{const next=captures.filter((_,index)=>index!==i);if(save('mp.captures',next)){captures=next;showCaptures()}}));return box}))}
function reviewCapture(r){const review=$('review');review.replaceChildren();const box=captureCard(r);box.append(button('Save in this browser',()=>{const next=[r,...captures.filter(c=>c.source!==r.source||c.capturedAt!==r.capturedAt)];if(save('mp.captures',next)){captures=next;review.replaceChildren();showCaptures()}}),button('Discard',()=>review.replaceChildren()));review.append(box)}
$('receive').onclick=async()=>{
 const status=$('transfer');
 try{
  if(!globalThis.chrome?.runtime?.sendMessage)throw Error();
  const result=await chrome.runtime.sendMessage('lljoedbokilmonkaldpcfdjedaaddaie',{action:'read-reviewed'});
  if(!valid(result?.record)){status.textContent='No recent capture. Open the reader on a page and choose Send to Marketplace.';return}
  reviewCapture(result.record);status.textContent='Capture received. Review it below before saving.';
 }catch{status.textContent='Install Marketplace Reader in this Chrome profile, or import a capture file below.'}
};
$('file').onchange=async e=>{const file=e.target.files[0];const review=$('review');review.replaceChildren();if(!file)return;try{if(file.size>500000)throw Error();const r=JSON.parse(await file.text());if(!valid(r))throw Error();reviewCapture(r)}catch{review.textContent='Choose a valid capture exported by Marketplace Reader.'}finally{$('file').value=''}};
showCaptures();window.addEventListener('hashchange',route);route();
