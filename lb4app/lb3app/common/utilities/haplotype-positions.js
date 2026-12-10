/** Parse the optional Haplotype worksheet SNP Positions cell.
 * Keep this separate from Start/End (the displayed interval) and marker names.
 * Blank cells mean that the existing marker-name definition should be used.
 */
function parseHaplotypePositions(value) {
  if (value === undefined || value === null ||
      (typeof value === 'string' && !value.trim())) {
    return undefined;
  }
  const tokens = Array.isArray(value) ? value :
    typeof value === 'string' ? value.trim().split(/[,\s]+/) : [value];
  if (!tokens.length) {
    throw new Error('SNP Positions must contain at least one position.');
  }
  const positions = tokens.map(token => {
    if (!(typeof token === 'number' ||
          (typeof token === 'string' && /^\d+$/.test(token)))) {
      throw new Error('SNP Positions must contain positive integer coordinates.');
    }
    const position = Number(token);
    if (!Number.isSafeInteger(position) || position <= 0) {
      throw new Error('SNP Positions must contain positive safe integer coordinates.');
    }
    return position;
  });
  if (new Set(positions).size !== positions.length) {
    throw new Error('SNP Positions must not contain duplicate positions.');
  }
  return positions;
}

module.exports = {parseHaplotypePositions};
