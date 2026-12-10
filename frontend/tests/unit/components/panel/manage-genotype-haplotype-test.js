import { module, test } from 'qunit';
import EmberObject, { get, set } from '@ember/object';
import { run } from '@ember/runloop';
import PanelManageGenotypeComponent from 'pretzel-frontend/components/panel/manage-genotype';

const methods = PanelManageGenotypeComponent.prototype;

module('Unit | Component | panel/manage-genotype | missing haplotype calls', function() {
  test('missing policy separates cache reads, writes and throttled requests', async function(assert) {
    const settings = EmberObject.create({ filterSamplesByHaplotype: true, matchHet: false, allowMissing: false });
    const dataset = EmberObject.create({ id: 'dataset', genotypeId: 'dataset', _meta: {} });
    dataset.hasTag = () => false;
    const block = EmberObject.create({ id: 'block', name: '1A', datasetId: dataset });
    const features = [EmberObject.create({ value_0: 10 })];
    features[0][Symbol.for('matchRef')] = true;
    const pending = [];
    const context = {
      args: { userSettings: settings },
      sampleCache: EmberObject.create({ filteredByGenotype: {}, filteredByGenotypeCount: 0 }),
      selectedSNPsInBrushedDomain: () => features,
      selectedSNPsToKey: methods.selectedSNPsToKey,
      selectedSNPsToKeyWithSortAndMap: methods.selectedSNPsToKeyWithSortAndMap,
      vcfGenotypeSamplesDataset: methods.vcfGenotypeSamplesDataset,
      viewedVCFBlocks: [], receivedNamesCount: 0,
      auth: { genotypeSamples(blockArg, datasetId, scope, filter) {
        return new Promise(resolve => pending.push({ filter, resolve }));
      } },
      showError(name, error) { throw error; },
    };
    const strictKey = methods.selectedSNPsToKeyWithSortAndMap.call(context, features);
    const strict = run(() => methods.vcfGenotypeSamplesBlock.call(context, block));
    set(settings, 'allowMissing', true);
    const permissiveKey = methods.selectedSNPsToKeyWithSortAndMap.call(context, features);
    const permissive = run(() => methods.vcfGenotypeSamplesBlock.call(context, block));
    assert.notEqual(strictKey, permissiveKey);
    assert.equal(pending.length, 2, 'toggling bypasses the previous throttled request');
    assert.false(pending[0].filter.allowMissing);
    assert.true(pending[1].filter.allowMissing);

    // Complete the old request last: its response must not replace the active policy.
    pending[1].resolve('exact\nmissing');
    await permissive;
    pending[0].resolve('exact');
    await strict;
    assert.deepEqual(methods.blockFilteredSamplesGet.call(context, block), ['exact', 'missing']);
    set(settings, 'allowMissing', false);
    assert.deepEqual(methods.blockFilteredSamplesGet.call(context, block), ['exact']);
  });

  test('the block filter invalidates when the missing policy changes', function(assert) {
    const settings = EmberObject.create({ allowMissing: false });
    const block = EmberObject.create({
      controls: { userSettings: { genotype: settings } },
    });
    const context = {
      genotypeSamplesFilteredByHaplotypes() {
        return settings.allowMissing ? ['exact', 'missing'] : ['exact'];
      },
    };
    methods.blockSetup.call(context, block);
    assert.deepEqual(get(block, 'genotypeSamplesFilteredByHaplotypes'), ['exact']);
    set(settings, 'allowMissing', true);
    assert.deepEqual(get(block, 'genotypeSamplesFilteredByHaplotypes'), ['exact', 'missing']);
  });
});

module('Unit | Component | panel/manage-genotype | explicit SNP state', function() {
  test('selection is idempotent and removal uses the manually edited allele', function(assert) {
    const feature = EmberObject.create({blockId: EmberObject.create()});
    const filters = [];
    const symbol = Symbol.for('matchRef');
    const calls = [];
    const context = {
      blockSampleFilters: () => filters,
      featureToggle(target, column) {
        calls.push(column);
        const value = {Ref: true, Alt: false, Null: null}[column];
        const index = filters.indexOf(target);
        if (index >= 0 && target[symbol] === value) {
          filters.splice(index, 1);
        } else if (index < 0) {
          filters.push(target);
        }
        target[symbol] = value;
      },
    };
    const apply = (selected) => methods.featureSelectionSet.call(context, feature, 'Ref', selected);
    apply(true);
    apply(true);
    assert.deepEqual(calls, ['Ref']);
    context.featureToggle(feature, 'Alt');
    apply(false);
    assert.deepEqual(filters, []);
    assert.equal(calls[calls.length - 1], 'Alt');
    const count = calls.length;
    apply(false);
    assert.equal(calls.length, count, 'already-off SNP stays off');
  });
});

module('Unit | Component | panel/manage-genotype | haplotype application', function() {
  test('overlap is atomic and deselection clears only the original loaded snapshot', function(assert) {
    const reference = EmberObject.create({id: 'reference'});
    const snp = (name, position) => EmberObject.create({name, value_0: position, values: {ref: 'A', alt: 'G'}});
    const first = snp('rs1', 100);
    const block = EmberObject.create({referenceBlock: reference, features: [first], datasetId: {id: 'vcf'}});
    const source = EmberObject.create({referenceBlock: reference});
    const h1 = EmberObject.create({name: 'H1', blockId: source, values: {snpPositions: [100, 200], Allele: 'AA'}});
    const h2 = EmberObject.create({name: 'H2', blockId: source, values: {snpPositions: [200], Allele: 'A'}});
    const active = new Set();
    const context = {
      gtBlocks: [block], selectedHaplotypes: [],
      featureToggleByName: methods.featureToggleByName,
      featureSelectionSet(feature, column, selected) { selected ? active.add(feature) : active.delete(feature); },
      haplotypeFiltersApply() {},
    };
    assert.true(methods.haplotypeToggle.call(context, h1).accepted);
    assert.true(active.has(first));
    assert.false(methods.haplotypeToggle.call(context, h2).accepted, 'unloaded declared overlap still rejects');
    assert.equal(context.selectedHaplotypes.length, 1);
    active.delete(first); // user manually toggles it off
    const later = snp('rs2', 200);
    block.features.push(later);
    active.add(later); // unrelated manual selection after loading
    methods.haplotypeToggle.call(context, h1);
    assert.false(active.has(first), 'already-off SNP stays off');
    assert.true(active.has(later), 'later-loaded SNP is outside the removal snapshot');
    methods.haplotypeToggle.call(context, h1);
    assert.equal(context.selectedHaplotypes[0].targets.length, 2, 'reselection includes new loaded SNPs');
  });
});
