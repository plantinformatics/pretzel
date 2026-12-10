# Haplotype selection with no shared SNP positions

Design for issue #613, 4 December 2026; revised 8 December 2026 following requirement clarification. Supersedes the compatible-overlap proposal in `2026-12-03-gitnexus-plan-compatible-haplotype-selection.md`; implementation is not included.

## Decision and simplification

Disallow simultaneous selection of haplotypes sharing any declared SNP position on the same reference genome and chromosome, even if their alleles agree. Permit overlapping genomic extents when their SNP position sets are disjoint. Selection still finds samples satisfying all applicable selected SNP constraints within each VCF dataset.

This removes allele agreement between haplotypes, union rebuilding, contributor reference counts, and a dedicated selection service. Keep selection state on `panel/manage-genotype`: a small map of selected haplotypes and their resolved sites/applied target features. Reuse `featureToggle()` for manual clicks and add a small explicit set/unset wrapper for haplotype application. Extend `featureToggleByName()` to support explicit name or position lookup. Keep overlap checks and selection bookkeeping lightweight; haplotype selection is a convenience for selecting individual SNPs, not a protected filter definition.

## Verified source and corrections

Historical source inspection for the original design at HEAD `b98a8280489dc6a855344fbc887b552169ff1099`; findings are source-derived, without a new GitNexus analysis.

- `frontend/app/components/panel/manage-genotype.js`: `haplotypeToggleLDBlock()` now names the LD action separately. The uploaded-haplotype `haplotypeToggle()` loops over `values.flankingMarkers` and aligned `values.Allele` characters. `featureToggleByName()` resolves names in `gtBlocks`, maps bases to target Ref/Alt, and invokes `featureToggle()`.
- `frontend/app/components/matrix-view.js:2458` calls `haplotypeToggleLDBlock()`; this design requires no further LD-action rename.
- `frontend/app/components/draw/axis-ticks-selected.js:342`: `clickTriangle()` invokes haplotype selection and independently changes label selection. It needs an explicit result to distinguish rejected selection from successful application.
- `lb4app/lb3app/common/utilities/spreadsheet-read.js:1187`: `featureAttributes()` maps Start/Position and End into `Feature.value[0]` and `[1]`, singular. `Feature.values` is the metadata object. Existing coordinate upload is supported; no new Start/End support is proposed.
- `frontend/app/models/feature.js:46`: `location` reads `value.0`, falling back to `value_0`.

## SNP identity and upload interpretation

Use `(reference genome identity, chromosome identity, physical position)` for overlap checks. Never use position alone across chromosomes or assemblies, and never assume identical marker names identify the same genomic site. Use positive integer coordinates in the dataset's established reference coordinate convention; no liftover or strand conversion.

Start/End optionally locate the displayed haplotype interval before marker positions are resolved from loaded VCF data. They have no role in enumerating SNPs or deciding overlap. `Feature.value_0` is equivalent to `Feature.value[0]` and supports simpler database queries. The current haplotype is a SNP list; LD-block functionality is separate and is not used by this workflow.

Support two explicitly distinguished site-list inputs:

1. Name mode: existing `values.flankingMarkers` contains SNP names aligned with `values.Allele`. Resolve names against loaded, reference/chromosome-scoped VCF features. Unmatched names are skipped and reported, not grounds for rejecting the entire haplotype.
2. Position mode: optional spreadsheet column **SNP Positions** is parsed by `spreadsheet-read.js` into **`Feature.values.snpPositions`**, an ordered list of numeric positions aligned with `values.Allele`. Accept the existing comma/space list conventions and validate numeric tokens. No dataset mode flag and no reinterpretation of numeric-looking marker names. If both lists are supplied, use `snpPositions` for application and retain marker names as descriptive data; require aligned lengths.

Start/End remain supported independently. A Start/End-only row with neither SNP list has no applicable SNP definition; report that rather than derive SNPs from the interval.

Require equal site/allele lengths, valid positions and no repeated resolved positions within one haplotype. Preserve `.` as unconstrained; conservatively include its declared position in the overlap set so “no shared SNPs” has one literal meaning. Explicit missing-call selection remains distinct from `.`. Keep a snapshot of declared positions and currently resolved name positions for overlap checks. Position-mode overlap checks include unloaded declared positions. In name mode, compare shared names within the same reference/chromosome as well as resolved positions; do not fetch a complete dataset solely to prove absence of overlap. Differently named unresolved markers cannot be identified as the same SNP until their coordinates are known; accept this limitation and report unresolved names. Do not add a strict completeness gate.

## GUI workflow

Keep normal triangle click as select/deselect and preserve Shift-click behaviour. On selecting H2, read its declared site list and resolve names using currently loaded features and compare against selected haplotypes before any filter mutation. Reject even a same-base overlap, with a message such as “H2 was not selected: SNP position 1A:200 is already used by H1.” Include all conflicts in expandable details. Do not auto-deselect H1.

