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

test('Unity Ads config uses exact Android Game ID, placements, and Production Mode', () => {
  assert.equal(UNITY_ADS_CONFIG.androidGameId, '800565711');
  assert.equal(UNITY_ADS_CONFIG.placements.rewarded, 'BP_Rewarded_Android');
  assert.equal(UNITY_ADS_CONFIG.placements.interstitial, 'BP_Interstitial_Android');
  assert.equal(UNITY_ADS_CONFIG.testMode, false);
  assert.equal(UNITY_ADS_CONFIG.interstitialEveryRuns, 4);
  assert.equal(UNITY_ADS_CONFIG.interstitialCooldownMs, 120_000);
  assert.equal(getLastAdError(), null);
  assert.ok(
    !formatAdDiagnosticToast('INVALID_ARGUMENT (BP_Rewarded_Android)').includes('INVALID_ARGUMENT'),
    'production diagnostic toast should stay clean and hide raw internal error codes'
  );
});

test('interstitial trigger fires strictly on every 4th finished run with 2-minute cooldown and skips when remove_ads is owned', () => {
  const t0 = 1_000_000;
  assert.equal(shouldTriggerInterstitial(0, 4, false, 0, t0), false);
  assert.equal(shouldTriggerInterstitial(1, 4, false, 0, t0), false);
  assert.equal(shouldTriggerInterstitial(2, 4, false, 0, t0), false);
  assert.equal(shouldTriggerInterstitial(3, 4, false, 0, t0), false);
  assert.equal(shouldTriggerInterstitial(4, 4, false, 0, t0), true);
  assert.equal(shouldTriggerInterstitial(8, 4, false, 0, t0), true);
  // Rapid deaths inside 120s cooldown are suppressed even on 4th run
  assert.equal(shouldTriggerInterstitial(4, 4, false, t0, t0 + 45_000, 120_000), false);
  assert.equal(shouldTriggerInterstitial(4, 4, false, t0, t0 + 125_000, 120_000), true);
  // Owned remove_ads suppresses interstitials on every run
  assert.equal(shouldTriggerInterstitial(4, 4, true, 0, t0), false);
  assert.equal(shouldTriggerInterstitial(8, 4, true, 0, t0), false);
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
