# Haplotype selection with no shared SNP positions

Design for issue #613, 4 December 2026. Supersedes the compatible-overlap proposal in `2026-12-03-gitnexus-plan-compatible-haplotype-selection.md`; implementation is not included.

## Decision and simplification

Disallow simultaneous selection of haplotypes sharing any declared SNP position on the same reference genome and chromosome, even if their alleles agree. Permit overlapping genomic extents when their SNP position sets are disjoint. Selection still finds samples satisfying all applicable selected SNP constraints within each VCF dataset.

This removes allele agreement between haplotypes, union rebuilding, contributor reference counts, and a dedicated selection service. Keep selection state on `panel/manage-genotype`: a small map of selected haplotypes and their resolved sites/applied target features. Reuse `featureToggle()` for actual filter changes and extend `featureToggleByName()` to support explicit name or position lookup. The extension alone is insufficient: overlap preflight, selected-state tracking, reversible removal and manual-edit handling are also necessary.

## Verified source and corrections

Source inspected at HEAD `b98a8280489dc6a855344fbc887b552169ff1099`; findings are source-derived, without a new GitNexus analysis.

- `frontend/app/components/panel/manage-genotype.js`: `haplotypeToggleLDBlock()` now names the LD action separately. The uploaded-haplotype `haplotypeToggle()` loops over `values.flankingMarkers` and aligned `values.Allele` characters. `featureToggleByName()` resolves names in `gtBlocks`, maps bases to target Ref/Alt, and invokes `featureToggle()`.
- `frontend/app/components/matrix-view.js:2458` calls `haplotypeToggleLDBlock()`; this design requires no further LD-action rename.
- `frontend/app/components/draw/axis-ticks-selected.js:342`: `clickTriangle()` invokes haplotype selection and independently changes label selection. It needs an explicit result to distinguish rejected selection from successful application.
- `lb4app/lb3app/common/utilities/spreadsheet-read.js:1187`: `featureAttributes()` maps Start/Position and End into `Feature.value[0]` and `[1]`, singular. `Feature.values` is the metadata object. Existing coordinate upload is supported; no new Start/End support is proposed.
- `frontend/app/models/feature.js:46`: `location` reads `value.0`, falling back to `value_0`.

## SNP identity and upload interpretation

Use `(reference genome identity, chromosome identity, physical position)` for overlap checks. Never use position alone across chromosomes or assemblies, and never assume identical marker names identify the same genomic site. Use positive integer coordinates in the dataset's established reference coordinate convention; no liftover or strand conversion.

Start/End locate a haplotype interval; they do not enumerate its interior SNPs. Do not treat every coordinate between them as a SNP or equate interval intersection with shared SNPs.

Support two explicitly distinguished site-list inputs:

1. Existing name mode: `values.flankingMarkers` contains the SNP names aligned with `values.Allele`. Resolve every name to a reference-scoped position before admission. Missing or ambiguous name resolution leaves selection unchanged with an actionable message. Do not select an arbitrary first name match across unrelated datasets.
2. Position mode: an explicit aligned list of positions. Recommended minimal convention: dataset metadata declares `haplotypeSiteKey: position`, and the existing `flankingMarkers` list contains position tokens; default remains name mode. This reuses the list field and its existing splitting behaviour without guessing from numeric-looking names. Validate the convention against real upload examples before implementation; if a separate Positions column is preferred, make it an explicit alternative rather than silently adding it.

Start/End can continue to be supplied for either mode. A Start/End-only row does not define a multi-SNP genotype pattern: reject it for application unless an additional, explicit SNP enumeration rule is agreed. A single-site format could map Position to one allele, but is deferred pending a concrete example.

Require equal site/allele lengths, valid positions and no repeated resolved positions within one haplotype. Preserve `.` as unconstrained; conservatively include its declared position in the overlap set so “no shared SNPs” has one literal meaning. Explicit missing-call selection remains distinct from `.`. Freeze the resolved definition for the lifetime of its selection.

## GUI workflow

Keep normal triangle click as select/deselect and preserve Shift-click behaviour. On selecting H2, resolve its complete site list and compare against selected haplotypes before any filter mutation. Reject even a same-base overlap, with a message such as “H2 was not selected: SNP position 1A:200 is already used by H1.” Include all conflicts in expandable details. Do not auto-deselect H1.

A successful addition records H2 and applies its matching SNPs across eligible VCFs. Clicking H2 again removes its recorded contributions. Provide a compact Selected haplotypes list with Remove actions, using the same command as the triangle; no composite builder or merge UI is needed. Application status must come from this registry, not from label visibility. A rejected attempt must not acquire an applied indicator; label visibility may remain independently controlled.

Report each target dataset's applied sites and exclusions: missing position, selected base not present, ambiguous record, or unresolved/loading data. Zero applicable sites means “No applicable SNP constraints”, not “all samples match this haplotype”. Keep the existing no-visible-VCF message on addition; removal must still work when targets have become hidden.

## Functions and state

All names below except the existing toggle functions are proposed, not existing APIs.

| Function/state | Responsibility |
| --- | --- |
| `selectedHaplotypes` | Map keyed by stable server/dataset/block/feature identity. Entry stores reference/chromosome, resolved declared sites, and the exact target Feature/comparator pairs it applied. |
| `haplotypeSitesResolve(feature)` | Produce a validated complete position/allele list from explicit name or position mode. Return structured unresolved/invalid errors before mutation. |
| `haplotypeOverlapFind(sites, selectedHaplotypes)` | Return shared scoped positions and selected haplotype IDs; no allele comparisons. A simple set scan suffices. |
| `featureToggleByName(key, allele, options)` | Retain legacy name default. Add explicit `options.keyType`, reference/chromosome scope and dry-run resolution. In position mode find by numeric `location`/`value_0`; reject ambiguous records. Return target Feature/comparator pairs and diagnostics. |
| `haplotypeToggle(feature)` | Deselect from the registry first if already selected; otherwise validate, resolve, reject overlap, preflight target changes, apply and record. Return accepted/rejected plus diagnostics for the caller. |
| `featureToggle(feature, columnName)` | Reuse existing mutation and refresh behaviour for preflighted additions and recorded removals. No new union semantics. |
| `haplotypeSelectionsClear()` | Clear registry together with filters and active indicators; integrate with the existing Clear operation. |

