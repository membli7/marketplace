'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {scenario}=require('../dist/risk-engine');
const base={entry:100,stop:95,target:110,units:2,fees:2};
test('existing long scenario includes fees on both outcomes',()=>{
  const s=scenario(base);
  assert.equal(s.downside,12);assert.equal(s.upside,18);assert.equal(s.breakEven,101);assert.equal(s.ratio,1.5);
});
test('short scenario reverses price exposure and break-even direction',()=>{
  const s=scenario({...base,side:'short',stop:105,target:90});
  assert.equal(s.downside,12);assert.equal(s.upside,18);assert.equal(s.breakEven,99);
});
test('risk sizing reserves fixed fees within the requested budget',()=>{
  for(const values of [base,{...base,side:'short',stop:105,target:90}]){
    const s=scenario({...values,balance:1000,risk:1,units:undefined});
    assert.equal(s.units,1.6);assert.equal(s.downside,10);assert.equal(s.budget,10);
  }
});
test('invalid geometry, partial risk inputs and nonfinite results are rejected',()=>{
  for(const patch of [{side:'sell'},{stop:100},{target:90},{units:0},{entry:Infinity},{fees:-1},{balance:1000},{risk:1},{balance:1000,risk:101},{balance:100,risk:1},{units:1e308}])assert.throws(()=>scenario({...base,...patch}));
  assert.throws(()=>scenario({...base,side:'short',stop:105,target:90,fees:201}));
});
test('a target that fails to cover fees remains a visible loss',()=>{
  assert.equal(scenario({...base,fees:25}).upside,-5);
});

function app(hash='', storage={}){
  const elements=new Map(),sections=['work','markets','assistant','paper','shops','imports'].map(id=>({id,hidden:false}));
  function node(tag){return {tag,value:'',children:[],classList:{toggle(){}},setAttribute(key,value){this[key]=value},append(...items){this.children.push(...items)},replaceChildren(...items){this.children=items},set textContent(v){this.text=v;this.children=[]},get textContent(){return this.text||''}}}
  const get=id=>{if(!elements.has(id))elements.set(id,sections.find(s=>s.id===id)||node('div'));return elements.get(id)};
  let requests=0;
  const context={document:{getElementById:get,createElement:node,querySelectorAll:q=>q==='main section'?sections:[]},location:{hash},localStorage:{getItem(key){return JSON.stringify(storage[key])}},window:{addEventListener(){}},MarketplaceRisk:{scenario},fetch(){requests++;return Promise.reject(Error('offline'))},AbortSignal,alert(){}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../dist/app.js'),'utf8'),context);
  return {get,sections,requests,context};
}
test('default and unknown routes open markets; existing routes remain reachable',()=>{
  for(const hash of ['', '#unknown','#markets','#assistant','#paper','#shops','#imports']){
    const a=app(hash),expected=hash&&hash!=='#unknown'?hash.slice(1):'markets';
    assert.deepEqual(a.sections.filter(s=>!s.hidden).map(s=>s.id),[expected]);assert.equal(a.requests,0);
  }
  assert.equal(app('#work').requests,1);
});
test('planner UI submits short risk sizing and clears stale results',()=>{
  const {get}=app('#assistant');
  for(const [id,value] of Object.entries({'plan-side':'short',entry:100,stop:105,target:90,fees:2,balance:1000,risk:1,units:''}))get(id).value=String(value);
  get('plan').onsubmit({preventDefault(){}});
  assert.match(get('analysis').children.map(n=>n.textContent).join('\n'),/Position size: 1.6 units/);
  get('plan').oninput();assert.match(get('analysis').textContent,/Inputs changed/);
  get('stop').value='90';get('plan').onsubmit({preventDefault(){}});
  assert.match(get('analysis').textContent,/stop on the loss side/);
});

test('risk sizing avoids intermediate overflow for a representable scenario', () => {
  const s = scenario({entry:1, stop:0.5, target:2, balance:1e308, risk:10});
  assert.ok(Math.abs(s.budget / 1e307 - 1) <= Number.EPSILON);
  assert.equal(s.units, s.budget / 0.5);
});

test('risk sizing bypasses native units validation until manual sizing resumes', () => {
  const {get} = app('#assistant');
  get('units').value = '-1';
  get('balance').value = '1000';
  get('risk').value = '1';
  get('plan').oninput();
  assert.equal(get('units').disabled, true);
  get('risk').value = '';
  get('plan').oninput();
  assert.equal(get('units').disabled, false);
});

test('target at break-even covers fees without reporting a loss', () => {
  const {get} = app('#assistant');
  for (const [key,value] of Object.entries({...base, side:'long', fees:20})) {
    get(key === 'side' ? 'plan-side' : key).value = String(value);
  }
  get('plan').onsubmit({preventDefault() {}});
  const output = get('analysis').children.map(n => n.textContent).join('\n');
  assert.match(output, /Net result at your target: 0/);
  assert.doesNotMatch(output, /does not cover/);
});

test('chart code runs in a fixed external frame', () => {
  const {get} = app();
  const chart = get('chart').children;
  const frame = chart.find(n => n.tag === 'iframe');
  assert.equal(new URL(frame.src).origin, 'https://www.tradingview-widget.com');
  assert.equal(frame.sandbox, 'allow-scripts allow-same-origin');
  assert.equal(frame.referrerPolicy, 'no-referrer');
  assert.equal(chart.some(n => n.tag === 'script'), false);
});

test('malformed saved data does not prevent navigation or hide valid captures', () => {
  const record = {format:'marketplace-reader-v1',kind:'Market',title:'Quote',text:'Test',
    source:'https://example.org/',capturedAt:'2026-12-09T12:00:00Z'};
  const {get} = app('', {'mp.watch':{},'mp.captures':[null,{},record]});
  assert.equal(get('chart').children[0].textContent, 'NASDAQ:AAPL');
  assert.equal(get('captures').children.length, 1);
  assert.equal(app('#imports', {'mp.captures':{}}).get('imports').hidden, false);
});
