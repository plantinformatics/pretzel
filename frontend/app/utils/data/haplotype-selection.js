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