Addition sequence: resolve definition → reject overlap → resolve eligible target features/alleles without toggling → reject conflicts with existing manual selection → toggle each unique target Feature once → record successful application. Target datasets must share the resolved reference/chromosome. For removal, toggle the recorded pairs once, rather than rerunning name/position lookup against a changed loaded-feature set. Deduplicate targets before toggling. Never let a rejected validation leave partial selection behind.

## Conditions required for toggle reuse

A toggle is reversible only while the recorded target remains selected with the recorded allele. Preserve this invariant through two small integration rules:

- Block manual changes to SNPs controlled by a selected haplotype, showing the owning haplotype and a Remove action. Check in `featureToggleRC()` before row-wide propagation, so no sibling dataset changes before rejection. Also guard any other manual mutation entry points. Do not allow addition over an already manually selected applicable SNP; explain that it must first be cleared. This avoids introducing manual/haplotype shared ownership or an implicit override.
- When filter lifecycle operations clear, copy, merge or replace the affected target filters, invalidate and clear the associated selected-haplotype entries in the same operation. Recommended initial scope: clear applied haplotypes on changes to the participating dataset set, with “Haplotype selections cleared because genotype datasets changed.” Adding a dataset then requires explicit reselection. Do not silently preserve applied status while old copy/merge code changes its filters.

If persistent selection across dataset changes is required, introduce an explicit reapplication path using position/allele lookup; that is additional scope, not a prerequisite for this simplified initial workflow. Loaded Feature replacement must either preserve/rebind validated records or trigger the same explicit reset. Mere hiding/brush changes should not erase unrelated manual constraints.

This restriction is the tradeoff that makes reuse of `featureToggle()` small and predictable. Without it, explicit set/unset operations and ownership tracking are preferable to toggles.

## Cross-dataset genotype matching

Keep target-local comparison: a selected actual base must equal that target SNP's Ref or Alt before choosing its comparator. Reject/exclude a mismatch and report it. Preserve existing Null handling. Avoid ambiguous interpretation of literal A versus the old A=Alt alias: position mode should accept actual bases (and explicit missing tokens); source-relative R/A/0/2 require legacy interpretation resolved in their source context.

Rejecting haplotype overlap does not solve REF/ALT provenance differences between datasets. Positions plus a selected base establish only selected-base applicability, not full REF/ALT-pair equality. Do not add mandatory provenance columns merely to implement this change. Where a source pair is available, compare and report differing pairs as required by the background discussion; when unavailable, explicitly report that pair validation was not possible. Strict pair validation remains a separate policy decision inherited from the first design.

Initial implementation may apply to the current loaded SNP scope, consistent with existing functions, but must describe unavailable sites as “not loaded/resolved”, not absent from the VCF. Overlap admission must use the complete declared position set, even for sites absent from all viewed VCFs. Name mode therefore cannot pass preflight based only on a partial table. Full-dataset application independent of row limits requires complete metadata lookup and is a separate extension.

## Implementation sequence

1. Confirm explicit position-list encoding using a representative Haplotype worksheet; preserve Start/End import and name-mode compatibility.
2. Add definition resolution and overlap preflight as small helpers, then selected-haplotype registry state in manage-genotype. No selection service or union builder.
3. Extend `featureToggleByName()` with explicit scoped position lookup and dry-run results; keep actual SNP changes in `featureToggle()`.
4. Wire `haplotypeToggle()` admission/removal, triangle result handling, panel messages and list. Add manual guards and coordinated filter/dataset lifecycle resets.
5. Verify scenarios below; leave `haplotypeToggleLDBlock()` behaviour unchanged.

## Acceptance and regression scenarios

- H1 `{100:A,200:C}` then H2 `{200:C,300:G}`: H2 rejected, H1 and all filters unchanged. Different-base overlap is rejected identically.
- H1 `{100:A,300:C}` and H2 `{200:G}`: both accepted even if their displayed intervals overlap; removal of either preserves the other.
- Overlap at a declared position unavailable in every target VCF: rejected. Same numeric coordinate on another chromosome/reference: not a shared SNP.
- Name and explicit position definitions resolving to the same site: overlap rejected; unresolved names or duplicated matches cannot bypass validation.
- Position matching works despite differing SNP names; target base mismatch is excluded and reported. Numeric marker names remain names in legacy mode.
- Duplicate sites, invalid positions, unequal lengths, wildcard and missing-call tokens: deterministic validation; no partial toggles.
- Double-click/deselect, removal after hiding a target, Clear, manual selected-site conflict, manual row-wide change, dataset addition/removal and loaded Feature replacement: registry and filter state remain consistent.
- Different manual allele on an unrelated SNP remains usable. LD-block selection and ordinary single-SNP selection with no active haplotype retain their behaviour.
- Existing missing-policy/cache regression tests continue to pass. Add focused normalization/overlap and component workflow tests during implementation. No tests run for this design-only change.

## Remaining choices

Confirm position-list encoding; Start/End alone do not answer this. Confirm whether resetting haplotypes on dataset changes is acceptable for the first implementation. Confirm whether selected-base matching with an explicit provenance warning satisfies #613, or full REF/ALT validation is mandatory. These choices affect scope independently of the no-overlap rule.
