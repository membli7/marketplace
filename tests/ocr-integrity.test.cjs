'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {createHash} = require('node:crypto');

// SHA-256 hashes of the pinned browser distributions, rebuilt core, and language model.
const expected = {
  'tesseract.min.js': '000c27d9cd0def655f77b36c72a389c0ab13793aa31cb4d7aab56d09c0afbc7e',
  'worker.min.js': '576b7df7e3393e137e51849357c9adb53fe7ac1bb69bfa06cf3d61520f182c6d',
  'tesseract.min.js.LICENSE.txt': 'cdf963ced7d25a0f98901a547647b4d6e2dbe0197fd78c87a059a87b0e542fe2',
  'worker.min.js.LICENSE.txt': '45f54171aeaa1d10c0c1a66f374b7bba1f02472b1487fbe892eec04f840002ac',
  'tesseract-core-lstm.wasm.js': '77f17725b7532295f5f3c3213766851dfd9128e93a77001d4812e97fe7150070',
  'eng.traineddata.gz': '45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91',
};
test('vendored OCR files match the pinned assets', () => {
  for (const [name, digest] of Object.entries(expected)) {
    const bytes = readFileSync(join(__dirname, '../dist/ocr', name));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), digest, name);
  }
});
