import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyVehicleSkin,
  BIOMES,
  canClaimDailyReward,
  claimDailyMission,
  claimDailyReward,
  claimMilestone,
  completeStageAndUnlockNext,
  computeEffectiveStats,
  computePlayerLevel,
  computeVehicleRatings,
  countClaimableDailyMissions,
  createDefaultSaveData,
  createDefaultUpgrades,
  GAME_MODE_ORDER,
  GAME_MODES,
  getBiomeGemUnlockCost,
  getClaimableRewardsCount,
  getDailyMissionProgress,
  getDailyMissionsForDate,
  getReviveGemCost,
  getStageStars,
  getUpgradeCost,
  getUpgradeGemCost,
  parseSaveData,
  purchaseUpgrade,
  purchaseUpgradeWithGems,
  recordRunDailyMissionProgress,
  resetSaveData,
  saveBestGhostForBiome,
  spendGemsForRevive,
  unlockBiomeWithGems,
  unlockOrEquipGadget,
  unlockOrEquipSkin,
  unlockOrSelectVehicle,
  unlockSkinWithGems,
  unlockVehicleWithGems,
  upgradeGadget,
  VEHICLE_ORDER,
  VEHICLE_SKINS,
  VEHICLES,
} from './progression';
import { createStuntTracker, updateStuntTracker } from './stunts';

test('upgrade purchase deducts coins or Rare Gems and increases upgrade level & effective torque', () => {
  const save = createDefaultSaveData();
  const cost = getUpgradeCost('engine', 1);
  assert.ok(save.coins >= cost, 'starter coins should afford first engine upgrade');

  const beforeStats = computeEffectiveStats('buggy', save.upgrades.buggy, 'nitro', save.gadgetLevels);
  const next = purchaseUpgrade(save, 'buggy', 'engine');
  assert.ok(next !== null);
  assert.equal(next.coins, save.coins - cost);
  assert.equal(next.upgrades.buggy.engine, 2);

  // Gem upgrade path
  const gemCost = getUpgradeGemCost(2);
  const gemUpgraded = purchaseUpgradeWithGems(next, 'buggy', 'engine');
  assert.ok(gemUpgraded !== null);
  assert.equal(gemUpgraded.gems, next.gems - gemCost);
  assert.equal(gemUpgraded.upgrades.buggy.engine, 3);

  const afterStats = computeEffectiveStats('buggy', gemUpgraded.upgrades.buggy, 'nitro', gemUpgraded.gadgetLevels);
  assert.ok(afterStats.torque > beforeStats.torque);
  assert.ok(afterStats.maxSpeed > beforeStats.maxSpeed);
});

test('Rare Gems support instant vehicle unlock and escalating Mid-Stage Revive cost (1->2->4->6)', () => {
  const save = { ...createDefaultSaveData(), gems: 10 };
  const unlockedRally = unlockVehicleWithGems(save, 'rally');
  assert.ok(unlockedRally !== null);
  assert.equal(unlockedRally.selectedVehicle, 'rally');
  assert.equal(unlockedRally.gems, 2);

  assert.equal(getReviveGemCost(0), 1);
  assert.equal(getReviveGemCost(1), 2);
  assert.equal(getReviveGemCost(2), 4);
  assert.equal(getReviveGemCost(3), 6);

  const afterRevive1 = spendGemsForRevive(unlockedRally, 0);
  assert.ok(afterRevive1 !== null);
  assert.equal(afterRevive1.gems, 1);
  // Second revive costs 2 gems, so only 1 gem left is rejected
  assert.equal(spendGemsForRevive(afterRevive1, 1), null);
});