A successful addition records H2 and applies its matching SNPs across eligible VCFs. Clicking H2 again deselects every recorded target SNP still selected, regardless of its current comparator. Already deselected SNPs stay deselected; later-loaded SNPs are untouched. Provide a compact Selected haplotypes list with Remove actions, using the same command as the triangle; no composite builder or merge UI is needed. Application status must come from this registry, not from label visibility. A rejected attempt must not acquire an applied indicator; label visibility may remain independently controlled.

Report each target dataset’s applied sites and exclusions, for example “10 SNPs selected, 2 not present in the loaded SNPs for <datasetId>; 1 allele mismatch”. A loaded-only search cannot prove absence from the complete VCF. Separate unmatched sites/names, allele mismatches and ambiguous loaded records. Red axis ticks for unmatched sites are deferred. Zero applicable sites means “No applicable SNP constraints”, not “all samples match this haplotype”. Keep the existing no-visible-VCF message on addition; removal must still work when targets have become hidden.

## Functions and state

All names below except the existing toggle functions are proposed, not existing APIs.

| Function/state | Responsibility |
| --- | --- |
| `selectedHaplotypes` | Map keyed by stable server/dataset/block/feature identity. Entry stores reference/chromosome, declared/resolved site keys, and the exact successfully applied target Features. This is an application snapshot, not ownership of subsequent manual edits. |
| `haplotypeSitesResolve(feature)` | Read snpPositions or flankingMarkers and aligned alleles; resolve against loaded features. Invalid format rejects addition; unmatched sites produce report entries and do not prevent the other sites applying. |
| `haplotypeOverlapFind(sites, selectedHaplotypes)` | Return shared scoped positions and selected haplotype IDs; no allele comparisons. A simple set scan suffices. |
| `featureToggleByName(key, allele, options)` | Retain legacy name default. Add explicit `options.keyType`, reference/chromosome scope and dry-run resolution. In position mode find by numeric `location`/`value_0`; reject ambiguous records. Return target Feature/comparator pairs and diagnostics; allow an explicit selected-state option for haplotype calls, preserving toggle semantics for existing callers. |
| `haplotypeToggle(feature)` | If already selected, unset its recorded targets and remove the entry; otherwise validate format, resolve loaded targets, reject known overlap, set matching targets selected and record the snapshot. Return accepted/rejected plus diagnostics for the caller. |
| `featureToggle(feature, columnName)` | Retain manual toggle semantics. A proposed `featureSelectionSet(feature, columnName, selected)` wrapper checks current membership/comparator and invokes this only when needed; removal uses the current comparator so an edited SNP is removed rather than switched. |
| `haplotypeSelectionsClear()` | Clear registry together with filters and active indicators; integrate with the existing Clear operation. |

Addition sequence: read/validate definition → reject known overlap with selected haplotypes → resolve loaded target features and matching bases → explicitly select each unique matching target → record application snapshot and summary. Existing manual selection is allowed: a matching SNP remains selected and a different comparator is changed to the haplotype’s requested comparator. No XOR behaviour on addition. Target datasets must share reference/chromosome. Exclude unmatched or ambiguous targets individually; never select an arbitrary first duplicate record.

## Manual editing and deselection

Users may freely toggle off, toggle back on, or change the allele of any applied SNP, using the existing manual workflow. The selected-haplotype indicator means “this haplotype was applied”, not “the current SNP selection exactly matches its definition”. Manual edits do not update its snapshot or release its overlap reservation; deselect the haplotype to release that reservation. No manual guards, contributor counts, conflict checks against manual selection or restoration of prior manual state are needed.

Deselect explicitly clears all recorded target SNPs that are currently selected, even if the user changed their comparator or they were manually selected before applying the haplotype. It never toggles an already-off SNP on. A small state-aware wrapper around the existing toggle avoids rewriting its mutation/count/refresh logic: select only if absent or the comparator differs; deselect only if present, passing its current comparator. Batch final refresh where practical. Do not reread a broader loaded SNP set during removal.

## Loaded scope and lifecycle

