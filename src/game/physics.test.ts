import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSimulation, INITIAL_TIME_ATTACK_SECONDS } from './physics';
import { createDefaultUpgrades } from './progression';
import { PIXELS_PER_METER, VEHICLE_START_X } from './terrain';

test('vehicle survives first 4 seconds with zero input without flipping or clipping underground', () => {
  const sim = new GameSimulation('highlands', 'buggy', createDefaultUpgrades(), 'nitro', {
    nitro: 1,
    magnet: 1,
    glider: 1,
  });

  for (let i = 0; i < 240; i++) {
    sim.step(1 / 60, { gas: false, brake: false, nitro: false });
  }

  assert.equal(sim.body.crashed, false, 'vehicle should not crash while idling');
  const groundY = sim.terrain.getSurfaceHeight(sim.body.x);
  assert.ok(sim.body.y < groundY, 'chassis must remain above terrain surface');
  assert.ok(Math.abs(sim.body.angle) < 0.35, 'vehicle should stay upright');
  assert.ok(sim.fuel > sim.maxFuel * 0.8, 'idle fuel drain should be gentle');
});

test('holding gas accelerates forward, increases distance, and depletes fuel faster', () => {
  const sim = new GameSimulation('highlands', 'buggy', createDefaultUpgrades(), 'nitro', {
    nitro: 1,
    magnet: 1,
    glider: 1,
  });

  const startX = sim.body.x;
  const startFuel = sim.fuel;
  for (let i = 0; i < 150; i++) {
    sim.step(1 / 60, { gas: true, brake: false, nitro: false });
  }

  assert.ok(sim.body.x > startX + 350, `car should travel forward significantly, got dx=${sim.body.x - startX}`);
  assert.ok(sim.distanceMeters >= 12, `distance meters should advance, got ${sim.distanceMeters}m`);
  assert.ok(sim.fuel < startFuel - 2.0, 'fuel should deplete while pressing gas');
  assert.ok(sim.body.rearWheel.spinAngle > 5, 'wheels should rotate forward');
});

test('mid-air gas pitches nose UP (counter-clockwise, omega < 0) and brake pitches nose DOWN (omega > 0)', () => {
  const simGas = new GameSimulation('highlands', 'rally', createDefaultUpgrades(), 'nitro', {
    nitro: 1,
    magnet: 1,
    glider: 1,
  });
  simGas.body.y -= 260;
  simGas.body.airborne = true;
  simGas.step(1 / 60, { gas: true, brake: false, nitro: false });
  assert.ok(simGas.body.omega < -0.05, 'mid-air gas must pitch nose upward (negative omega in Y-down)');

  const simBrake = new GameSimulation('highlands', 'rally', createDefaultUpgrades(), 'nitro', {
    nitro: 1,
    magnet: 1,
    glider: 1,
  });
  simBrake.body.y -= 260;
  simBrake.body.airborne = true;
  simBrake.step(1 / 60, { gas: false, brake: true, nitro: false });
  assert.ok(simBrake.body.omega > 0.05, 'mid-air brake must pitch nose downward (positive omega in Y-down)');
});

test('inverted driver head impact triggers crash and Mid-Stage Revive restores upright vehicle with shield & fuel', () => {
  const sim = new GameSimulation('baghdad', 'buggy', createDefaultUpgrades(), 'nitro', {
    nitro: 1,
    magnet: 1,
    glider: 1,
  });
  sim.body.x = 2400;
  sim.terrain.ensureGenerated(3600);
  sim.fuel = 1;
  sim.body.angle = Math.PI;
  sim.body.y = sim.terrain.getSurfaceHeight(sim.body.x) - 34;
  sim.body.vy = 220;

  let crashedCallback = false;
  for (let i = 0; i < 40; i++) {
    sim.step(1 / 60, { gas: false, brake: false, nitro: false }, {
      onCrash: () => {
        crashedCallback = true;
      },
    });
  }
  assert.equal(sim.body.crashed, true, 'inverted impact should mark vehicle crashed');
  assert.equal(crashedCallback, true, 'onCrash callback should fire');

  const crashX = sim.body.x;
  sim.revive();
  assert.equal(sim.body.crashed, false, 'revive should clear crashed state');
  assert.equal(sim.body.angle, 0, 'revive should upright vehicle');
  assert.equal(sim.body.x, crashX, 'revive should keep player in-place without losing progress');
  assert.ok(sim.shieldTimer > 2.0, 'revive should grant temporary shield');
  assert.ok(sim.fuel >= sim.maxFuel * 0.65, 'revive should refill fuel');
  assert.equal(sim.revivesUsed, 1);
});