test('vehicle & gadget unlocks enforce coin cost and persist through JSON serialization (including sunset->desert migration)', () => {
  const save = { ...createDefaultSaveData(), coins: 2000 };
  assert.equal(unlockOrSelectVehicle(save, 'monster'), null, 'cannot afford 3000-coin monster truck');

  const withRally = unlockOrSelectVehicle(save, 'rally');
  assert.ok(withRally !== null);
  assert.equal(withRally.selectedVehicle, 'rally');
  assert.ok(withRally.unlockedVehicles.includes('rally'));

  const withMagnet = unlockOrEquipGadget(withRally, 'magnet');
  assert.ok(withMagnet !== null);
  assert.equal(withMagnet.equippedGadget, 'magnet');

  const upgradedMagnet = upgradeGadget(withMagnet, 'magnet');
  assert.ok(upgradedMagnet !== null);
  assert.equal(upgradedMagnet.gadgetLevels.magnet, 2);

  const restored = parseSaveData(JSON.stringify(upgradedMagnet));
  assert.equal(restored.selectedVehicle, 'rally');
  assert.equal(restored.equippedGadget, 'magnet');
  assert.equal(restored.gadgetLevels.magnet, 2);
  assert.ok(restored.unlockedBiomes.includes('baghdad'), 'Baghdad is unlocked by default');

  // Legacy sunset save migration
  const migrated = parseSaveData(
    JSON.stringify({
      selectedBiome: 'sunset',
      unlockedBiomes: ['highlands', 'desert'],
      bestByBiome: { highlands: 120, sunset: 410 },
    })
  );
  assert.equal(migrated.selectedBiome, 'desert');
  assert.equal(migrated.bestByBiome.desert, 410);
});

test('completing stages progressively unlocks all 10 worlds (including Cairo, Volcano, Tokyo) and supports early Gem unlock', () => {
  const save = createDefaultSaveData();
  assert.deepEqual(save.unlockedBiomes, ['highlands', 'baghdad']);

  const r1 = completeStageAndUnlockNext(save, 'highlands');
  assert.equal(r1.unlockedNextBiome, 'desert');
  assert.equal(r1.completionBonus, BIOMES.highlands.completionBonus);
  assert.equal(r1.completionGems, BIOMES.highlands.completionGems);
  assert.equal(r1.save.gems, save.gems + BIOMES.highlands.completionGems);

  // Replaying an already completed stage gives 40% repeat coins and 0 repeat gems
  const r1Repeat = completeStageAndUnlockNext(r1.save, 'highlands');
  assert.equal(r1Repeat.unlockedNextBiome, null);
  assert.equal(r1Repeat.completionGems, 0);
  assert.equal(r1Repeat.completionBonus, Math.round(BIOMES.highlands.completionBonus * 0.4));

  const r2 = completeStageAndUnlockNext(r1.save, 'desert');
  // Baghdad was already unlocked by default, so desert completion does not double-unlock it
  assert.equal(r2.unlockedNextBiome, null);
  const r3 = completeStageAndUnlockNext(r2.save, 'baghdad');
  assert.equal(r3.unlockedNextBiome, 'forest');
  const r4 = completeStageAndUnlockNext(r3.save, 'forest');
  assert.equal(r4.unlockedNextBiome, 'dubai');
  const r5 = completeStageAndUnlockNext(r4.save, 'dubai');
  assert.equal(r5.unlockedNextBiome, 'kurdistan');
  const r6 = completeStageAndUnlockNext(r5.save, 'kurdistan');
  assert.equal(r6.unlockedNextBiome, 'snow');
  const r7 = completeStageAndUnlockNext(r6.save, 'snow');
  assert.equal(r7.unlockedNextBiome, 'cairo');
  const r8 = completeStageAndUnlockNext(r7.save, 'cairo');
  assert.equal(r8.unlockedNextBiome, 'volcano');
  const r9 = completeStageAndUnlockNext(r8.save, 'volcano');
  assert.equal(r9.unlockedNextBiome, 'tokyo');
  const r10 = completeStageAndUnlockNext(r9.save, 'tokyo');
  assert.equal(r10.unlockedNextBiome, null);
  assert.equal(r10.save.completedBiomes.length, 10);

  // Early stage unlock with Rare Gems
  const cairoCost = getBiomeGemUnlockCost('cairo');
  assert.equal(unlockBiomeWithGems({ ...save, gems: cairoCost - 1 }, 'cairo'), null);
  const earlyUnlocked = unlockBiomeWithGems({ ...save, gems: cairoCost + 2 }, 'cairo');
  assert.ok(earlyUnlocked !== null);
  assert.equal(earlyUnlocked.gems, 2);
  assert.equal(earlyUnlocked.selectedBiome, 'cairo');
  assert.ok(earlyUnlocked.unlockedBiomes.includes('cairo'));
  assert.equal(unlockBiomeWithGems(earlyUnlocked, 'cairo'), null);
});

