import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultSaveData } from './progression';
import {
  applyPurchaseRewardToSave,
  GEMS_PACK_ORDER,
  STORE_PRODUCTS,
} from './purchases';

test('Store catalog defines all exact Google Play Console product IDs and prices', () => {
  assert.deepEqual(GEMS_PACK_ORDER, ['gems_pack_small', 'gems_pack_medium', 'gems_pack_large']);
  assert.equal(STORE_PRODUCTS.gems_pack_small.gemsAwarded, 50);
  assert.equal(STORE_PRODUCTS.gems_pack_small.priceDisplay, '$0.99');
  assert.equal(STORE_PRODUCTS.gems_pack_medium.gemsAwarded, 150);
  assert.equal(STORE_PRODUCTS.gems_pack_medium.priceDisplay, '$2.49');
  assert.equal(STORE_PRODUCTS.gems_pack_large.gemsAwarded, 400);
  assert.equal(STORE_PRODUCTS.gems_pack_large.priceDisplay, '$4.99');
  assert.equal(STORE_PRODUCTS.remove_ads.priceDisplay, '$1.99');
  assert.equal(STORE_PRODUCTS.remove_ads.removesInterstitialAds, true);
  assert.equal(STORE_PRODUCTS.pro_bundle_car.priceDisplay, '$3.99');
  assert.equal(STORE_PRODUCTS.pro_bundle_car.gemsAwarded, 100);
  assert.equal(STORE_PRODUCTS.pro_bundle_car.unlockVehicleId, 'desert_beast');
});

test('applyPurchaseRewardToSave credits Gems packs cleanly', () => {
  const base = createDefaultSaveData();
  const { save: afterSmall } = applyPurchaseRewardToSave(base, 'gems_pack_small');
  assert.equal(afterSmall.gems, base.gems + 50);
  const { save: afterLarge } = applyPurchaseRewardToSave(afterSmall, 'gems_pack_large');
  assert.equal(afterLarge.gems, base.gems + 450);
});

test('applyPurchaseRewardToSave unlocks remove_ads and pro_bundle_car with maxed pro vehicle', () => {
  const base = createDefaultSaveData();
  assert.equal(base.removeAdsOwned, false);

  const { save: noAdsSave } = applyPurchaseRewardToSave(base, 'remove_ads');
  assert.equal(noAdsSave.removeAdsOwned, true);

  const { save: bundleSave } = applyPurchaseRewardToSave(noAdsSave, 'pro_bundle_car');
  assert.equal(bundleSave.gems, base.gems + 100);
  assert.equal(bundleSave.selectedVehicle, 'desert_beast');
  assert.ok(bundleSave.unlockedVehicles.includes('desert_beast'));
  assert.equal(bundleSave.upgrades.desert_beast.engine, 8);
  assert.equal(bundleSave.upgrades.desert_beast.tires, 8);
});