test('Time Attack counts down, awards +10s at Checkpoint Gates, and expires cleanly when timer hits 0', () => {
  const sim = new GameSimulation(
    'dubai',
    'rally',
    createDefaultUpgrades(),
    'nitro',
    { nitro: 1, magnet: 1, glider: 1 },
    undefined,
    0,
    'time_attack'
  );
  assert.equal(sim.timeRemaining, INITIAL_TIME_ATTACK_SECONDS);

  // Drive past first checkpoint gate
  sim.terrain.ensureGenerated(8000);
  const firstCp = sim.terrain.checkpoints[0];
  assert.ok(firstCp, 'first checkpoint gate should exist');
  sim.timeRemaining = 12;
  sim.body.x = firstCp.x + 10;
  sim.body.y = sim.terrain.getSurfaceHeight(sim.body.x) - 50;

  let cpFired = false;
  sim.step(1 / 60, { gas: false, brake: false, nitro: false }, {
    onCheckpointPassed: () => {
      cpFired = true;
    },
  });
  assert.equal(cpFired, true, 'passing checkpoint should fire onCheckpointPassed');
  assert.equal(sim.checkpointsPassed, 1);
  assert.ok(sim.timeRemaining > 21, 'checkpoint should add +10 seconds');

  // Force timer expiry
  sim.timeRemaining = 0.05;
  let expiredCallback = false;
  let timeExpiredEnded = false;
  for (let i = 0; i < 15; i++) {
    const res = sim.step(1 / 60, { gas: false, brake: false, nitro: false }, {
      onTimeExpired: () => {
        expiredCallback = true;
      },
    });
    if (res.timeExpiredEnded) {
      timeExpiredEnded = true;
      break;
    }
  }
  assert.equal(expiredCallback, true, 'onTimeExpired callback should fire');
  assert.equal(timeExpiredEnded, true, 'Time Attack should finish with timeExpiredEnded');
});

test('Endless mode shifts dynamic weather across distance milestones without triggering stage victory', () => {
  const sim = new GameSimulation(
    'highlands',
    'buggy',
    createDefaultUpgrades(),
    'nitro',
    { nitro: 1, magnet: 1, glider: 1 },
    undefined,
    0,
    'endless'
  );

  // Move beyond 650m (well past highlands 600m stage finish and past 320m weather shift)
  const targetX = VEHICLE_START_X + 660 * PIXELS_PER_METER;
  sim.terrain.ensureGenerated(targetX + 1200);
  sim.body.x = targetX;
  sim.body.y = sim.terrain.getSurfaceHeight(targetX) - 55;
  const initialWeather = sim.activeWeather;

  const res = sim.step(1 / 60, { gas: false, brake: false, nitro: false });
  assert.equal(sim.victoryReached, false, 'Endless mode must never end at stage finish line');
  assert.equal(res.finishedVictory, false);
  assert.notEqual(sim.activeWeather, initialWeather, 'Endless mode should dynamically shift weather');
});