test('daily rewards claim once per calendar day (with Day 3 bonus gem) and milestones award coins + gems', () => {
  const initial = createDefaultSaveData();
  assert.equal(canClaimDailyReward(initial, '2026-05-01'), true);
  assert.equal(getClaimableRewardsCount(initial, '2026-05-01'), 1);

  const day1 = claimDailyReward(initial, '2026-05-01');
  assert.ok(day1 !== null);
  assert.equal(day1.rewardCoins, 150);
  assert.equal(day1.rewardGems, 0);
  assert.equal(claimDailyReward(day1.save, '2026-05-01'), null);

  const day2 = claimDailyReward(day1.save, '2026-05-02');
  assert.ok(day2 !== null);
  assert.equal(day2.rewardCoins, 250);

  const day3 = claimDailyReward(day2.save, '2026-05-03');
  assert.ok(day3 !== null);
  assert.equal(day3.rewardCoins, 350);
  assert.equal(day3.rewardGems, 1, 'Day 3 streak should award 1 bonus Rare Gem');
  assert.equal(day3.save.gems, day2.save.gems + 1);

  // Milestone locked before reaching distance, claimable once reached with coins + gems
  assert.equal(claimMilestone(day3.save, 'dist_300'), null);
  const withDist = { ...day3.save, bestDistance: 350 };
  const milestoneRes = claimMilestone(withDist, 'dist_300');
  assert.ok(milestoneRes !== null);
  assert.equal(milestoneRes.rewardCoins, 200);
  assert.equal(milestoneRes.rewardGems, 1);
  assert.equal(milestoneRes.save.gems, withDist.gems + 1);
  assert.equal(claimMilestone(milestoneRes.save, 'dist_300'), null);
});

test('stunt tracker awards localized Arabic Back Flip, Front Flip, and Big Air (>1.2s) upon safe landing', () => {
  const tracker = createStuntTracker(0);
  const steps = 84;
  const dt = 1 / 60;
  let angle = 0;
  for (let i = 0; i < steps; i++) {
    angle -= (Math.PI * 2) / steps;
    const midEvents = updateStuntTracker(tracker, true, angle, dt, false);
    assert.equal(midEvents.length, 0);
  }
  const landedEvents = updateStuntTracker(tracker, false, angle, dt, false);
  const types = landedEvents.map((e) => e.type);
  assert.ok(types.includes('backflip'), 'should award backflip');
  assert.ok(types.includes('bigair'), 'should award big air for >1.2s');
  assert.ok(
    landedEvents.some((e) => e.label.includes('شقلبة خلفية')),
    'backflip label should be in Arabic'
  );
  assert.ok(
    landedEvents.some((e) => e.label.includes('قفزة عالية')),
    'big air label should be in Arabic'
  );
  assert.equal(tracker.totalFlips, 1);
  assert.equal(tracker.totalBigAirs, 1);
});

