const {test} = require('node:test');
const assert = require('node:assert/strict');
const {parseHaplotypePositions: parse} = require('../common/utilities/haplotype-positions');

test('absent position cells preserve marker-name fallback', () => {
  for (const cell of [undefined, null, '', '  ']) {
    assert.equal(parse(cell), undefined);
  }
});

test('spreadsheet numbers and mixed comma/space lists preserve SNP order', () => {
  assert.deepEqual(parse(20000645), [20000645]);
  assert.deepEqual(parse(' 300, 100  200\t400 '), [300, 100, 200, 400]);
  assert.deepEqual(parse(['100', 200]), [100, 200]);
});

test('invalid, fractional, unsafe and duplicated positions are rejected', () => {
  for (const cell of ['100,100', '100,0100', 'rs123', '1.5', '1e3',
    '-1', '0', '9007199254740992', true, {}, [], [null], [1.5]]) {
    assert.throws(() => parse(cell), /SNP Positions/);
  }
});
