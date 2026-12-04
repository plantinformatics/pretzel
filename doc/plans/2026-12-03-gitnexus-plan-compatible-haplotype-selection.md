# Compatible haplotype selection — design for #613

> Standard design; proposed behaviour, no implementation changes.
> Source verified at commit 23bd940ec1d03498ab6a733f4e55e88fda98afae. GitNexus index: three commits behind, stored in sibling pretzel checkout; navigation only. No PDG layer. Refresh skipped per repository instructions (developer owns analysis).
> Evidence provenance schema 2; global dirty digest 64062e25314e8c27b96e1a39e421565f4276035f6c5617f559b070c9110b787f; 10 sorted cited paths; exact generated plan path excluded.

## Objective (§1)

Implement [#613](https://github.com/plantinformatics/pretzel/issues/613) using the final decisions in the [background discussion](https://github.com/plantinformatics/pretzel/issues/589#issuecomment-7090224706): reference-parented, position-based haplotypes; compatible union of selections; per-VCF intersection and visible exclusions. Sample filtering is conjunction across applicable SNP constraints, independently within each VCF dataset.

## Current behaviour (§2–3)

- [verified, source-derived] `draw/axis-ticks-selected.js:342–363` calls `manageGenotype.haplotypeToggle(feature)` and independently toggles label selection; labels currently do not prove successful haplotype application.
- [verified, source-derived] `panel/manage-genotype.js:1562–1697`: uploaded haplotype → names in `values.flankingMarkers` + characters in `values.Allele` → first name match in each `gtBlocks` block → per-feature toggle. Same allele twice deselects; a different allele switches. `.` skips a constraint. No selected-haplotype ownership is recorded.
- [verified, source-derived] There are TWO `haplotypeToggle` class methods (`manage-genotype.js:1009` and `:1657`); `matrix-view.js:2446` calls the two-argument LD-block variant. Disambiguate the entry points when adding this feature; do not assume both definitions coexist at runtime.
- [verified, source-derived] Downstream filters consume block-local Feature objects and `matchRefSymbol` (`manage-genotype.js:2904–2993,3052–3068`); counts also drive invalidation when the allele changes. `MatchRef` supports Ref, Alt and explicit Null (`utils/data/genotype-order.js:380–417`).
- [verified, source-derived] Dataset-view effects clear/copy/merge filters by position (`manage-genotype.js:1100–1320`); the merge can copy comparator flags without validating alleles. `models/block.js:1907–1958` computes feature extents from named flanks or existing coordinates. Spreadsheet generic values exist, but there is no verified position-list upload contract (`spreadsheet-read.js:1181–1230`).

## Findings (§4–5)

- [graph] GitNexus `context` confirms calls from the uploaded-haplotype method to `featureToggleByName` and `haplotypeFiltersApply`; its incoming list omits the source-confirmed triangle caller. It is not an exhaustive impact inventory. `pdg_query controls` returned “no PDG layer”; all control/state conclusions here are source-derived, with no inferred PDG edges.
- [inferred] Union is a derived view of selected definitions, not a sequence of toggle operations. Validate definitions before projecting into datasets: a conflict must remain a conflict even when the disagreeing SNP is absent from every currently viewed VCF.

## Proposed changes (§6)

**GUI workflow (proposal).** Retain ordinary triangle click to add/remove an uploaded haplotype; retain Shift-click behaviour. Give applied haplotypes an explicit active indicator and accessible tooltip. Label visibility remains a separate display state. Add a “Selected haplotypes” section in the Genotype panel, with names, Remove and Clear haplotypes; the existing Clear SNP filters clears both manual SNP constraints and applied haplotypes. The new list remains available when no table SNPs are loaded.

On addition: show “Checking H2…” while resolving a legacy definition; accept only a valid, compatible definition. On conflict, retain previous state and show e.g. “H2 not added: 1A:200 requires G; H1 requires C”, with expandable position/allele/source details. On success, show “H1 + H2: 3 unique constrained positions”. Show each VCF's matched, absent, allele-mismatch, ambiguous, pending and error counts, with details. Example: “v1.1: 2/3 applied; 1 position absent”. Zero applicable constraints means “No applicable haplotype constraints”; display samples as unfiltered for this selection, never imply they satisfied the haplotypes. Report combined distinct positions and per-haplotype coverage separately.

**Composition example.** H1 = `{100:A,200:C}`; H2 = `{200:C,300:G}` ⇒ union `{100:A,200:C,300:G}`. Remove H1 ⇒ `{200:C,300:G}`. H3 = `{200:G}` cannot join H1/H2. Disjoint haplotypes may join; overlapping coordinate intervals alone require no agreement where SNP positions differ. This is a logical composite filter, not a new saved biological haplotype or inferred phase relationship.

**Canonical data (proposal).** New pure utility `frontend/app/utils/data/haplotype-selection.js` normalizes definitions to `{id, referenceKey, chromosome, sites:[{position, allele, expectedRef?, expectedAlt?}]}`. Scope identity by reference assembly + chromosome + position; feature IDs include source server/dataset/block identity. Positions are positive 1-based physical coordinates; normalize declared chromosome aliases only within the same reference. `allele` is an actual nucleotide or explicit missing-call constraint; `.` is unconstrained. Initial scope: homozygous biallelic SNPs and existing explicit Null semantics. Reject unsupported heterozygous/multiallelic/indel encodings with a useful message. Do not infer physical positions from numeric-looking SNP names.

**Upload and legacy adapter (proposal).** Add an explicit `Positions` list mapped to `values.positions`, paired with `Allele` (existing compact ACGT/N/. string supported for SNPs; canonical internal values are tokens). Accept comma/space separators; require equal lengths, valid integers, and consistent duplicate positions. Preserve marker names in `flankingMarkers` as legacy/display data, never reinterpret them as coordinates. New reference-parented datasets use positions; legacy marker-only definitions require an explicitly identified VCF source for one-time name→position/base resolution and actionable errors for absent/ambiguous markers. R/A/0/2 are source-relative encodings, so resolve them before union; never compare their meaning across datasets directly.

**REF/ALT provenance (proposal and open product choice).** The discussion asks to exclude differing REF/ALT pairs, but positions + a chosen base cannot establish the full expected pair. Recommend optional aligned `Ref` and `Alt` lists, mandatory for strict pair validation, populated by export or explicit source resolution. If absent, mark the definition “REF/ALT validation unavailable” and do not claim cross-dataset pair compatibility; strict mode excludes those sites until resolved. Same-position different selected bases always conflict. Also reject incompatible known expected pairs among definitions; swapped REF/ALT is reported/excluded, not silently inverted, complemented, or lifted over. See §12 for the less strict alternative requiring a product decision.

**State owner (proposal).** Add dedicated `frontend/app/services/data/haplotype-selection.js`, rather than overloading the existing LD-block colour service. Store selected definitions, a monotonically increasing revision, manual constraints, and derived canonical union with source IDs per site. Rebuild union on add/remove (linear in total selected sites); keep manual ownership separate so removing a haplotype cannot remove a manually selected identical constraint. Manual changes that contradict a selected definition are rejected with the contributing haplotype names and a Remove action. Clicking a matching haplotype-owned SNP shows that it is required; a manual contribution may be toggled independently. No hidden overrides.

| Proposed function | Responsibility / result |
| --- | --- |
| `normalizeHaplotype(feature, legacyResolver)` | Validate and normalize complete definition; returns definition or structured errors, without mutation. |
| `buildHaplotypeUnion(definitions, manualConstraints)` | Pure union; returns sorted sites with contributor IDs, or conflicts with position, values and sources. |
| `setHaplotypeSelected(feature, selected)` | Idempotent command; normalize, preflight full proposed union, commit once or leave old state intact; returns accepted/conflict/error. |
| `projectHaplotypeUnion(union, datasetSites)` | Pure reference-scoped intersection; returns target Feature + target comparator and exclusion report. Match positions and validate expected pair before assigning Ref/Alt/Null. Never choose the first of multiple records at a position. |
| `resolveDatasetSites(block, positions, revision)` | Metadata lookup for requested sites, independent of table row limit and sample/MAF/display filters; distinguish pending/error from confirmed absence. Resolve all records per position to expose ambiguity. |
| `reconcileHaplotypeSelections(reason)` | Reproject relevant viewed datasets after selection, metadata, reference or view changes; discard obsolete async results by revision and dataset identity. |
| `applyHaplotypeProjection(block, projection)` | Replace owned effective filters with a diff, update comparator flags and observable counts/revision, then refresh samples/render once per batch; never call `featureToggle` in a loop. |

**Integration boundary (proposal).** Keep existing local Feature/comparator consumers, but make their input an explicitly projected effective selection. Route triangle clicks to `setHaplotypeSelected`; matrix manual SNP clicks must use the ownership command while a composite is active, including row-wide propagation. Route LD-block entry points to an unambiguously named existing LD action. Modify `manage-genotype.js` clear/view/copy/merge paths to preserve definitions and call reconciliation rather than rebuilding canonical state from Features. `selectedSNPsInBrushedDomain` must read only validated block-local effective constraints for composite mode; bypass its reference-Feature fallback in that mode. Existing `selectedSNPsInBrush` still limits the effective sample query; show in-scope coverage separately from full composite coverage. Cache keys must reflect effective positions/comparators and matchHet/allowMissing; verify allele-only changes invalidate counts/caches. `blockHaplotypeForClipboard` needs a position/base export path with aligned REF/ALT metadata; do not export the incomplete subset of the first VCF as the canonical composite.

**Loading and positioning (proposal).** Snapshot definitions separately from loaded Features. Removing/hiding a VCF drops its projection, not haplotype selection; adding one projects the same union. An unresolved block has pending/error status and must not reuse a source block's filters or show a confirmed filtered result. Commit a compatible canonical addition once; each dataset applies only when its metadata resolution completes. Failed datasets report errors independently. In `models/block.js`, use min/max explicit positions for new haplotype extents and avoid parent-marker requests for those definitions, preserving named-flank QTL/legacy paths. New uploads should store Start/End from positions where feasible. Prototype/reuse a complete VCF metadata lookup first; backend work is conditional on that lookup lacking an untruncated metadata-only capability.

## Implementation sequence (§7)

1. Define and document the Positions/Allele/REF/ALT contract and strict-validation policy; implement pure normalization/union/projection with fixtures. Validate upload fields in `spreadsheet-read.js`, preserve QTL paths, and add position-based extent handling in `models/block.js`.
2. Implement the selection service and a complete metadata resolver; prove missing vs unloaded and duplicate-position handling before wiring sample filtering. Verify reuse of existing lookup APIs; add a bounded metadata endpoint only if necessary.
3. Add explicit selection/manual commands and batch projection adapter in `manage-genotype.js`; integrate clear, view changes, reference fallbacks, counters and cache invalidation. Split the duplicate haplotype entry points and route LD and uploaded callers correctly.
4. Wire triangle state, matrix manual clicks, panel list, coverage/conflict messages and position-based export; protect async reconciliation with revisions and dataset lifecycle checks.
5. Run focused unit and interaction scenarios, then existing filtering regressions; check two diverse VCFs end to end. Production implementation is deferred to a subsequent task.

## Test strategy (§8)

Add pure tests for same-base overlap, conflicting-base overlap (including sites absent in all VCFs), disjoint sites, removal ownership, idempotent set, order-independent union, wildcard vs Null, malformed lengths, duplicate sites, source-relative encodings, reference/chromosome isolation, mismatched/swapped REF/ALT and unsupported calls. Test target projection with differing marker names, missing positions, duplicate records, absent provenance, no matches, not-yet-loaded metadata, row limits and query filters. Add service/component tests for atomic rejection, manual conflicts, deselect preserving shared/manual sites, Clear variants, new/hidden VCFs, brush scope, allele-only invalidation, stale async results and load failure. Extend `frontend/tests/unit/components/panel/manage-genotype-haplotype-test.js` for cache/count regressions; add new utility/service/triangle interaction tests. Existing coverage there verifies missing-policy cache isolation, not selection union. Scripts exist in `frontend/package.json`: `npm run test:ember -- --filter='haplotype'`, `npm run lint:js`, `npm run lint:hbs` (from frontend); execution requires the local Ember dependencies and Chrome configured by `frontend/testem.js`. No tests run for this documentation-only task.

## Implementation context (§11)

```json
{
  "implementation_context": {
    "task_summary": "Issue #613: compatible canonical haplotype union and validated per-VCF projection",
    "evidence_provenance": {
      "schema_version": 2,
      "head_commit": "23bd940ec1d03498ab6a733f4e55e88fda98afae",
      "generated_plan_path": "docs/plans/2026-12-03-gitnexus-plan-compatible-haplotype-selection.md",
      "global_dirty_digest": {
        "algorithm": "sha256",
        "canonicalization": "gitnexus-evidence-provenance-v2 NUL-framed UTF-8 records",
        "value": "64062e25314e8c27b96e1a39e421565f4276035f6c5617f559b070c9110b787f"
      },
      "cited_path_manifest": [
        {
          "path": "frontend/app/components/draw/axis-ticks-selected.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:5a77573a9de335cd1799181f32705dcd8ad0e843081a13f770914e4e7c3b9a50",
          "index_digest": "sha256:5a77573a9de335cd1799181f32705dcd8ad0e843081a13f770914e4e7c3b9a50",
          "worktree_digest": "sha256:5a77573a9de335cd1799181f32705dcd8ad0e843081a13f770914e4e7c3b9a50",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/app/components/matrix-view.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:de48c73456989dbafb8d58942bb35c19c7656c64ca630d2e97eade090ec1dde6",
          "index_digest": "sha256:de48c73456989dbafb8d58942bb35c19c7656c64ca630d2e97eade090ec1dde6",
          "worktree_digest": "sha256:de48c73456989dbafb8d58942bb35c19c7656c64ca630d2e97eade090ec1dde6",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/app/components/panel/manage-genotype.hbs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:6058d60f9ac554eb55b650deaf238b5cf2d420572b72d3a90110c433edd7d7cf",
          "index_digest": "sha256:6058d60f9ac554eb55b650deaf238b5cf2d420572b72d3a90110c433edd7d7cf",
          "worktree_digest": "sha256:6058d60f9ac554eb55b650deaf238b5cf2d420572b72d3a90110c433edd7d7cf",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/app/components/panel/manage-genotype.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:f8bc975f4a4b605239bdd9e8e46162753125ce68e59c0d7f543c85aadbb47c0c",
          "index_digest": "sha256:f8bc975f4a4b605239bdd9e8e46162753125ce68e59c0d7f543c85aadbb47c0c",
          "worktree_digest": "sha256:f8bc975f4a4b605239bdd9e8e46162753125ce68e59c0d7f543c85aadbb47c0c",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/app/models/block.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:7a5d49561440e1eb85e6ac6a3a2de0bd454512b3158ba07cb7a67401c0256277",
          "index_digest": "sha256:7a5d49561440e1eb85e6ac6a3a2de0bd454512b3158ba07cb7a67401c0256277",
          "worktree_digest": "sha256:7a5d49561440e1eb85e6ac6a3a2de0bd454512b3158ba07cb7a67401c0256277",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/app/utils/data/genotype-order.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:d4e01c352d8cec7b2bc8830d6e0ced58b620dae197f0f1eb9a85aeb889bb053b",
          "index_digest": "sha256:d4e01c352d8cec7b2bc8830d6e0ced58b620dae197f0f1eb9a85aeb889bb053b",
          "worktree_digest": "sha256:d4e01c352d8cec7b2bc8830d6e0ced58b620dae197f0f1eb9a85aeb889bb053b",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/package.json",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:3afb7a56fb044646d07e5ea6e76404387d12d97c034088b8be25f678fc81ff21",
          "index_digest": "sha256:3afb7a56fb044646d07e5ea6e76404387d12d97c034088b8be25f678fc81ff21",
          "worktree_digest": "sha256:3afb7a56fb044646d07e5ea6e76404387d12d97c034088b8be25f678fc81ff21",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/testem.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:eb4f1e1a0c59b2f754017c8496ea4318c56fb467b3b4d958986f08447472623e",
          "index_digest": "sha256:eb4f1e1a0c59b2f754017c8496ea4318c56fb467b3b4d958986f08447472623e",
          "worktree_digest": "sha256:eb4f1e1a0c59b2f754017c8496ea4318c56fb467b3b4d958986f08447472623e",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/tests/unit/components/panel/manage-genotype-haplotype-test.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:dcb1d0ddb22a7c69ef97beaeb2e0e2352132c3463c88b0d864da7a212e54d0f8",
          "index_digest": "sha256:dcb1d0ddb22a7c69ef97beaeb2e0e2352132c3463c88b0d864da7a212e54d0f8",
          "worktree_digest": "sha256:dcb1d0ddb22a7c69ef97beaeb2e0e2352132c3463c88b0d864da7a212e54d0f8",
          "untracked_digest": "absent"
        },
        {
          "path": "lb4app/lb3app/common/utilities/spreadsheet-read.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:d95b71c2bd89a086ee1ec8664c79e47587b677421e80965def482e7cb7490046",
          "index_digest": "sha256:d95b71c2bd89a086ee1ec8664c79e47587b677421e80965def482e7cb7490046",
          "worktree_digest": "sha256:d95b71c2bd89a086ee1ec8664c79e47587b677421e80965def482e7cb7490046",
          "untracked_digest": "absent"
        }
      ]
    },
    "files_to_modify": [
      {
        "file": "frontend/app/utils/data/haplotype-selection.js",
        "symbols": [],
        "intended_change": "NEW pure normalization, union, projection"
      },
      {
        "file": "frontend/app/services/data/haplotype-selection.js",
        "symbols": [],
        "intended_change": "NEW canonical ownership/revision service"
      },
      {
        "file": "frontend/app/components/panel/manage-genotype.js",
        "symbols": [
          "haplotypeToggle",
          "featureToggle",
          "featureToggleByName",
          "sampleFiltersClear",
          "gtBlockViewEffect",
          "sampleFiltersCopyEffect",
          "sampleFiltersMergeType",
          "selectedSNPsInBrushedDomain",
          "blockHaplotypeForClipboard"
        ],
        "intended_change": "Integrate commands/projection, explicit LD/upload entry points and export"
      },
      {
        "file": "frontend/app/components/draw/axis-ticks-selected.js",
        "symbols": [
          "clickTriangle"
        ],
        "intended_change": "Route add/remove and indicate true application state"
      },
      {
        "file": "frontend/app/components/matrix-view.js",
        "symbols": [
          "featureToggleRC",
          "haplotypeToggleRC"
        ],
        "intended_change": "Route manual ownership and LD actions"
      },
      {
        "file": "frontend/app/components/panel/manage-genotype.hbs",
        "symbols": [],
        "intended_change": "Selection list and diagnostic reports"
      },
      {
        "file": "frontend/app/models/block.js",
        "symbols": [
          "loadRequiredData",
          "valueCompute"
        ],
        "intended_change": "Explicit position extents; preserve QTL behaviour"
      },
      {
        "file": "lb4app/lb3app/common/utilities/spreadsheet-read.js",
        "symbols": [
          "featureAttributes"
        ],
        "intended_change": "Validate/map position list and aligned genotype/provenance fields"
      }
    ],
    "tests": [
      {
        "file": "frontend/tests/unit/components/panel/manage-genotype-haplotype-test.js",
        "scenarios": [
          "Allele-only invalidation",
          "Per-target effective cache keys",
          "Preserve matchHet/allowMissing isolation"
        ]
      },
      {
        "file": "frontend/tests/unit/utils/data/haplotype-selection-test.js",
        "scenarios": [
          "NEW: union/conflict/removal/scope/projection cases from section 8"
        ]
      },
      {
        "file": "frontend/tests/unit/services/data/haplotype-selection-test.js",
        "scenarios": [
          "NEW: ownership, revisions, idempotence, metadata loading"
        ]
      },
      {
        "file": "frontend/tests/integration/components/draw/axis-ticks-selected-haplotype-test.js",
        "scenarios": [
          "NEW: add, reject, remove and label state independence"
        ]
      }
    ],
    "verification_commands": [],
    "verification_notes": "Scripts verified; Chrome/runtime not exercised. Candidate commands listed in section 8, not asserted runnable. Documentation-only task.",
    "assumptions": [
      "Strict pair policy requires expected REF/ALT provenance; confirm with user before implementing acceptance rules.",
      "Verify representative upload column names and coordinate contract.",
      "Verify existing VCF lookup supports complete metadata queries, including all records at each position.",
      "Same reference coordinates only; no persistence in first version."
    ],
    "open_questions": [
      "Permit selected-base-only matching without complete expected pair, with warning, or require strict validation?",
      "Reuse complete metadata lookup or add endpoint?"
    ],
    "avoid": [
      "Do not repeat full repository discovery",
      "Do not call per-SNP toggles to construct a haplotype union",
      "Do not compare source-relative Ref/Alt flags across datasets",
      "Do not infer absence from unloaded/truncated/display-filtered results",
      "Do not refresh GitNexus; developer owns analyze",
      "Do not modify production code during this design task"
    ]
  }
}
```

## Assumptions and open questions (§12)

[assumed] Recommendation: strict REF/ALT pair validation with explicit provenance. Confirm whether position+chosen-base matching without known expected pair should instead be allowed with a warning; those are materially different acceptance rules. Verify the final spreadsheet column names against representative user files before implementation. [assumed] No liftover or strand conversion; only declared equivalent reference coordinates. [assumed] No server persistence of selection in the initial feature. The completeness and metadata-only capabilities of existing VCF lookup APIs remain unverified; verify before selecting an endpoint. Deferred: multi-allelic/indel/phase support, inferred haplotypes between sites, saving a composite as a new dataset, broad LD-block refactors and unrelated defects in merge helpers. GitNexus index is stale and from a sibling checkout; no graph blast-radius completeness claim, no index refresh, no PDG constraints asserted.

## Definition of done (§13)

The user can select compatible position-based haplotypes across diverse same-reference VCFs, retain overlapping SNPs, remove one without losing others' contributions, see rejected conflicts and per-dataset exclusions, and obtain sample filters using only validated target SNPs. Loading, brush and dataset changes retain a truthful selection/coverage state. Existing single-SNP and LD-block workflows still work through distinct entry points. Export preserves canonical positions/genotype values and required provenance. The specified unit, interaction and regression scenarios pass when implemented.
