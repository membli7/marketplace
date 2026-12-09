'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const partner = fs.readFileSync(path.join(__dirname, '../dist/partner.js'), 'utf8');

function element(_tag, textContent = '') {
  return {
    value: '',
    textContent,
    children: [],
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    querySelector() { return this.submitButton ||= element('button'); },
    focus() {},
    removeAttribute(name) { delete this[name]; },
  };
}

function partnerUI(overrides = {}) {
  const fields = new Map();
  const $ = id => {
    if (!fields.has(id)) fields.set(id, element('div'));
    return fields.get(id);
  };
  vm.runInNewContext(partner, {$, node: element, navigator: {}, setTimeout:fn=>setTimeout(fn,1), clearTimeout, MarketplaceRisk:require('../dist/risk-engine'), window: {addEventListener() {}}, ...overrides});
  return $;
}

async function askForSpread(screenText, question='What is the spread?', LanguageModel) {
  const $ = partnerUI({LanguageModel});
  $('evidence').value = screenText;
  $('question').value = question;
  await $('askpartner').onsubmit({preventDefault() {}});
  assert.equal($('askpartner').querySelector('button').disabled,false);
  return $('dialogue').children[0].children[1].textContent;
}

test('screen review uses the shared risk engine for entry, stop and target',async()=>{
  assert.match(await askForSpread('Entry: 100 Stop: 95 Target: 110','What is my risk?'),/downside is 5 per unit and the upside is 10/);
  assert.match(await askForSpread('Entry: 100 Stop: 105 Target: 110','What is my risk?'),/opposite sides of entry/);
});

test('unresponsive on-device AI falls back to the local quote review',async()=>{
  assert.match(await askForSpread('Bid: 99 Ask: 100','What is the spread?',{availability:()=>new Promise(()=>{})}),/spread is 1 per unit/);
  let destroyed=false;
  assert.match(await askForSpread('Bid: 99 Ask: 100','What is the spread?',{availability:async()=> 'available',create:async()=>({prompt:()=>new Promise(()=>{}),destroy(){destroyed=true;}})}),/spread is 1 per unit/);
  assert.equal(destroyed,true);
});

const good = [
  ['sentence punctuation', 'Bid: 99.8. Ask: 100.2.', /spread is 0\.4 per unit/],
  ['comma between values', 'Bid: 99.8, Ask: 100.2', /spread is 0\.4 per unit/],
  ['plain multiline values', 'Bid: 99.8\nAsk: 100.2', /spread is 0\.4 per unit/],
  ['currency symbols and OCR line breaks', 'Symbol: TEST\nBid:\n$99.80\nAsk:\n$100.20', /spread is 0\.4 per unit/],
  ['grouped thousands and sentence punctuation', 'Bid: £1,250.75. Offer: £1,251.25.', /spread is 0\.5 per unit/],
  ['a whole-number offer followed by a period', 'Bid: 99.50 (USD) Ask: 100.', /spread is 0\.5 per unit/],
];

for (const [name, quote, expected] of good) {
  test('accepts ' + name, async () => {
    assert.match(await askForSpread(quote), expected);
  });
}

const bad = [
  ['multiple decimal points', 'Bid: 99.8.1 Ask: 100.2.'],
  ['malformed grouping', 'Bid: 1,25.75 Ask: 1,251.25.'],
  ['a number joined to exponent notation', 'Bid: 1e2 Ask: 100.2'],
  ['a percent rather than a price', 'Bid: 99.8% Ask: 100.2'],
  ['a crossed quote', 'Bid: 105. Ask: 100.'],
  ['numeric overflow', 'Bid: ' + '9'.repeat(400) + ' Ask: 100.2'],
];

for (const [name, quote] of bad) {
  test('rejects ' + name + ' rather than returning a spread', async () => {
    assert.match(await askForSpread(quote), /need a clearly labeled quote/);
  });
}


