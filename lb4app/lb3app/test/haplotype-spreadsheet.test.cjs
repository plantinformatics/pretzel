const {test} = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('xlsx');
const {spreadsheetDataToJsObj} = require('../common/utilities/spreadsheet-read');

function upload(rows) {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), 'Haplotype|test');
  return spreadsheetDataToJsObj(XLSX.write(book, {type: 'binary', bookType: 'xlsx'}));
}
const headers = ['Name', 'Chromosome', 'Start', 'End', 'SNP Positions', 'Allele'];

test('Haplotype upload keeps SNP positions separate from displayed extent', () => {
  const result = upload([headers, ['H1', '1A', 90, 400, '300, 100 200', 'ACG']]);
  const feature = result.datasets[0].blocks[0].features[0];
  assert.deepEqual(feature.values.snpPositions, [300, 100, 200]);
  assert.deepEqual(feature.value, [90, 400]);
  assert.equal(feature.value_0, 90);
});

test('blank positions retain legacy marker-name input', () => {
  const result = upload([headers.concat('Flanking Markers'),
    ['H1', '1A', 90, 400, '', 'AC', 'rs1 rs2']]);
  const feature = result.datasets[0].blocks[0].features[0];
  assert.equal(feature.values.snpPositions, undefined);
  assert.deepEqual(feature.values.flankingMarkers, ['rs1', 'rs2']);
});

test('malformed position lists and unaligned alleles report upload errors', () => {
  for (const positions of ['100,100', '100 rs2', '100 200 300']) {
    const result = upload([headers, ['H1', '1A', 90, 400, positions, 'AC']]);
    assert.ok(result.errors.some(error => error.includes('SNP Positions')), positions);
  }
});
