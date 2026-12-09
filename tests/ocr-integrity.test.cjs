'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {createHash} = require('node:crypto');

// SHA-256 hashes of the browser distributions and model from the pinned npm archives.
const expected = {
  'tesseract.min.js': '000c27d9cd0def655f77b36c72a389c0ab13793aa31cb4d7aab56d09c0afbc7e',
  'worker.min.js': '576b7df7e3393e137e51849357c9adb53fe7ac1bb69bfa06cf3d61520f182c6d',
  'tesseract.min.js.LICENSE.txt': 'cdf963ced7d25a0f98901a547647b4d6e2dbe0197fd78c87a059a87b0e542fe2',
  'worker.min.js.LICENSE.txt': '45f54171aeaa1d10c0c1a66f374b7bba1f02472b1487fbe892eec04f840002ac',
  'tesseract-core-lstm.wasm.js': 'eef5f8b2f8e20e150680b20adaec4a60babafee3adbe8a94583c81fee46e8680',
  'eng.traineddata.gz': '45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91',
};
test('vendored OCR files match the upstream distributions', () => {
  for (const [name, digest] of Object.entries(expected)) {
    const bytes = readFileSync(join(__dirname, '../dist/ocr', name));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), digest, name);
  }
});
