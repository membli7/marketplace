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
  };
}

async function askForSpread(screenText, question='What is the spread?', LanguageModel) {
  const fields = new Map();
  const $ = id => {
    if (!fields.has(id)) fields.set(id, element('div'));
    return fields.get(id);
  };
  // Exercise the actual UI handler in a browser with no on-device AI.
  vm.runInNewContext(partner, {$, node: element, navigator: {}, LanguageModel, setTimeout:fn=>setTimeout(fn,1), clearTimeout, MarketplaceRisk:require('../dist/risk-engine'), window: {addEventListener() {}}});
  $('evidence').value = screenText;
  $('question').value = question;
  await $('askpartner').onsubmit({preventDefault() {}});
  assert.equal($('askpartner').querySelector('button').disabled,false);
  return $('dialogue').children[0].children[1].textContent;
}

test('screen review uses the shared risk engine for entry, stop and target',async()=>{
  assert.match(await askForSpread('Entry: 100 Stop: 95 Target: 110','What is my risk?'),/downside is 5 per unit and the upside is 10/);
  assert.match(await askForSpread('Entry: 100 Stop: 105 Target: 110','What is my risk?'),/stop must be below entry/);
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

