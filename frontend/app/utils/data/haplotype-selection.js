/** Resolve one declared SNP against the currently loaded target features.
 * A name remains a name even if it consists entirely of digits.
 */
export function haplotypeTargetResolve(features, key, allele, keyType = 'name') {
  const matches = Array.from(features || []).filter(feature => keyType === 'position' ?
    Number(feature.value_0 ?? feature.value?.[0]) === Number(key) : feature.name === key);
  if (matches.length !== 1) {
    return {reason: matches.length ? 'ambiguous' : 'unmatched'};
  }
  const feature = matches[0], values = feature.values || {};
  const ref = values.Ref ?? values.ref ?? values.REF;
  const alt = values.Alt ?? values.alt ?? values.ALT;
  // A is a nucleotide, never an implicit Alt alias when the base does not match.
  const columnName = allele === ref ? 'Ref' : allele === alt ? 'Alt' :
    ({N: 'Null', Null: 'Null', Ref: 'Ref', Alt: 'Alt', '0': 'Ref', '2': 'Alt', R: 'Ref'})[allele];
  return columnName ? {feature, columnName} : {reason: 'alleleMismatch'};
}

/** Validate a definition without deriving SNPs from its displayed Start/End. */
export function haplotypeDefinition(values = {}) {
  const keyType = values.snpPositions === undefined ? 'name' : 'position';
  const list = keyType === 'position' ? values.snpPositions : values.flankingMarkers;
  const keys = Array.isArray(list) ? list : typeof list === 'string' ? list.trim().split(/[,\s]+/) : [];
  const alleles = typeof values.Allele === 'string' ? [...values.Allele] : [];
  if (!keys.length || keys.length !== alleles.length) {
    throw new Error('Provide a SNP list with one Allele character per SNP.');
  }
  if (keyType === 'position' && keys.some(key => !Number.isSafeInteger(Number(key)) || Number(key) <= 0)) {
    throw new Error('SNP positions must be positive integer coordinates.');
  }
  const normalized = keys.map(key => keyType === 'position' ? Number(key) : String(key));
  if (new Set(normalized).size !== normalized.length) {
    throw new Error('The haplotype contains duplicate SNPs.');
  }
  if (alleles.some(allele => !'ACGTN.R02'.includes(allele))) {
    throw new Error('Unsupported haplotype allele; use A, C, G, T, N or .');
  }
  if (values.snpPositions !== undefined && values.flankingMarkers !== undefined) {
    const names = Array.isArray(values.flankingMarkers) ? values.flankingMarkers : String(values.flankingMarkers).trim().split(/[,\s]+/);
    if (names.length !== normalized.length) {
      throw new Error('SNP Positions and Flanking Markers must have equal lengths.');
    }
  }
  return {keyType, keys: normalized, alleles};
}

export function haplotypeOverlap(candidate, selected) {
  return selected.find(entry => entry.reference === candidate.reference &&
    (entry.positions.some(position => candidate.positions.includes(position)) ||
     entry.names.some(name => candidate.names.includes(name))));
}