test('computePlayerLevel, getStageStars, settings persistence, and resetSaveData behave deterministically', () => {
  const base = createDefaultSaveData();
  assert.equal(base.settings.graphicsQuality, 'high');
  assert.equal(base.settings.controlSize, 'standard');
  assert.equal(base.settings.defaultCamera, 'side');
  assert.equal(base.settings.screenShake, true);
  assert.equal(base.settings.sfxVolume, 0.85);

  const lvl0 = computePlayerLevel(base);
  assert.equal(lvl0.level, 1);
  assert.equal(lvl0.xp, 0);

  // Progress stage stars: 0 -> 1 (35%) -> 2 (70%) -> 3 (100% / completed)
  assert.equal(getStageStars(base, 'highlands'), 0);
  const star1 = { ...base, bestByBiome: { ...base.bestByBiome, highlands: 220 } };
  assert.equal(getStageStars(star1, 'highlands'), 1);
  const star2 = { ...base, bestByBiome: { ...base.bestByBiome, highlands: 430 } };
  assert.equal(getStageStars(star2, 'highlands'), 2);
  const star3 = completeStageAndUnlockNext(star2, 'highlands').save;
  assert.equal(getStageStars(star3, 'highlands'), 3);

  // Player level scales cleanly with completed stages, best distance, and upgrades
  const progressed = {
    ...star3,
    bestDistance: 950,
    completedBiomes: ['highlands', 'desert', 'baghdad'] as typeof base.completedBiomes,
  };
  const lvlProgressed = computePlayerLevel(progressed);
  assert.ok(lvlProgressed.level >= 3, 'progressed player should level up');

  // Settings serialize and sanitize safely through parseSaveData
  const customized = {
    ...progressed,
    settings: {
      sfxVolume: 0.4,
      musicVolume: 0.7,
      graphicsQuality: 'medium' as const,
      screenShake: false,
      hapticsEnabled: false,
      controlSize: 'large' as const,
      defaultCamera: 'cockpit' as const,
    },
  };
  const restored = parseSaveData(JSON.stringify(customized));
  assert.deepEqual(restored.settings, customized.settings);

  // Invalid / out-of-range settings fall back or clamp safely
  const clamped = parseSaveData(
    JSON.stringify({
      settings: {
        sfxVolume: 4.5,
        musicVolume: -1,
        graphicsQuality: 'ultra_invalid',
        screenShake: 'nope',
        hapticsEnabled: 'invalid',
      },
    })
  );
  assert.equal(clamped.settings.sfxVolume, 1);
  assert.equal(clamped.settings.musicVolume, 0);
  assert.equal(clamped.settings.graphicsQuality, 'high');
  assert.equal(clamped.settings.screenShake, true);
  assert.equal(clamped.settings.hapticsEnabled, true);

  // Reset returns clean defaults
  const reset = resetSaveData();
  assert.equal(reset.coins, 250);
  assert.equal(reset.gems, 3);
  assert.equal(reset.completedBiomes.length, 0);
  assert.equal(reset.settings.graphicsQuality, 'high');
  assert.equal(reset.settings.musicVolume, 0.45);
  assert.equal(reset.settings.hapticsEnabled, true);
});

test('every vehicle has a unique Special Ability perk with distinct stat modifiers and unified 0..100 ratings', () => {
  const perkIds = new Set<string>();
  for (const vid of VEHICLE_ORDER) {
    const v = VEHICLES[vid];
    assert.ok(v.perk.name.length > 0, `${vid} must have Arabic perk name`);
    assert.ok(v.perk.description.length > 0, `${vid} must have Arabic perk description`);
    perkIds.add(v.perk.id);

    const stats = computeEffectiveStats(vid, createDefaultUpgrades(), 'nitro', {
      nitro: 1,
      magnet: 1,
      glider: 1,
    });
    const ratings = computeVehicleRatings(stats);
    assert.ok(ratings.speedPct > 0 && ratings.speedPct <= 100);
    assert.ok(ratings.torquePct > 0 && ratings.torquePct <= 100);
    assert.ok(ratings.gripPct > 0 && ratings.gripPct <= 100);
  }
  assert.equal(perkIds.size, VEHICLE_ORDER.length, 'each vehicle must have a unique perk ID');

  const buggyStats = computeEffectiveStats('buggy', createDefaultUpgrades(), 'nitro', { nitro: 1, magnet: 1, glider: 1 });
  const rallyStats = computeEffectiveStats('rally', createDefaultUpgrades(), 'nitro', { nitro: 1, magnet: 1, glider: 1 });
  const monsterStats = computeEffectiveStats('monster', createDefaultUpgrades(), 'nitro', { nitro: 1, magnet: 1, glider: 1 });
  const beastStats = computeEffectiveStats('desert_beast', createDefaultUpgrades(), 'nitro', { nitro: 1, magnet: 1, glider: 1 });
  const rocketStats = computeEffectiveStats('peak_rocket', createDefaultUpgrades(), 'nitro', { nitro: 1, magnet: 1, glider: 1 });

  assert.equal(buggyStats.fuelBurnScale, 0.85);
  assert.equal(buggyStats.stuntBonusMultiplier, 1.2);
  assert.ok(rallyStats.landingBoostSpeed > 0);
  assert.ok(rallyStats.nitroRechargeRate > buggyStats.nitroRechargeRate);
  assert.equal(monsterStats.terrainPenaltyResistance, 0.65);
  assert.equal(monsterStats.landingShockReduction, 0.35);
  assert.equal(beastStats.rollcageCharges, 1);
  assert.ok(beastStats.magnetRadius >= 115);
  assert.equal(rocketStats.passiveAeroGlide, true);
  assert.ok(rocketStats.nitroThrust > buggyStats.nitroThrust);
  assert.ok(rocketStats.gliderGravityScale < 0.9);
});

