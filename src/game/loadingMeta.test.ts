import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BOOT_LOADING_STEPS,
  getLoadingMetaForBiome,
  getLoadingStepLabel,
  getLoadingThemeForBiome,
  getModeBadgeLabel,
  RACE_LOADING_STEPS,
} from './loadingMeta';
import type { BiomeId } from './types';

describe('loadingMeta', () => {
  it('maps Arabian desert/city biomes to arab artwork and mountain/snow biomes to peaks', () => {
    const arabBiomes: BiomeId[] = ['desert', 'baghdad', 'dubai'];
    const peakBiomes: BiomeId[] = ['highlands', 'forest', 'kurdistan', 'snow'];

    for (const id of arabBiomes) {
      assert.equal(getLoadingThemeForBiome(id), 'arab');
      assert.equal(getLoadingMetaForBiome(id).theme, 'arab');
      assert.ok(getLoadingMetaForBiome(id).tip.length > 10);
    }

    for (const id of peakBiomes) {
      assert.equal(getLoadingThemeForBiome(id), 'peaks');
      assert.equal(getLoadingMetaForBiome(id).theme, 'peaks');
      assert.ok(getLoadingMetaForBiome(id).tip.length > 10);
    }
  });

  it('returns progressive Arabic loading step labels from 0% to 100%', () => {
    assert.equal(getLoadingStepLabel('boot', 0), BOOT_LOADING_STEPS[0]);
    assert.equal(getLoadingStepLabel('boot', 100), BOOT_LOADING_STEPS[BOOT_LOADING_STEPS.length - 1]);
    assert.equal(getLoadingStepLabel('race', 0), RACE_LOADING_STEPS[0]);
    assert.equal(getLoadingStepLabel('race', 100), RACE_LOADING_STEPS[RACE_LOADING_STEPS.length - 1]);
  });

  it('returns localized mode badge labels', () => {
    assert.equal(getModeBadgeLabel('stages'), 'وضع المراحل');
    assert.equal(getModeBadgeLabel('endless'), 'اللعب المفتوح');
    assert.equal(getModeBadgeLabel('time_attack'), 'سباق الوقت');
  });
});
