import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatAdDiagnosticToast,
  formatCooldownSeconds,
  getFreeGemCooldownRemainingMs,
  getLastAdError,
  shouldTriggerInterstitial,
  UNITY_ADS_CONFIG,
} from './ads';

test('Unity Ads config uses exact Android Game ID, placements, and Test Mode', () => {
  assert.equal(UNITY_ADS_CONFIG.androidGameId, '800565711');
  assert.equal(UNITY_ADS_CONFIG.placements.rewarded, 'BP_Rewarded_Android');
  assert.equal(UNITY_ADS_CONFIG.placements.interstitial, 'BP_Interstitial_Android');
  assert.equal(UNITY_ADS_CONFIG.testMode, true);
  assert.equal(UNITY_ADS_CONFIG.interstitialEveryRuns, 3);
  assert.equal(getLastAdError(), null);
  assert.ok(
    formatAdDiagnosticToast('INVALID_ARGUMENT (BP_Rewarded_Android)').includes('INVALID_ARGUMENT'),
    'diagnostic toast should surface exact Unity Ads error in Test Mode'
  );
});

test('interstitial trigger fires strictly on every 3rd finished run or crash and skips when remove_ads is owned', () => {
  assert.equal(shouldTriggerInterstitial(0), false);
  assert.equal(shouldTriggerInterstitial(1), false);
  assert.equal(shouldTriggerInterstitial(2), false);
  assert.equal(shouldTriggerInterstitial(3), true);
  assert.equal(shouldTriggerInterstitial(4), false);
  assert.equal(shouldTriggerInterstitial(5), false);
  assert.equal(shouldTriggerInterstitial(6), true);
  assert.equal(shouldTriggerInterstitial(9), true);
  // Owned remove_ads suppresses interstitials on every run
  assert.equal(shouldTriggerInterstitial(3, 3, true), false);
  assert.equal(shouldTriggerInterstitial(6, 3, true), false);
});

test('free-gem rewarded ad cooldown tracks remaining time and clears after 60 seconds', () => {
  const claimAt = 1_000_000;
  assert.equal(getFreeGemCooldownRemainingMs(0, claimAt), 0);
  assert.equal(getFreeGemCooldownRemainingMs(claimAt, claimAt + 15_000), 45_000);
  assert.equal(formatCooldownSeconds(45_000), '45s');
  assert.equal(formatCooldownSeconds(1_200), '2s');
  assert.equal(getFreeGemCooldownRemainingMs(claimAt, claimAt + 60_000), 0);
  assert.equal(getFreeGemCooldownRemainingMs(claimAt, claimAt + 90_000), 0);
});
