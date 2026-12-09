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

async function askForSpread(screenText) {
  const fields = new Map();
  const $ = id => {
    if (!fields.has(id)) fields.set(id, element('div'));
    return fields.get(id);
  };
  // Exercise the actual UI handler in a browser with no on-device AI.
  vm.runInNewContext(partner, {$, node: element, navigator: {}, window: {addEventListener() {}}});
  $('evidence').value = screenText;
  $('question').value = 'What is the spread?';
  await $('askpartner').onsubmit({preventDefault() {}});
  return $('dialogue').children[0].children[1].textContent;
}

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