test('daily missions track run progress, reward coins + gems once, and reset on new calendar day', () => {
  const dayA = '2026-12-30';
  const missions = getDailyMissionsForDate(dayA);
  assert.equal(missions.length, 3);

  const initial = createDefaultSaveData();
  assert.equal(countClaimableDailyMissions(initial, dayA), 0);

  const bigBaghdadRun = {
    reason: 'victory' as const,
    gameMode: 'stages' as const,
    distance: 1000,
    isNewBest: true,
    bestDistance: 1000,
    coinsEarned: 800,
    gemsEarned: 1,
    stuntBonusCoins: 200,
    flipsCount: 4,
    bigAirCount: 2,
    fuelCansCollected: 5,
    checkpointsPassed: 0,
    vehicleId: 'buggy' as const,
    biomeId: 'baghdad' as const,
    stageCleared: true,
    completionBonus: 850,
    completionGems: 2,
    unlockedNextBiome: null,
    revivesUsed: 0,
    reviveGemCost: 1,
  };

  const progressed = recordRunDailyMissionProgress(initial, bigBaghdadRun, dayA);
  for (const m of missions) {
    assert.equal(getDailyMissionProgress(progressed, m, dayA), m.target);
  }
  assert.equal(countClaimableDailyMissions(progressed, dayA), 3);

  const first = missions[0];
  const claimed = claimDailyMission(progressed, first.id, dayA);
  assert.ok(claimed !== null);
  assert.equal(claimed.save.coins, progressed.coins + first.rewardCoins);
  assert.equal(claimed.save.gems, progressed.gems + first.rewardGems);
  assert.equal(claimDailyMission(claimed.save, first.id, dayA), null);
  assert.equal(countClaimableDailyMissions(claimed.save, dayA), 2);
});

test('vehicle paint & decal skins unlock via coins or gems, equip per vehicle, and recolor config', () => {
  const base = createDefaultSaveData();
  assert.equal(base.equippedSkins.buggy, 'stock');
  assert.equal(unlockOrEquipSkin(base, 'buggy', 'crimson_drift'), null, 'insufficient starter coins');

  const rich = { ...base, coins: 2000, gems: 10 };
  const boughtCoins = unlockOrEquipSkin(rich, 'buggy', 'crimson_drift');
  assert.ok(boughtCoins !== null);
  assert.equal(boughtCoins.coins, 2000 - VEHICLE_SKINS.crimson_drift.costCoins);
  assert.equal(boughtCoins.equippedSkins.buggy, 'crimson_drift');
  assert.ok(boughtCoins.unlockedSkins.includes('crimson_drift'));

  const recolored = applyVehicleSkin(VEHICLES.buggy, 'crimson_drift');
  assert.equal(recolored.primaryColor, VEHICLE_SKINS.crimson_drift.primaryColor);

  const boughtGems = unlockSkinWithGems(boughtCoins, 'rally', 'tokyo_cyber');
  assert.ok(boughtGems !== null);
  assert.equal(boughtGems.gems, 10 - VEHICLE_SKINS.tokyo_cyber.costGems);
  assert.equal(boughtGems.equippedSkins.rally, 'tokyo_cyber');
  assert.equal(boughtGems.equippedSkins.buggy, 'crimson_drift');
});