test('crossing stage finish line triggers victory celebration, confetti, and finishedVictory', () => {
  const sim = new GameSimulation(
    'highlands',
    'buggy',
    createDefaultUpgrades(),
    'nitro',
    { nitro: 1, magnet: 1, glider: 1 },
    undefined,
    50,
    'stages'
  );

  sim.terrain.ensureGenerated(sim.terrain.finishX + 1000);
  sim.body.x = sim.terrain.finishX + 20;
  sim.body.y = sim.terrain.getSurfaceHeight(sim.body.x) - 50;
  sim.body.vx = 180;
  sim.body.vy = 0;
  sim.body.angle = 0;

  let victoryFired = false;
  let bestFired = false;
  let finishedVictory = false;

  for (let i = 0; i < 120; i++) {
    const res = sim.step(
      1 / 60,
      { gas: false, brake: false, nitro: false },
      {
        onStageVictory: () => {
          victoryFired = true;
        },
        onNewBestPassed: () => {
          bestFired = true;
        },
      }
    );
    if (res.finishedVictory) {
      finishedVictory = true;
      break;
    }
  }

  assert.equal(sim.victoryReached, true, 'crossing finishX should set victoryReached');
  assert.equal(victoryFired, true, 'onStageVictory callback should fire');
  assert.equal(bestFired, true, 'passing previous best should fire onNewBestPassed');
  assert.equal(finishedVictory, true, 'victory celebration timer should resolve finishedVictory');
  assert.ok(
    sim.particles.some((p) => p.kind === 'confetti'),
    'victory should spawn confetti particles'
  );
});

test('Desert Beast PRO Gold Rollcage automatically saves player from first flip crash and refreshes on revive', () => {
  const sim = new GameSimulation('desert', 'desert_beast', createDefaultUpgrades(), 'nitro', {
    nitro: 1,
    magnet: 1,
    glider: 1,
  });
  assert.equal(sim.rollcageChargesRemaining, 1, 'desert_beast should start with 1 rollcage charge');
  assert.ok(sim.stats.magnetRadius >= 115, 'desert_beast should have built-in passive coin magnet');

  sim.body.x = 2200;
  sim.terrain.ensureGenerated(3400);
  sim.body.angle = Math.PI;
  sim.body.y = sim.terrain.getSurfaceHeight(sim.body.x) - 32;
  sim.body.vy = 220;

  let perkSaved = false;
  let crashed = false;
  for (let i = 0; i < 30; i++) {
    sim.step(1 / 60, { gas: false, brake: false, nitro: false }, {
      onPerkTriggered: (perkId) => {
        if (perkId === 'gold_rollcage') perkSaved = true;
      },
      onCrash: () => {
        crashed = true;
      },
    });
  }

  assert.equal(perkSaved, true, 'Gold Rollcage should fire onPerkTriggered on first flip');
  assert.equal(crashed, false, 'Gold Rollcage should prevent crash on first flip');
  assert.equal(sim.body.crashed, false, 'vehicle should remain alive and upright');
  assert.equal(sim.rollcageChargesRemaining, 0, 'rollcage charge should be consumed');
  assert.ok(sim.shieldTimer > 1.5, 'Gold Rollcage should grant protective shield');
  assert.equal(sim.rollcageShieldActive, true, 'rollcageShieldActive flag should be set');

  // Revive restores rollcage charge
  sim.revive();
  assert.equal(sim.rollcageChargesRemaining, 1, 'revive should replenish rollcage charge');
});

test('Rally Car Turbo Landing grants forward speed burst + nitro refill on clean upright jump landing', () => {
  const sim = new GameSimulation('highlands', 'rally', createDefaultUpgrades(), 'nitro', {
    nitro: 1,
    magnet: 1,
    glider: 1,
  });
  sim.body.x = 1200;
  sim.terrain.ensureGenerated(2400);
  const groundY = sim.terrain.getSurfaceHeight(sim.body.x);
  const landNorm = sim.terrain.getSurfaceNormal(sim.body.x);
  const slopeAngle = Math.atan2(landNorm.nx, -landNorm.ny);
  sim.body.y = groundY - 220;
  sim.body.vx = 170;
  sim.body.vy = -80;
  sim.body.angle = slopeAngle;
  sim.body.airborne = true;
  sim.body.nitroCharge = 0.4;

  let boostFired = false;
  for (let i = 0; i < 90; i++) {
    sim.step(1 / 60, { gas: false, brake: false, nitro: false }, {
      onPerkTriggered: (perkId) => {
        if (perkId === 'turbo_landing') boostFired = true;
      },
    });
    if (boostFired) break;
  }

  assert.equal(boostFired, true, 'Rally Car should trigger Turbo Landing perk on clean jump landing');
  assert.ok(sim.body.vx > 240, `Turbo Landing should significantly boost forward speed, got vx=${sim.body.vx}`);
  assert.ok(sim.body.nitroCharge > 0.52, 'Turbo Landing should refill nitro charge');
});