Apply only to SNPs loaded at the moment of selection. Later loads do not automatically extend the application. To include newly loaded SNPs, the user deselects and reselects. Subsequent loading preserves Feature object identity and merges new genotype values into the existing Feature.values object. Recorded target references therefore remain valid; no replacement detection, rebinding or replacement-triggered reset is required. This lifecycle behaviour is confirmed by the supplied addFeaturesJson()/mergeFeatureValues() excerpt from [vcf-feature.js](https://github.com/plantinformatics/vcf-genotype-brapi/blob/develop/src/utils/data/vcf-feature.js).

Reset haplotype entries and their applied selection when the participating genotype dataset set changes, with a short explanation; this initial behaviour is accepted. Coordinate this with existing filter clear/copy/merge paths so a stale indicator cannot survive a reset. Keep unrelated manual SNPs wherever existing lifecycle behaviour permits. Hiding a target must not prevent clearing its recorded SNPs.

Optionally, a later enhancement may request VCF data in the displayed haplotype region when selecting on a chromosome with a viewed VCF and no request yet sent. This is not required initially. If added, await that request before capturing the application snapshot, or require reselection after it finishes; do not silently change the loaded-only rule.

## Cross-dataset genotype matching

Keep target-local comparison: a selected actual base must equal that target SNP's Ref or Alt before choosing its comparator. Reject/exclude a mismatch and report it. Preserve existing Null handling. Avoid ambiguous interpretation of literal A versus the old A=Alt alias: position mode should accept actual bases (and explicit missing tokens); source-relative R/A/0/2 require legacy interpretation resolved in their source context.

Full REF/ALT-pair equality is **not required**. The earlier strict-pair proposal would have compared both source alleles, even the allele not requested by the haplotype. For example, a haplotype requesting A applies to a target with Ref=A, Alt=G even if the defining dataset had Ref=A, Alt=C. The differing unused alternate does not matter. The base may match Ref in one target and Alt in another; choose the comparator independently for each. If it matches neither, omit that site and report an allele mismatch. No pair-provenance fields, strict-pair checks or provenance warnings are needed.

The summary describes the initial application, not live conformity after manual edits. When no targets match, report zero applied and retain the selected entry so users can deselect/reselect after loading data; it still participates in known-overlap checks.

## Implementation sequence

1. Parse optional SNP Positions into values.snpPositions with aligned alleles; preserve Start/End display coordinates and name-mode compatibility.
2. Add definition resolution and overlap preflight as small helpers, then selected-haplotype registry state in manage-genotype. No selection service or union builder.
3. Extend `featureToggleByName()` with explicit scoped position lookup and dry-run results; add the explicit set/unset wrapper using existing featureToggle mutations and refresh behaviour.
4. Wire `haplotypeToggle()` admission/removal, triangle result handling, panel messages and list. Permit manual edits; add coordinated filter/dataset lifecycle resets and loaded-scope application snapshots.
5. Verify scenarios below; leave `haplotypeToggleLDBlock()` behaviour unchanged.

## Acceptance and regression scenarios

- H1 `{100:A,200:C}` then H2 `{200:C,300:G}`: H2 rejected, H1 and all filters unchanged. Different-base overlap is rejected identically.
- H1 `{100:A,300:C}` and H2 `{200:G}`: both accepted even if their displayed intervals overlap; removal of either preserves the other.
- Overlap at a declared position unavailable in every target VCF: rejected. Same numeric coordinate on another chromosome/reference: not a shared SNP.
- Name and explicit position definitions resolving to the same site: overlap rejected; unmatched names are reported and skipped; known shared names or positions reject overlap. Do not claim complete positional checking for unresolved differently named markers.
- Position matching works despite differing SNP names; target base mismatch is excluded and reported. Numeric marker names remain names in legacy mode.
- Duplicate sites, invalid positions, unequal lengths, wildcard and missing-call tokens: deterministic validation; no partial toggles.
- Select then manually switch off one SNP, then deselect: all recorded SNPs remain off. Select then change an allele, then deselect: the edited SNP is removed. Applying over a manual selection sets the requested state; removal does not restore its former state. Manual row-wide edits remain available.
- Later-loaded SNPs remain untouched until deselect/reselect; unmatched names do not reject other sites. Dataset changes reset application state. Zero matches reports zero. Clear and hidden targets do not resurrect SNPs. Loading additional values into existing Feature objects preserves recorded target references without extending the application to newly loaded SNPs.
- Same selected base with a different unused REF/ALT allele is accepted; base matching neither is excluded.
- Different manual allele on an unrelated SNP remains usable. LD-block selection and ordinary single-SNP selection with no active haplotype retain their behaviour.
- Existing missing-policy/cache regression tests continue to pass. Add focused normalization/overlap and component workflow tests during implementation. No tests run for this design-only change.

## Resolved choices and refinements

Resolved: SNP Positions → values.snpPositions; dataset changes may reset selection; application uses loaded SNPs only; manual edits remain unrestricted; deselection clears recorded SNPs rather than inverting them; full REF/ALT-pair validation is unnecessary. Confirmed: omit SNP positions that do not exist in the target dataset; with loaded-only lookup, report unmatched positions relative to the loaded scope.

Accepted limitation: name-mode overlap detection is necessarily limited when differently named markers have no loaded coordinates. Check known positions and common scoped names, report unresolved markers, and do not require additional lookups. This policy is confirmed; no further decision is pending. Optional region loading and red unmatched-position ticks remain future work.