test('saveBestGhostForBiome stores best run per biome, caps samples, and sanitizes cleanly through parseSaveData', () => {
  const base = createDefaultSaveData();
  const sampleRun: [number, number, number, number][] = [
    [0, 120, 400, 0],
    [0.2, 200, 390, -0.1],
    [0.4, 290, 385, 0.05],
    [0.6, 380, 395, 0.12],
  ];

  // Distance below 55m threshold is ignored
  const ignoredShort = saveBestGhostForBiome(base, 'baghdad', 'buggy', 40, sampleRun);
  assert.equal(ignoredShort.ghostsByBiome.baghdad, undefined);

  // Valid run saves ghost
  const saved = saveBestGhostForBiome(base, 'baghdad', 'rally', 180, sampleRun);
  assert.equal(saved.ghostsByBiome.baghdad?.distance, 180);
  assert.equal(saved.ghostsByBiome.baghdad?.vehicleId, 'rally');
  assert.equal(saved.ghostsByBiome.baghdad?.samples.length, 4);

  // Shorter run does not overwrite existing better ghost
  const notOverwritten = saveBestGhostForBiome(saved, 'baghdad', 'buggy', 120, sampleRun);
  assert.equal(notOverwritten.ghostsByBiome.baghdad?.distance, 180);

  // Longer run replaces ghost and caps huge recordings <= 480 samples
  const hugeSamples: [number, number, number, number][] = Array.from({ length: 650 }, (_, i) => [
    i * 0.12,
    100 + i * 20,
    380,
    0,
  ]);
  const replaced = saveBestGhostForBiome(saved, 'baghdad', 'monster', 420, hugeSamples);
  assert.equal(replaced.ghostsByBiome.baghdad?.distance, 420);
  assert.equal(replaced.ghostsByBiome.baghdad?.vehicleId, 'monster');
  assert.ok((replaced.ghostsByBiome.baghdad?.samples.length ?? 0) <= 480);

  // Round-trip through parseSaveData keeps valid ghost & strips corrupt entries
  const serialized = JSON.parse(JSON.stringify(replaced));
  serialized.ghostsByBiome.invalid_biome = { distance: 999, vehicleId: 'buggy', samples: sampleRun };
  serialized.ghostsByBiome.dubai = { distance: 200, vehicleId: 'nonexistent', samples: sampleRun };
  const restored = parseSaveData(JSON.stringify(serialized));
  assert.equal(restored.ghostsByBiome.baghdad?.distance, 420);
  assert.equal(restored.ghostsByBiome.dubai, undefined);
  assert.equal((restored.ghostsByBiome as Record<string, unknown>).invalid_biome, undefined);
});

test('v2.2.0 adds Cyber GT, Titan 6x6, and Extreme Hazards mode with balanced perks and persistence', () => {
  assert.equal(VEHICLE_ORDER.length, 7, 'should expose all 7 vehicles');
  assert.ok(VEHICLE_ORDER.includes('cyber_gt'));
  assert.ok(VEHICLE_ORDER.includes('titan_6x6'));
  assert.ok(GAME_MODE_ORDER.includes('hazards'));
  assert.equal(GAME_MODES.hazards.id, 'hazards');

  const cyberStats = computeEffectiveStats('cyber_gt', createDefaultUpgrades(), 'nitro', {
    nitro: 1,
    magnet: 1,
    glider: 1,
  });
  assert.ok(cyberStats.nitroBurnScale < 0.75, 'Cyber GT should burn nitro much slower');
  assert.ok(cyberStats.boostRampBonus >= 1.15, 'Cyber GT should gain Boost Ramp bonus');

  const titanStats = computeEffectiveStats('titan_6x6', createDefaultUpgrades(), 'nitro', {
    nitro: 1,
    magnet: 1,
    glider: 1,
  });
  assert.ok(titanStats.hazardResistance >= 0.65, 'Titan 6x6 should resist 70% of hazard slowdowns/knocks');
  assert.equal(titanStats.rollcageCharges, 2, 'Titan 6x6 should start with 2 auto-recovery rollcage charges');

  const save = createDefaultSaveData();
  const roundTrip = parseSaveData(JSON.stringify({ ...save, selectedMode: 'hazards' }));
  assert.equal(roundTrip.selectedMode, 'hazards');
  assert.ok(roundTrip.upgrades.cyber_gt !== undefined);
  assert.ok(roundTrip.upgrades.titan_6x6 !== undefined);
});