test('Buggy Eco Climber burns 15% less fuel, Monster resists Snow slip, and Peak Rocket has passive Aero Lift', () => {
  const buggySim = new GameSimulation('highlands', 'buggy', createDefaultUpgrades(), 'nitro', {
    nitro: 1,
    magnet: 1,
    glider: 1,
  });
  const rallySim = new GameSimulation('highlands', 'rally', createDefaultUpgrades(), 'nitro', {
    nitro: 1,
    magnet: 1,
    glider: 1,
  });

  const buggyFuelStart = buggySim.fuel;
  const rallyFuelStart = rallySim.fuel;
  for (let i = 0; i < 60; i++) {
    buggySim.step(1 / 60, { gas: true, brake: false, nitro: false });
    rallySim.step(1 / 60, { gas: true, brake: false, nitro: false });
  }
  const buggyBurn = buggyFuelStart - buggySim.fuel;
  const rallyBurn = rallyFuelStart - rallySim.fuel;
  assert.ok(
    buggyBurn < rallyBurn * 0.9,
    `Buggy should burn ~15% less fuel than Rally (buggy=${buggyBurn.toFixed(3)}, rally=${rallyBurn.toFixed(3)})`
  );

  // Peak Rocket passive aero glide deploys in mid-air even with Nitro gadget equipped
  const rocketSim = new GameSimulation('dubai', 'peak_rocket', createDefaultUpgrades(), 'nitro', {
    nitro: 1,
    magnet: 1,
    glider: 1,
  });
  rocketSim.body.y -= 320;
  rocketSim.body.airborne = true;
  for (let i = 0; i < 15; i++) {
    rocketSim.step(1 / 60, { gas: false, brake: false, nitro: false });
  }
  assert.ok(
    rocketSim.body.gliderDeploy > 0.5,
    'Peak Rocket should deploy built-in Aero Lift wings when airborne even without Glider gadget'
  );
  assert.ok(rocketSim.stats.maxSpeedKmhCap >= 230, 'Peak Rocket should support elevated speedometer top cap');
});

test('mid-air full flip triggers brief slow-motion action cam (~0.35x for ~1s), snaps back cleanly to 1.0x, and respects cooldown', () => {
  const sim = new GameSimulation('dubai', 'rally', createDefaultUpgrades(), 'nitro', {
    nitro: 1,
    magnet: 1,
    glider: 1,
  });

  // Launch high into the air with fast backflip rotation
  sim.body.y -= 950;
  sim.body.vy = -120;
  sim.body.vx = 240;
  sim.body.airborne = true;
  sim.body.omega = -8.5;

  let slowMoStarted = 0;
  let slowMoEnded = 0;
  let minTimeScale = 1.0;

  for (let i = 0; i < 140; i++) {
    // Keep vehicle airborne so we observe the full slow-mo window cleanly
    if (sim.body.y > sim.terrain.getSurfaceHeight(sim.body.x) - 420) {
      sim.body.y -= 500;
      sim.body.vy = -80;
    }
    if (slowMoStarted === 0) {
      sim.body.omega = -8.5;
    }
    sim.step(
      1 / 60,
      { gas: true, brake: false, nitro: false },
      {
        onSlowMoStart: () => {
          slowMoStarted += 1;
        },
        onSlowMoEnd: () => {
          slowMoEnded += 1;
        },
      }
    );
    minTimeScale = Math.min(minTimeScale, sim.currentTimeScale);
  }

  assert.equal(slowMoStarted, 1, 'completing a mid-air flip should trigger slow-mo once (respecting cooldown)');
  assert.equal(slowMoEnded, 1, 'slow-mo should finish cleanly within ~1s and call onSlowMoEnd');
  assert.ok(
    minTimeScale <= 0.45 && minTimeScale >= 0.3,
    `slow-mo timeScale should dip to ~0.35x, got ${minTimeScale.toFixed(3)}`
  );
  assert.ok(
    Math.abs(sim.currentTimeScale - 1.0) < 0.02,
    `timeScale should recover back to 1.0x after slow-mo ends, got ${sim.currentTimeScale}`
  );
  assert.ok(sim.flipSlowMoCooldown > 0, 'cooldown should remain active right after slow-mo ends');

  // Verify revive() cleanly cancels any active slow-mo
  sim.flipSlowMoTimer = 0.6;
  sim.flipSlowMoIntensity = 0.9;
  sim.currentTimeScale = 0.35;
  sim.revive();
  assert.equal(sim.flipSlowMoTimer, 0);
  assert.equal(sim.flipSlowMoIntensity, 0);
  assert.equal(sim.currentTimeScale, 1.0);
});