test('reviews short geometry and preserves small nonzero price moves', async () => {
  assert.match(await askForSpread('Entry: 100 Stop: 105 Target: 90', 'Risk?'),
    /short setup.*downside is 5 per unit and the upside is 10/);
  assert.match(await askForSpread('Bid: 0.00000001 Ask: 0.00000002'), /spread is 1e-8 per unit/);
});

function mediaStream() {
  const track = {stopped: false, stop() { this.stopped = true; }};
  return {track, getTracks: () => [track], getVideoTracks: () => [track]};
}

test('stopping sharing discards both a pending read and an outstanding picker', async () => {
  const active = mediaStream(), replacement = mediaStream();
  const picker = Promise.withResolvers(), recognition = Promise.withResolvers();
  const started = Promise.withResolvers();
  let next = active;
  const $ = partnerUI({
    navigator: {mediaDevices: {getDisplayMedia: () => next}},
    document: {createElement: () => ({getContext: () => ({drawImage() {}})})},
    location: {href:'http://localhost/'}, URL,
    Tesseract: {createWorker: async () => ({recognize() { started.resolve(); return recognition.promise; }})}
  });
  await $('share').onclick();
  $('screenview').videoWidth = $('screenview').videoHeight = 100;
  $('evidence').value = 'Reviewed quote';
  const reading = $('frame').onclick();
  await started.promise;
  next = picker.promise;
  const selecting = $('share').onclick();
  $('endshare').onclick();
  recognition.resolve({data:{text:'Superseded'}});
  picker.resolve(replacement);
  await Promise.all([reading, selecting]);
  assert.equal(active.track.stopped, true);
  assert.equal(replacement.track.stopped, true);
  assert.equal($('screenview').srcObject, null);
  assert.equal($('evidence').value, 'Reviewed quote');
  assert.equal($('screenstatus').textContent, 'Sharing stopped.');
});

test('clearing the session during model creation prevents a stale prompt', async () => {
  const creating = Promise.withResolvers(), started = Promise.withResolvers();
  let prompted = false, destroyed = false;
  const $ = partnerUI({LanguageModel: {
    availability: async () => 'available',
    create() { started.resolve(); return creating.promise; }
  }});
  $('evidence').value = 'Cleared quote';
  const asking = $('askpartner').onsubmit({preventDefault() {}});
  await started.promise;
  $('clearpartner').onclick();
  creating.resolve({prompt() { prompted = true; }, destroy() { destroyed = true; }});
  await asking;
  assert.equal(prompted, false);
  assert.equal(destroyed, true);
  assert.equal($('dialogue').children.length, 0);
});

test('canceling a replacement picker leaves the current share visibly active', async () => {
  const active = mediaStream();
  let choose = async () => active;
  const $ = partnerUI({navigator:{mediaDevices:{getDisplayMedia: () => choose()}}});
  await $('share').onclick();
  choose = async () => { throw Error('Picker canceled'); };
  await $('share').onclick();
  assert.equal($('screenview').srcObject, active);
  assert.match($('screenstatus').textContent, /previous share is still active/);
  const replacement = mediaStream();
  choose = async () => replacement;
  await $('share').onclick();
  active.track.onended();
  assert.equal($('screenview').srcObject, replacement);
  assert.equal(replacement.track.stopped, false);
});

test('a stalled OCR read releases its worker and permits a fresh read', async () => {
  let created = 0, terminated = 0;
  const $ = partnerUI({
    document: {createElement: () => ({getContext: () => ({drawImage() {}})})},
    location: {href: 'http://localhost/'}, URL,
    Tesseract: {createWorker: async () => {
      const first = ++created === 1;
      return {
        recognize: () => first ? new Promise(() => {}) : Promise.resolve({data:{text:'Fresh quote'}}),
        terminate: () => { terminated++; }
      };
    }}
  });
  $('screenview').videoWidth = $('screenview').videoHeight = 100;
  await $('frame').onclick();
  assert.equal(terminated, 1);
  assert.equal($('frame').disabled, false);
  await $('frame').onclick();
  assert.equal(created, 2);
  assert.equal($('evidence').value, 'Fresh quote');
});