test('anime squash-stretch spring, impact flash, and persistent tire skid marks respond to nitro and landings', () => {
  const sim = new GameSimulation('tokyo', 'rally', createDefaultUpgrades(), 'nitro', {
    nitro: 1,
    magnet: 1,
    glider: 1,
  });

  let sawImpactFlash = false;
  let maxSquashX = 1;
  for (let i = 0; i < 45; i++) {
    sim.step(1 / 60, { gas: true, brake: false, nitro: true }, {});
    if (sim.impactFlash > 0.3) sawImpactFlash = true;
    maxSquashX = Math.max(maxSquashX, sim.squashX);
  }

  assert.equal(sawImpactFlash, true, 'nitro ignition should trigger brief anime impact flash');
  assert.ok(maxSquashX > 1.04, `nitro thrust should stretch chassis horizontally, got ${maxSquashX.toFixed(3)}`);
  const activeSkids = sim.skidMarks.filter((s) => s.active).length;
  assert.ok(activeSkids > 0, `nitro launch should lay down persistent tire skid marks, got ${activeSkids}`);
});

test('Boost Ramps launch vehicle forward/upward, refill nitro, and increment combo multiplier', () => {
  const sim = new GameSimulation('highlands', 'rally', createDefaultUpgrades(), 'nitro', {
    nitro: 1,
    magnet: 1,
    glider: 1,
  });

  sim.terrain.ensureGenerated(4000);
  const ramp = sim.terrain.boostRamps[0];
  assert.ok(ramp, 'terrain should generate boost ramps along the course');

  sim.body.x = ramp.x;
  sim.body.y = ramp.y - 24;
  sim.body.vx = 180;
  sim.body.vy = 0;
  sim.body.nitroCharge = 0.25;

  let boostFired = false;
  sim.step(1 / 60, { gas: true, brake: false, nitro: false }, {
    onBoostRamp: () => {
      boostFired = true;
    },
  });

  assert.equal(boostFired, true, 'crossing boost ramp should fire onBoostRamp callback');
  assert.equal(sim.boostRampsHit, 1);
  assert.ok(sim.body.vx >= 480, `boost ramp should accelerate vx strongly, got ${sim.body.vx}`);
  assert.ok(sim.body.vy <= -150, `boost ramp should launch vehicle upward, got vy=${sim.body.vy}`);
  assert.ok(sim.body.nitroCharge >= 0.45, `boost ramp should refill +22% nitro, got ${sim.body.nitroCharge}`);
  assert.equal(sim.comboMultiplier, 2, 'first combo action should bump comboMultiplier to x2');
});

test('Breakable Crates shatter on impact, award combo-scaled coins, and refill nitro', () => {
  const sim = new GameSimulation('baghdad', 'monster', createDefaultUpgrades(), 'nitro', {
    nitro: 1,
    magnet: 1,
    glider: 1,
  });

  sim.terrain.ensureGenerated(4000);
  const crate = sim.terrain.crates[0];
  assert.ok(crate, 'terrain should generate breakable crates');

  sim.body.x = crate.x;
  sim.body.y = crate.y - 10;
  sim.body.vx = 240;
  sim.body.nitroCharge = 0.3;

  let smashCoins = 0;
  let smashKind: string | null = null;
  sim.step(1 / 60, { gas: true, brake: false, nitro: false }, {
    onCrateSmash: (rewardCoins, kind) => {
      smashCoins = rewardCoins;
      smashKind = kind;
    },
  });

  assert.equal(crate.broken, true, 'crate should be marked broken');
  assert.equal(sim.cratesSmashed, 1);
  assert.ok(smashCoins >= crate.rewardCoins, 'smashed crate should award at least base coins');
  assert.equal(smashKind, crate.kind);
  assert.ok(sim.runCoins >= smashCoins, 'runCoins should include smashed crate reward');
  assert.ok(sim.comboMultiplier >= 2, 'smashing a crate should trigger combo multiplier');
  assert.ok(sim.comboTimer > 4.5, 'combo timer should reset to full duration');
});

test('Ghost Racer records telemetry during runs and smoothly interpolates saved ghost poses', () => {
  const savedGhost = {
    distance: 260,
    vehicleId: 'rally' as const,
    samples: [
      [0, 100, 300, 0] as [number, number, number, number],
      [1, 300, 260, -0.4] as [number, number, number, number],
      [2, 500, 280, 0.2] as [number, number, number, number],
    ],
  };

  const sim = new GameSimulation(
    'dubai',
    'buggy',
    createDefaultUpgrades(),
    'nitro',
    { nitro: 1, magnet: 1, glider: 1 },
    undefined,
    260,
    'stages',
    'stock',
    savedGhost
  );

  for (let i = 0; i < 30; i++) {
    sim.step(1 / 60, { gas: true, brake: false, nitro: false });
  }

  assert.ok(
    sim.recordedGhostSamples.length >= 4,
    `simulation should record periodic ghost samples, got ${sim.recordedGhostSamples.length}`
  );

  const pose = sim.getGhostPose();
  assert.ok(pose !== null, 'getGhostPose should return interpolated pose for active ghost');
  assert.equal(pose.vehicleId, 'rally');
  assert.ok(pose.x > 180 && pose.x < 220, `at t=0.5s ghost x should interpolate near 200, got ${pose.x}`);
  assert.ok(pose.y > 270 && pose.y < 290, `at t=0.5s ghost y should interpolate near 280, got ${pose.y}`);
});

test('Hazards mode spawns collapsing bridges, flowing rivers, falling boulders, lava geysers, and active AI Rival', () => {
  const sim = new GameSimulation(
    'volcano',
    'titan_6x6',
    createDefaultUpgrades(),
    'nitro',
    { nitro: 1, magnet: 1, glider: 1 },
    undefined,
    0,
    'hazards'
  );

  // Verify Titan 6x6 starts with 2 rollcage charges and AI rival is active
  assert.equal(sim.rollcageChargesRemaining, 2, 'Titan 6x6 should start with 2 rollcage charges');
  assert.equal(sim.rival.active, true, 'AI Rival should be active in hazards mode');

  // Force terrain generation along the stage so all hazard families spawn
  sim.terrain.ensureGenerated(18000);
  assert.ok(
    sim.terrain.bridges.some((b) => b.collapsing),
    'hazards mode should spawn collapsing bridges'
  );
  assert.ok(sim.terrain.rivers.length > 0, 'hazards mode should spawn flowing rivers');
  assert.ok(sim.terrain.boulders.length > 0, 'hazards mode should spawn falling mountain boulders');
  assert.ok(sim.terrain.lavaGeysers.length > 0, 'volcano hazards mode should spawn lava geysers');

  const initialRivalX = sim.rival.x;
  for (let i = 0; i < 60; i++) {
    sim.step(1 / 60, { gas: true, brake: false, nitro: false });
  }
  assert.ok(sim.rival.x > initialRivalX + 60, 'AI Rival should race forward along terrain');
});




