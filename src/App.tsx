import { useCallback, useEffect, useRef, useState } from 'react';
import { DailyRewardModal } from './components/DailyRewardModal';
import { GarageModal } from './components/GarageModal';
import { GameHud } from './components/GameHud';
import { LoadingScreen } from './components/LoadingScreen';
import { MockAdOverlay } from './components/MockAdOverlay';
import { SettingsModal } from './components/SettingsModal';
import { ShopModal, type ShopTab } from './components/ShopModal';
import { StageSelectModal } from './components/StageSelectModal';
import { GameOverModal, PauseModal } from './components/StatusModals';
import { TitleOverlay } from './components/TitleOverlay';
import {
  getFreeGemCooldownRemainingMs,
  getLastFreeGemAdClaimTime,
  initializeUnityAds,
  isAdOverlayActive,
  markFreeGemAdClaimed,
  recordRunEndAndMaybeShowInterstitial,
  showRewardedAd,
} from './game/ads';
import { SoundEngine } from './game/audio';
import { GameSimulation, INITIAL_TIME_ATTACK_SECONDS } from './game/physics';
import {
  applyPurchaseRewardToSave,
  initializeBilling,
  purchaseProduct,
  restorePurchases,
  type PurchaseProductId,
} from './game/purchases';
import {
  BIOMES,
  claimDailyReward,
  claimMilestone,
  completeStageAndUnlockNext,
  getReviveGemCost,
  loadSaveData,
  persistSaveData,
  purchaseUpgrade,
  purchaseUpgradeWithGems,
  resetSaveData,
  spendGemsForRevive,
  unlockOrEquipGadget,
  unlockOrSelectVehicle,
  unlockVehicleWithGems,
  upgradeGadget,
  VEHICLES,
} from './game/progression';
import { GameRenderer } from './game/renderer';
import { renderVictoryCutscene, VICTORY_CUTSCENE_DURATION } from './game/victoryCinematic';
import type {
  BiomeId,
  CameraViewMode,
  GadgetId,
  GameMode,
  GameOverReason,
  GamePhase,
  GameSettings,
  HudSnapshot,
  InputState,
  RunSummary,
  SaveData,
  UpgradeKey,
  VehicleId,
} from './game/types';

function getBestMetersForMode(save: SaveData): number {
  if (save.selectedMode === 'endless') return save.bestEndlessDistance;
  if (save.selectedMode === 'time_attack') return save.bestTimeAttackDistance;
  return save.bestByBiome[save.selectedBiome] ?? 0;
}

function createInitialHud(save: SaveData): HudSnapshot {
  const biome = BIOMES[save.selectedBiome];
  const vehicle = VEHICLES[save.selectedVehicle];
  const prevBest = getBestMetersForMode(save);
  return {
    gameMode: save.selectedMode,
    distance: 0,
    bestDistance: prevBest,
    previousBest: prevBest,
    stageLength: biome.stageLengthMeters,
    stageName: biome.name,
    runCoins: 0,
    totalCoins: save.coins,
    runGems: 0,
    totalGems: save.gems,
    fuelRatio: 1,
    lowFuel: false,
    outOfFuelCoasting: false,
    timeRemaining: INITIAL_TIME_ATTACK_SECONDS,
    lowTime: false,
    nextCheckpointMeters: 165,
    checkpointsPassed: 0,
    shieldActive: false,
    activeWeather: biome.weatherType,
    speedKmh: 0,
    rpm: 0.14,
    nitroCharge: 1,
    nitroActive: false,
    airTime: 0,
    vehiclePerkName: vehicle.perk.name,
    vehiclePerkAccent: vehicle.perk.accentColor,
    vehiclePerkFlashing: false,
    vehiclePerkCharges: vehicle.perk.id === 'gold_rollcage' ? 1 : null,
    stuntBanner: null,
  };
}

export default function App() {
  const [save, setSave] = useState<SaveData>(() => {
    const loaded = loadSaveData();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('preview') === 'victory') {
        const biomeParam = params.get('biome') as BiomeId | null;
        const vehicleParam = params.get('vehicle') as VehicleId | null;
        return {
          ...loaded,
          selectedBiome: biomeParam && biomeParam in BIOMES ? biomeParam : loaded.selectedBiome,
          selectedVehicle: vehicleParam && vehicleParam in VEHICLES ? vehicleParam : loaded.selectedVehicle,
        };
      }
    }
    return loaded;
  });
  const [phase, setPhase] = useState<GamePhase>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('preview') === 'victory') return 'victory_cutscene';
      if (params.get('autostart') === '1') return 'playing';
    }
    return 'title';
  });
  const [bootLoading, setBootLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (
        params.get('autostart') === '1' ||
        params.get('skipboot') === '1' ||
        params.get('preview') === 'victory'
      ) {
        return false;
      }
    }
    return true;
  });
  const [raceLoading, setRaceLoading] = useState<{ save: SaveData } | null>(null);
  const [garageOpen, setGarageOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [shopTab, setShopTab] = useState<ShopTab>('gems');
  const [purchasingProductId, setPurchasingProductId] = useState<PurchaseProductId | null>(null);
  const [restoringPurchases, setRestoringPurchases] = useState(false);
  const [shopToast, setShopToast] = useState<{ id: number; message: string } | null>(null);
  const [stagesOpen, setStagesOpen] = useState(false);
  const [rewardsOpen, setRewardsOpen] = useState(false);
  const [rewardsTab, setRewardsTab] = useState<'daily' | 'achievements'>('daily');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraViewMode>(
    () => save.settings.defaultCamera
  );
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);
  const [adBusy, setAdBusy] = useState(false);
  const [victoryCoinsDoubled, setVictoryCoinsDoubled] = useState(false);
  const [lastFreeGemClaim, setLastFreeGemClaim] = useState<number>(() =>
    getLastFreeGemAdClaimTime()
  );
  const [freeGemCooldownMs, setFreeGemCooldownMs] = useState<number>(() =>
    getFreeGemCooldownRemainingMs(getLastFreeGemAdClaimTime())
  );
  const [hud, setHud] = useState<HudSnapshot>(() => createInitialHud(save));
  const [activeInput, setActiveInput] = useState<InputState>({
    gas: false,
    brake: false,
    nitro: false,
  });

  // Mutable refs for 60 FPS canvas loop decoupled from React reconciliation
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const saveRef = useRef<SaveData>(save);
  const phaseRef = useRef<GamePhase>(phase);
  const anyModalOpenRef = useRef<boolean>(false);
  const loadingActiveRef = useRef<boolean>(false);
  const cameraModeRef = useRef<CameraViewMode>(cameraMode);
  const simRef = useRef<GameSimulation | null>(null);
  const rendererRef = useRef<GameRenderer | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);
  const resizeCanvasRef = useRef<(() => void) | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Track already-banked run earnings so Mid-Stage Revive never double-counts coins or gems
  const bankedRunCoinsRef = useRef<number>(0);
  const bankedRunGemsRef = useRef<number>(0);
  const victoryCutsceneTimerRef = useRef<number>(0);
  const victoryFireworkBeatRef = useRef<number>(0);

  const keyInputRef = useRef<InputState>({ gas: false, brake: false, nitro: false });
  const touchInputRef = useRef<InputState>({ gas: false, brake: false, nitro: false });
  const stuntBannerRef = useRef<{ label: string; bonus: string; id: number; timer: number } | null>(null);
  const stuntIdRef = useRef(1);

  const anyModalOpen = garageOpen || shopOpen || stagesOpen || rewardsOpen || settingsOpen;
  const loadingActive = bootLoading || raceLoading !== null;
  saveRef.current = save;
  phaseRef.current = phase;
  anyModalOpenRef.current = anyModalOpen;
  loadingActiveRef.current = loadingActive;
  cameraModeRef.current = cameraMode;

  // Mirror state machine to document.body.dataset.state
  useEffect(() => {
    const mapped =
      phase === 'crashing' || phase === 'victory_cutscene' ? 'playing' : phase;
    document.body.dataset.state = mapped;
  }, [phase]);

  // Initialize Unity Ads and Billing SDKs once on startup (safe no-ops on web)
  useEffect(() => {
    void initializeUnityAds();
    void initializeBilling();
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Tick optional Free Gem rewarded ad cooldown smoothly once per second while active
  useEffect(() => {
    const remaining = getFreeGemCooldownRemainingMs(lastFreeGemClaim);
    setFreeGemCooldownMs(remaining);
    if (remaining <= 0) return;

    const interval = window.setInterval(() => {
      const next = getFreeGemCooldownRemainingMs(lastFreeGemClaim);
      setFreeGemCooldownMs(next);
      if (next <= 0) {
        window.clearInterval(interval);
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [lastFreeGemClaim]);

  // Prevent browser context menu, text selection, and drag menus anywhere inside the game
  useEffect(() => {
    const blockEvent = (e: Event) => {
      e.preventDefault();
    };
    window.addEventListener('contextmenu', blockEvent, { capture: true });
    document.addEventListener('contextmenu', blockEvent, { capture: true });
    document.addEventListener('selectstart', blockEvent, { capture: true });
    document.addEventListener('dragstart', blockEvent, { capture: true });
    return () => {
      window.removeEventListener('contextmenu', blockEvent, { capture: true });
      document.removeEventListener('contextmenu', blockEvent, { capture: true });
      document.removeEventListener('selectstart', blockEvent, { capture: true });
      document.removeEventListener('dragstart', blockEvent, { capture: true });
    };
  }, []);

  // Persist save changes to localStorage
  const updateSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      saveRef.current = next;
      persistSaveData(next);
      return next;
    });
  }, []);

  const syncCombinedInput = useCallback(() => {
    const k = keyInputRef.current;
    const t = touchInputRef.current;
    setActiveInput({
      gas: k.gas || t.gas,
      brake: k.brake || t.brake,
      nitro: k.nitro || t.nitro,
    });
  }, []);

  const clearInputs = useCallback(() => {
    keyInputRef.current = { gas: false, brake: false, nitro: false };
    touchInputRef.current = { gas: false, brake: false, nitro: false };
    setActiveInput({ gas: false, brake: false, nitro: false });
  }, []);

  const showShopToast = useCallback((message: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setShopToast({ id: Date.now(), message });
    toastTimerRef.current = window.setTimeout(() => {
      setShopToast(null);
      toastTimerRef.current = null;
    }, 3400);
  }, []);

  const buildSimulation = useCallback((currentSave: SaveData) => {
    const prevBestMeters = getBestMetersForMode(currentSave);
    const sim = new GameSimulation(
      currentSave.selectedBiome,
      currentSave.selectedVehicle,
      currentSave.upgrades[currentSave.selectedVehicle],
      currentSave.equippedGadget,
      currentSave.gadgetLevels,
      undefined,
      prevBestMeters,
      currentSave.selectedMode
    );
    simRef.current = sim;
    bankedRunCoinsRef.current = 0;
    bankedRunGemsRef.current = 0;
    victoryCutsceneTimerRef.current = 0;
    victoryFireworkBeatRef.current = 0;
    stuntBannerRef.current = null;
    setHud(createInitialHud(currentSave));
  }, []);

  const finalizeGameOver = useCallback(
    (reason: GameOverReason) => {
      const sim = simRef.current;
      const curSave = saveRef.current;
      if (!sim) return;

      soundRef.current?.silenceLoops();
      clearInputs();

      const mode = sim.gameMode;
      const stageLength = BIOMES[curSave.selectedBiome].stageLengthMeters;
      const dist =
        reason === 'victory' && mode === 'stages'
          ? Math.max(sim.distanceMeters, stageLength)
          : sim.distanceMeters;

      const prevModeBest = getBestMetersForMode(curSave);
      const isNewBest = dist > prevModeBest;
      const newModeBest = Math.max(prevModeBest, dist);
      const prevBiomeBest = curSave.bestByBiome[curSave.selectedBiome] ?? 0;
      const newBiomeBest = Math.max(prevBiomeBest, dist);
      const newAllBest = Math.max(curSave.bestDistance, dist);

      // Bank only unbanked run delta (prevents double-counting after Mid-Stage Revive)
      const deltaCoins = Math.max(0, sim.runCoins - bankedRunCoinsRef.current);
      const deltaGems = Math.max(0, sim.runGems - bankedRunGemsRef.current);
      bankedRunCoinsRef.current = sim.runCoins;
      bankedRunGemsRef.current = sim.runGems;

      let updatedSave: SaveData = {
        ...curSave,
        coins: curSave.coins + deltaCoins,
        gems: curSave.gems + deltaGems,
        bestDistance: newAllBest,
        bestEndlessDistance:
          mode === 'endless' ? Math.max(curSave.bestEndlessDistance, dist) : curSave.bestEndlessDistance,
        bestTimeAttackDistance:
          mode === 'time_attack'
            ? Math.max(curSave.bestTimeAttackDistance, dist)
            : curSave.bestTimeAttackDistance,
        bestByBiome: {
          ...curSave.bestByBiome,
          [curSave.selectedBiome]: newBiomeBest,
        },
      };

      let unlockedNextBiome: BiomeId | null = null;
      let completionBonus = 0;
      let completionGems = 0;

      if (reason === 'victory' && mode === 'stages') {
        const stageRes = completeStageAndUnlockNext(updatedSave, curSave.selectedBiome);
        updatedSave = stageRes.save;
        unlockedNextBiome = stageRes.unlockedNextBiome;
        completionBonus = stageRes.completionBonus;
        completionGems = stageRes.completionGems;
      }

      saveRef.current = updatedSave;
      persistSaveData(updatedSave);
      setSave(updatedSave);

      setRunSummary({
        reason,
        gameMode: mode,
        distance: dist,
        isNewBest,
        bestDistance: newModeBest,
        coinsEarned: sim.runCoins,
        gemsEarned: sim.runGems,
        stuntBonusCoins: sim.stunts.totalStuntBonus,
        flipsCount: sim.stunts.totalFlips,
        bigAirCount: sim.stunts.totalBigAirs,
        fuelCansCollected: sim.fuelCansCollected,
        checkpointsPassed: sim.checkpointsPassed,
        vehicleId: curSave.selectedVehicle,
        biomeId: curSave.selectedBiome,
        stageCleared: reason === 'victory' && mode === 'stages',
        completionBonus,
        completionGems,
        unlockedNextBiome,
        revivesUsed: sim.revivesUsed,
        reviveGemCost: getReviveGemCost(sim.revivesUsed),
      });

      setVictoryCoinsDoubled(false);
      phaseRef.current = 'gameover';
      setPhase('gameover');

      // Trigger interstitial ad cleanly after every 3rd finished run or crash (never mid-race)
      void recordRunEndAndMaybeShowInterstitial();
    },
    [clearInputs]
  );

  const handleSkipVictoryCutscene = useCallback(() => {
    if (phaseRef.current !== 'victory_cutscene') return;
    soundRef.current?.playUiClick();
    finalizeGameOver('victory');
  }, [finalizeGameOver]);

  const startRun = useCallback(
    (overrideSave?: SaveData, playLaunchFanfare = false) => {
      soundRef.current?.unlock();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      clearInputs();
      victoryCutsceneTimerRef.current = 0;
      victoryFireworkBeatRef.current = 0;
      setGarageOpen(false);
      setShopOpen(false);
      setStagesOpen(false);
      setRewardsOpen(false);
      setSettingsOpen(false);
      setRunSummary(null);
      setVictoryCoinsDoubled(false);
      const activeSave = overrideSave ?? saveRef.current;
      cameraModeRef.current = activeSave.settings.defaultCamera;
      setCameraMode(activeSave.settings.defaultCamera);
      buildSimulation(activeSave);
      phaseRef.current = 'playing';
      document.body.dataset.state = 'playing';
      setPhase('playing');
      if (playLaunchFanfare) {
        soundRef.current?.playRaceStart();
      }
    },
    [buildSimulation, clearInputs]
  );

  const enterRaceWithLoading = useCallback(
    (overrideSave?: SaveData) => {
      soundRef.current?.unlock();
      soundRef.current?.playUiConfirm();
      soundRef.current?.silenceLoops();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      clearInputs();
      setGarageOpen(false);
      setShopOpen(false);
      setStagesOpen(false);
      setRewardsOpen(false);
      setSettingsOpen(false);
      setRunSummary(null);
      setVictoryCoinsDoubled(false);
      const activeSave = overrideSave ?? saveRef.current;
      setRaceLoading({ save: activeSave });
    },
    [clearInputs]
  );

  const handleRevive = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    soundRef.current?.unlock();
    const nextSave = spendGemsForRevive(saveRef.current, sim.revivesUsed);
    if (!nextSave) return;

    saveRef.current = nextSave;
    persistSaveData(nextSave);
    setSave(nextSave);

    sim.revive();
    soundRef.current?.playRevive();
    clearInputs();
    setRunSummary(null);

    const fuelRatio = sim.maxFuel > 0 ? sim.fuel / sim.maxFuel : 1;
    const biome = BIOMES[nextSave.selectedBiome];
    setHud((prev) => ({
      ...prev,
      totalCoins: nextSave.coins + Math.max(0, sim.runCoins - bankedRunCoinsRef.current),
      totalGems: nextSave.gems + Math.max(0, sim.runGems - bankedRunGemsRef.current),
      fuelRatio,
      lowFuel: fuelRatio < 0.25,
      outOfFuelCoasting: false,
      timeRemaining: sim.timeRemaining,
      lowTime: sim.gameMode === 'time_attack' && sim.timeRemaining <= 8,
      nextCheckpointMeters: sim.getNextCheckpointMeters(),
      checkpointsPassed: sim.checkpointsPassed,
      shieldActive: sim.shieldTimer > 0,
      stageName: biome.name,
      vehiclePerkCharges: sim.stats.rollcageCharges > 0 ? sim.rollcageChargesRemaining : null,
    }));

    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
  }, [clearInputs]);

  const handleAdRevive = useCallback(async () => {
    const sim = simRef.current;
    if (!sim || adBusy) return;
    soundRef.current?.unlock();
    soundRef.current?.silenceLoops();
    setAdBusy(true);
    try {
      const res = await showRewardedAd('شاهد إعلان للإنعاش (+1 جوهرة / إكمال السباق)');
      if (!res.rewarded || !simRef.current) {
        if (!res.shown && res.error) {
          showShopToast('تعذّر تحميل الإعلان حالياً، تحقق من الاتصال وحاول مجدداً.');
        }
        return;
      }

      // Award +1 Rare Gem and revive back into the race without deducting existing gems
      const curSave = saveRef.current;
      const nextSave: SaveData = {
        ...curSave,
        gems: curSave.gems + 1,
      };
      saveRef.current = nextSave;
      persistSaveData(nextSave);
      setSave(nextSave);

      simRef.current.revive();
      soundRef.current?.playRevive();
      clearInputs();
      setRunSummary(null);

      const activeSim = simRef.current;
      const fuelRatio = activeSim.maxFuel > 0 ? activeSim.fuel / activeSim.maxFuel : 1;
      const biome = BIOMES[nextSave.selectedBiome];
      setHud((prev) => ({
        ...prev,
        totalCoins: nextSave.coins + Math.max(0, activeSim.runCoins - bankedRunCoinsRef.current),
        totalGems: nextSave.gems + Math.max(0, activeSim.runGems - bankedRunGemsRef.current),
        fuelRatio,
        lowFuel: fuelRatio < 0.25,
        outOfFuelCoasting: false,
        timeRemaining: activeSim.timeRemaining,
        lowTime: activeSim.gameMode === 'time_attack' && activeSim.timeRemaining <= 8,
        nextCheckpointMeters: activeSim.getNextCheckpointMeters(),
        checkpointsPassed: activeSim.checkpointsPassed,
        shieldActive: activeSim.shieldTimer > 0,
        stageName: biome.name,
        vehiclePerkCharges:
          activeSim.stats.rollcageCharges > 0 ? activeSim.rollcageChargesRemaining : null,
      }));

      phaseRef.current = 'playing';
      document.body.dataset.state = 'playing';
      setPhase('playing');
    } finally {
      setAdBusy(false);
    }
  }, [adBusy, clearInputs, showShopToast]);

  const handleAdDoubleCoins = useCallback(async () => {
    if (adBusy || victoryCoinsDoubled || !runSummary || runSummary.reason !== 'victory') return;
    const bonus = runSummary.coinsEarned + runSummary.completionBonus;
    if (bonus <= 0) return;

    soundRef.current?.unlock();
    setAdBusy(true);
    try {
      const res = await showRewardedAd('مضاعفة العملات ×2');
      if (!res.rewarded) {
        if (!res.shown && res.error) {
          showShopToast('تعذّر تحميل الإعلان حالياً، حاول بعد قليل.');
        }
        return;
      }
      updateSave((prev) => ({
        ...prev,
        coins: prev.coins + bonus,
      }));
      setVictoryCoinsDoubled(true);
      soundRef.current?.playStageVictory();
    } finally {
      setAdBusy(false);
    }
  }, [adBusy, runSummary, showShopToast, updateSave, victoryCoinsDoubled]);

  const handleWatchFreeGemAd = useCallback(async () => {
    if (adBusy) return;
    if (getFreeGemCooldownRemainingMs(lastFreeGemClaim) > 0) return;

    soundRef.current?.unlock();
    setAdBusy(true);
    try {
      const res = await showRewardedAd('جوهرة مجانية (+1 جوهرة)');
      if (!res.rewarded) {
        if (!res.shown && res.error) {
          showShopToast('تعذّر تحميل الإعلان حالياً، تحقق من الإنترنت وحاول مجدداً.');
        }
        return;
      }
      const now = Date.now();
      markFreeGemAdClaimed(now);
      setLastFreeGemClaim(now);
      setFreeGemCooldownMs(getFreeGemCooldownRemainingMs(now, now));
      updateSave((prev) => ({
        ...prev,
        gems: prev.gems + 1,
      }));
      soundRef.current?.playGem();
    } finally {
      setAdBusy(false);
    }
  }, [adBusy, lastFreeGemClaim, showShopToast, updateSave]);

  const handleToggleMute = useCallback(() => {
    soundRef.current?.unlock();
    updateSave((prev) => {
      const muted = !prev.muted;
      soundRef.current?.setMuted(muted);
      return { ...prev, muted };
    });
  }, [updateSave]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<GameSettings>) => {
      soundRef.current?.unlock();
      updateSave((prev) => {
        const nextSettings: GameSettings = { ...prev.settings, ...patch };
        if (patch.sfxVolume !== undefined) {
          soundRef.current?.setVolume(nextSettings.sfxVolume);
        }
        if (patch.defaultCamera !== undefined) {
          cameraModeRef.current = nextSettings.defaultCamera;
          setCameraMode(nextSettings.defaultCamera);
        }
        return { ...prev, settings: nextSettings };
      });
      if (patch.graphicsQuality !== undefined) {
        window.requestAnimationFrame(() => resizeCanvasRef.current?.());
      }
    },
    [updateSave]
  );

  const handleResetProgress = useCallback(() => {
    soundRef.current?.silenceLoops();
    clearInputs();
    const fresh = resetSaveData();
    saveRef.current = fresh;
    setSave(fresh);
    soundRef.current?.setMuted(fresh.muted);
    soundRef.current?.setVolume(fresh.settings.sfxVolume);
    cameraModeRef.current = fresh.settings.defaultCamera;
    setCameraMode(fresh.settings.defaultCamera);
    setGarageOpen(false);
    setShopOpen(false);
    setStagesOpen(false);
    setRewardsOpen(false);
    setSettingsOpen(false);
    setRaceLoading(null);
    setRunSummary(null);
    buildSimulation(fresh);
    phaseRef.current = 'title';
    setPhase('title');
    window.requestAnimationFrame(() => resizeCanvasRef.current?.());
  }, [buildSimulation, clearInputs]);

  const handleToggleCameraMode = useCallback(() => {
    soundRef.current?.unlock();
    soundRef.current?.playUiClick();
    setCameraMode((prev) => {
      const next: CameraViewMode = prev === 'side' ? 'cockpit' : 'side';
      cameraModeRef.current = next;
      return next;
    });
  }, []);

  const handleSelectMode = useCallback(
    (mode: GameMode) => {
      soundRef.current?.unlock();
      soundRef.current?.playUiClick();
      updateSave((prev) => {
        const next = { ...prev, selectedMode: mode };
        buildSimulation(next);
        return next;
      });
    },
    [buildSimulation, updateSave]
  );

  const handleSelectBiome = useCallback(
    (biomeId: BiomeId) => {
      soundRef.current?.unlock();
      soundRef.current?.playUiClick();
      if (!saveRef.current.unlockedBiomes.includes(biomeId)) return;
      updateSave((prev) => {
        const next = { ...prev, selectedBiome: biomeId };
        buildSimulation(next);
        return next;
      });
    },
    [buildSimulation, updateSave]
  );

  const handleNextStage = useCallback(
    (nextBiomeId: BiomeId) => {
      soundRef.current?.unlock();
      if (!saveRef.current.unlockedBiomes.includes(nextBiomeId)) return;
      const nextSave: SaveData = { ...saveRef.current, selectedBiome: nextBiomeId };
      saveRef.current = nextSave;
      persistSaveData(nextSave);
      setSave(nextSave);
      enterRaceWithLoading(nextSave);
    },
    [enterRaceWithLoading]
  );

  const handleClaimDaily = useCallback(() => {
    soundRef.current?.unlock();
    const res = claimDailyReward(saveRef.current);
    if (!res) return;
    soundRef.current?.playStageVictory();
    saveRef.current = res.save;
    persistSaveData(res.save);
    setSave(res.save);
  }, []);

  const handleClaimMilestone = useCallback((milestoneId: string) => {
    soundRef.current?.unlock();
    const res = claimMilestone(saveRef.current, milestoneId);
    if (!res) return;
    soundRef.current?.playUpgrade();
    saveRef.current = res.save;
    persistSaveData(res.save);
    setSave(res.save);
  }, []);

  const handlePause = useCallback(() => {
    if (phaseRef.current === 'playing') {
      soundRef.current?.silenceLoops();
      clearInputs();
      phaseRef.current = 'paused';
      setPhase('paused');
    } else if (phaseRef.current === 'paused') {
      setGarageOpen(false);
      setStagesOpen(false);
      setRewardsOpen(false);
      setSettingsOpen(false);
      phaseRef.current = 'playing';
      setPhase('playing');
    }
  }, [clearInputs]);

  const handleMainMenu = useCallback(() => {
    soundRef.current?.silenceLoops();
    clearInputs();
    setGarageOpen(false);
    setShopOpen(false);
    setStagesOpen(false);
    setRewardsOpen(false);
    setSettingsOpen(false);
    setRaceLoading(null);
    setRunSummary(null);
    buildSimulation(saveRef.current);
    phaseRef.current = 'title';
    setPhase('title');
  }, [buildSimulation, clearInputs]);

  // Garage handlers (Coins & Rare Gems)
  const handlePurchaseUpgrade = useCallback(
    (vehicleId: VehicleId, key: UpgradeKey) => {
      soundRef.current?.unlock();
      const next = purchaseUpgrade(saveRef.current, vehicleId, key);
      if (!next) return;
      soundRef.current?.playUpgrade();
      saveRef.current = next;
      persistSaveData(next);
      setSave(next);
      if (phaseRef.current === 'title') {
        buildSimulation(next);
      }
    },
    [buildSimulation]
  );

  const handlePurchaseUpgradeWithGems = useCallback(
    (vehicleId: VehicleId, key: UpgradeKey) => {
      soundRef.current?.unlock();
      const next = purchaseUpgradeWithGems(saveRef.current, vehicleId, key);
      if (!next) return;
      soundRef.current?.playGem();
      saveRef.current = next;
      persistSaveData(next);
      setSave(next);
      if (phaseRef.current === 'title') {
        buildSimulation(next);
      }
    },
    [buildSimulation]
  );

  const handleSelectOrUnlockVehicle = useCallback(
    (vehicleId: VehicleId) => {
      soundRef.current?.unlock();
      const next = unlockOrSelectVehicle(saveRef.current, vehicleId);
      if (!next) return;
      soundRef.current?.playUpgrade();
      saveRef.current = next;
      persistSaveData(next);
      setSave(next);
      if (phaseRef.current === 'title') {
        buildSimulation(next);
      }
    },
    [buildSimulation]
  );

  const handleUnlockVehicleWithGems = useCallback(
    (vehicleId: VehicleId) => {
      soundRef.current?.unlock();
      const next = unlockVehicleWithGems(saveRef.current, vehicleId);
      if (!next) return;
      soundRef.current?.playGem();
      saveRef.current = next;
      persistSaveData(next);
      setSave(next);
      if (phaseRef.current === 'title') {
        buildSimulation(next);
      }
    },
    [buildSimulation]
  );

  const handleEquipOrUnlockGadget = useCallback(
    (gadgetId: GadgetId) => {
      soundRef.current?.unlock();
      const next = unlockOrEquipGadget(saveRef.current, gadgetId);
      if (!next) return;
      soundRef.current?.playUpgrade();
      saveRef.current = next;
      persistSaveData(next);
      setSave(next);
      if (phaseRef.current === 'title') {
        buildSimulation(next);
      }
    },
    [buildSimulation]
  );

  const handleUpgradeGadget = useCallback((gadgetId: GadgetId) => {
    soundRef.current?.unlock();
    const next = upgradeGadget(saveRef.current, gadgetId);
    if (!next) return;
    soundRef.current?.playUpgrade();
    saveRef.current = next;
    persistSaveData(next);
    setSave(next);
  }, []);

  const handleOpenShop = useCallback((tab: ShopTab = 'gems') => {
    soundRef.current?.unlock();
    soundRef.current?.playUiClick();
    setGarageOpen(false);
    setStagesOpen(false);
    setRewardsOpen(false);
    setSettingsOpen(false);
    setShopTab(tab);
    setShopOpen(true);
  }, []);

  const handlePurchaseProduct = useCallback(
    async (productId: PurchaseProductId) => {
      if (purchasingProductId || restoringPurchases) return;
      soundRef.current?.unlock();
      setPurchasingProductId(productId);
      try {
        const res = await purchaseProduct(productId);
        if (!res.success) {
          showShopToast(res.message);
          return;
        }
        if (res.mode === 'already_owned') {
          showShopToast(res.message);
          return;
        }

        const { save: rewardedSave, confirmationMessage } = applyPurchaseRewardToSave(
          saveRef.current,
          productId
        );
        saveRef.current = rewardedSave;
        persistSaveData(rewardedSave);
        setSave(rewardedSave);
        if (phaseRef.current === 'title') {
          buildSimulation(rewardedSave);
        }
        soundRef.current?.playStageVictory();
        showShopToast(confirmationMessage);
      } finally {
        setPurchasingProductId(null);
      }
    },
    [buildSimulation, purchasingProductId, restoringPurchases, showShopToast]
  );

  const handleRestorePurchases = useCallback(async () => {
    if (purchasingProductId || restoringPurchases) return;
    soundRef.current?.unlock();
    setRestoringPurchases(true);
    try {
      const res = await restorePurchases();
      if (!res.success || res.restoredProducts.length === 0) {
        showShopToast('لم يتم العثور على مشتريات سابقة للاستعادة.');
        return;
      }

      let nextSave = saveRef.current;
      let restoredAny = false;
      for (const pid of res.restoredProducts) {
        if (pid === 'remove_ads' && !nextSave.removeAdsOwned) {
          nextSave = applyPurchaseRewardToSave(nextSave, pid).save;
          restoredAny = true;
        } else if (pid === 'pro_bundle_car' && !nextSave.unlockedVehicles.includes('desert_beast')) {
          nextSave = applyPurchaseRewardToSave(nextSave, pid).save;
          restoredAny = true;
        }
      }

      if (restoredAny) {
        saveRef.current = nextSave;
        persistSaveData(nextSave);
        setSave(nextSave);
        if (phaseRef.current === 'title') {
          buildSimulation(nextSave);
        }
        soundRef.current?.playStageVictory();
        showShopToast('تمت استعادة مشترياتك بنجاح!');
      } else {
        showShopToast('جميع مشترياتك مفعّلة بالفعل على هذا الجهاز.');
      }
    } finally {
      setRestoringPurchases(false);
    }
  }, [buildSimulation, purchasingProductId, restoringPurchases, showShopToast]);

  const handleUnlockGemVehicleFromShop = useCallback(
    (vehicleId: VehicleId) => {
      soundRef.current?.unlock();
      const next = unlockVehicleWithGems(saveRef.current, vehicleId);
      if (!next) return;
      saveRef.current = next;
      persistSaveData(next);
      setSave(next);
      if (phaseRef.current === 'title') {
        buildSimulation(next);
      }
      soundRef.current?.playStageVictory();
      showShopToast('تم فتح صاروخ القمم وتجهيزه للانطلاق!');
    },
    [buildSimulation, showShopToast]
  );

  const handlePedalChange = useCallback(
    (key: keyof InputState, pressed: boolean) => {
      if (pressed) soundRef.current?.unlock();
      touchInputRef.current[key] = pressed;
      syncCombinedInput();
    },
    [syncCombinedInput]
  );

  // Unified Keyboard Input & Focus-Loss Hygiene
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isAdOverlayActive() || loadingActiveRef.current) return;

      if (e.code === 'ArrowRight' || e.code === 'ArrowLeft' || e.code === 'Space') {
        e.preventDefault();
      }

      if (e.repeat) return;

      if (e.code === 'KeyM') {
        handleToggleMute();
        return;
      }

      if (e.code === 'Escape' && anyModalOpenRef.current) {
        setGarageOpen(false);
        setShopOpen(false);
        setStagesOpen(false);
        setRewardsOpen(false);
        setSettingsOpen(false);
        return;
      }

      if (phaseRef.current === 'title' && !anyModalOpenRef.current) {
        if (e.code === 'Enter' || e.code === 'Space') {
          enterRaceWithLoading();
        }
        return;
      }

      if (phaseRef.current === 'victory_cutscene' && !anyModalOpenRef.current) {
        if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space') {
          handleSkipVictoryCutscene();
        }
        return;
      }

      if (phaseRef.current === 'gameover' && !anyModalOpenRef.current) {
        if (e.code === 'Enter' || e.code === 'Space') {
          startRun();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (phaseRef.current === 'playing' || phaseRef.current === 'paused') {
          handlePause();
        }
        return;
      }

      if (
        e.code === 'KeyR' &&
        (phaseRef.current === 'playing' || phaseRef.current === 'paused') &&
        !anyModalOpenRef.current
      ) {
        startRun();
        return;
      }

      if (
        (e.code === 'KeyC' || e.code === 'KeyV') &&
        (phaseRef.current === 'playing' || phaseRef.current === 'paused') &&
        !anyModalOpenRef.current
      ) {
        handleToggleCameraMode();
        return;
      }

      if (phaseRef.current !== 'playing') return;

      soundRef.current?.unlock();
      let changed = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        keyInputRef.current.gas = true;
        changed = true;
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        keyInputRef.current.brake = true;
        changed = true;
      } else if (e.code === 'Space') {
        keyInputRef.current.nitro = true;
        changed = true;
      }
      if (changed) syncCombinedInput();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      let changed = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        keyInputRef.current.gas = false;
        changed = true;
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        keyInputRef.current.brake = false;
        changed = true;
      } else if (e.code === 'Space') {
        keyInputRef.current.nitro = false;
        changed = true;
      }
      if (changed) syncCombinedInput();
    };

    const onBlurOrHide = () => {
      clearInputs();
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlurOrHide);
    document.addEventListener('visibilitychange', onBlurOrHide);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlurOrHide);
      document.removeEventListener('visibilitychange', onBlurOrHide);
    };
  }, [
    clearInputs,
    enterRaceWithLoading,
    handlePause,
    handleSkipVictoryCutscene,
    handleToggleCameraMode,
    handleToggleMute,
    startRun,
    syncCombinedInput,
  ]);

  // Mount Canvas, Renderer, SoundEngine, and single 60 FPS requestAnimationFrame loop ONCE
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx =
      canvas.getContext('2d', { alpha: false, desynchronized: true }) ?? canvas.getContext('2d');
    if (!ctx) return;

    rendererRef.current = new GameRenderer();
    soundRef.current = new SoundEngine(
      saveRef.current.muted,
      saveRef.current.settings.sfxVolume
    );
    buildSimulation(saveRef.current);

    let viewW = window.innerWidth;
    let viewH = window.innerHeight;

    const resizeCanvas = () => {
      const q = saveRef.current.settings.graphicsQuality;
      const isCompactMobile = window.innerHeight <= 540 || navigator.maxTouchPoints > 0;
      const dprCap =
        q === 'low'
          ? 1
          : q === 'medium'
            ? isCompactMobile
              ? 1.2
              : 1.35
            : isCompactMobile
              ? 1.5
              : 2;
      const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
      viewW = window.innerWidth;
      viewH = window.innerHeight;
      canvas.width = Math.max(1, Math.round(viewW * dpr));
      canvas.height = Math.max(1, Math.round(viewH * dpr));
      canvas.style.width = `${viewW}px`;
      canvas.style.height = `${viewH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      needsStaticRender = true;
    };

    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let hudSyncAccum = 0;
    let needsStaticRender = true;

    resizeCanvasRef.current = resizeCanvas;
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('orientationchange', resizeCanvas);
    window.visualViewport?.addEventListener('resize', resizeCanvas);

    // Auto-pause & silence engine loops when app moves to background (Android / mobile Web)
    const handleVisibilityChange = () => {
      if (document.hidden) {
        soundRef.current?.silenceLoops();
        keyInputRef.current = { gas: false, brake: false, nitro: false };
        touchInputRef.current = { gas: false, brake: false, nitro: false };
        setActiveInput({ gas: false, brake: false, nitro: false });
        if (phaseRef.current === 'playing' && !anyModalOpenRef.current && !loadingActiveRef.current) {
          phaseRef.current = 'paused';
          setPhase('paused');
        }
      } else {
        lastTime = performance.now();
        needsStaticRender = true;
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Hoisted reusable input & physics callbacks (zero per-frame closure allocations)
    const combinedInput: InputState = { gas: false, brake: false, nitro: false };
    const physicsCallbacks = {
      onCoinPickup: (_val: number, _x: number, _y: number, streak: number) => {
        soundRef.current?.playCoin(streak);
      },
      onGemPickup: () => {
        soundRef.current?.playGem();
        stuntBannerRef.current = {
          label: 'جوهرة نادرة!',
          bonus: '+1 جوهرة',
          id: stuntIdRef.current++,
          timer: 1.4,
        };
      },
      onFuelPickup: () => {
        soundRef.current?.playFuel();
      },
      onCheckpointPassed: (bonusSeconds: number, index: number) => {
        soundRef.current?.playCheckpoint();
        stuntBannerRef.current = {
          label: `بوابة التوقيت ${index}`,
          bonus: `+${bonusSeconds} ثوانٍ!`,
          id: stuntIdRef.current++,
          timer: 1.5,
        };
      },
      onHardLanding: (intensity: number) => {
        soundRef.current?.playThud(intensity);
      },
      onStuntLanded: (events: { label: string; bonusCoins: number }[]) => {
        soundRef.current?.playCelebration();
        const combinedLabel = events.map((e) => e.label).join(' + ');
        const bonusTotal = events.reduce((acc, e) => acc + e.bonusCoins, 0);
        stuntBannerRef.current = {
          label: combinedLabel,
          bonus: `+${bonusTotal} عملة`,
          id: stuntIdRef.current++,
          timer: 1.55,
        };
      },
      onNewBestPassed: () => {
        soundRef.current?.playCelebration();
        stuntBannerRef.current = {
          label: 'رقم قياسي جديد!',
          bonus: 'تجاوزت أفضل مسافة',
          id: stuntIdRef.current++,
          timer: 1.65,
        };
      },
      onStageVictory: () => {
        soundRef.current?.playStageVictory();
        stuntBannerRef.current = {
          label: 'اكتملت المرحلة!',
          bonus: 'عبور خط النهاية',
          id: stuntIdRef.current++,
          timer: 2.0,
        };
      },
      onPerkTriggered: (perkId: string, label: string, sublabel: string) => {
        if (perkId === 'gold_rollcage') {
          soundRef.current?.playRevive();
        } else {
          soundRef.current?.playCheckpoint();
        }
        stuntBannerRef.current = {
          label,
          bonus: sublabel,
          id: stuntIdRef.current++,
          timer: 1.5,
        };
      },
      onSlowMoStart: () => {
        soundRef.current?.playSlowMoEnter();
      },
      onSlowMoEnd: () => {
        soundRef.current?.playSlowMoSnap();
      },
      onCrash: () => {
        soundRef.current?.playCrash();
        phaseRef.current = 'crashing';
        setPhase('crashing');
      },
      onOutOfFuel: () => {
        soundRef.current?.silenceLoops();
      },
      onTimeExpired: () => {
        soundRef.current?.silenceLoops();
      },
    };

    const scheduleNext = (staticIdle: boolean, frameWorkMs = 0) => {
      if (disposed) return;
      if (staticIdle) {
        timerId = window.setTimeout(() => {
          rafId = window.requestAnimationFrame(tick);
        }, 140);
      } else if (frameWorkMs > 16) {
        // Yield briefly on slow software-rendered frames so input & UI stay responsive
        timerId = window.setTimeout(() => {
          rafId = window.requestAnimationFrame(tick);
        }, 12);
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const previewParams =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const isVictoryPreview = previewParams?.get('preview') === 'victory';
    const previewFrozen = isVictoryPreview && previewParams?.get('freeze') === '1';
    const previewProgressRaw = previewParams?.get('p');
    const previewFixedProgress =
      previewProgressRaw !== null && !Number.isNaN(Number(previewProgressRaw))
        ? Math.max(0, Math.min(1, Number(previewProgressRaw)))
        : null;
    if (isVictoryPreview && previewFixedProgress !== null) {
      victoryCutsceneTimerRef.current = previewFixedProgress * VICTORY_CUTSCENE_DURATION;
    }

    const tick = (now: number) => {
      if (document.hidden) {
        scheduleNext(true);
        return;
      }

      const frameStart = performance.now();
      const rawDt = Math.max(0.001, (now - lastTime) / 1000);
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      const sim = simRef.current;
      const renderer = rendererRef.current;
      const sound = soundRef.current;
      const currentPhase = phaseRef.current;
      const isStaticModal =
        loadingActiveRef.current ||
        anyModalOpenRef.current ||
        currentPhase === 'paused' ||
        currentPhase === 'gameover' ||
        (currentPhase === 'victory_cutscene' && previewFrozen);

      if (sim && renderer) {
        let renderedCutsceneFrame = false;

        if (currentPhase === 'title' && !anyModalOpenRef.current && !loadingActiveRef.current) {
          needsStaticRender = true;
          sim.stepIdle(dt);
          sound?.updateEngine(0.14, 0, false, false, sim.vehicleId, 0, false, 0);
        } else if (
          currentPhase === 'victory_cutscene' &&
          !anyModalOpenRef.current &&
          !loadingActiveRef.current
        ) {
          sound?.silenceLoops();
          if (!previewFrozen) {
            victoryCutsceneTimerRef.current += dt;
            needsStaticRender = true;
          }
          const progress =
            previewFrozen && previewFixedProgress !== null
              ? previewFixedProgress
              : Math.min(1, victoryCutsceneTimerRef.current / VICTORY_CUTSCENE_DURATION);
          const activeSettings = saveRef.current.settings;

          // Subtle celebratory firework audio pops synced to visual bursts
          if (!previewFrozen) {
            const fireworkBeats = [0.16, 0.44, 0.72];
            const nextBeat = victoryFireworkBeatRef.current;
            if (nextBeat < fireworkBeats.length && progress >= fireworkBeats[nextBeat]) {
              victoryFireworkBeatRef.current = nextBeat + 1;
              sound?.playFireworkBurst();
            }
          }

          if (!previewFrozen || needsStaticRender) {
            renderVictoryCutscene(
              ctx,
              sim,
              viewW,
              viewH,
              progress,
              sim.elapsedTime + progress * VICTORY_CUTSCENE_DURATION,
              activeSettings.graphicsQuality
            );
            if (previewFrozen) needsStaticRender = false;
          }
          renderedCutsceneFrame = true;

          if (!previewFrozen && victoryCutsceneTimerRef.current >= VICTORY_CUTSCENE_DURATION) {
            victoryFireworkBeatRef.current = 0;
            finalizeGameOver('victory');
          }
        } else if (
          (currentPhase === 'playing' || currentPhase === 'crashing') &&
          !anyModalOpenRef.current &&
          !loadingActiveRef.current
        ) {
          needsStaticRender = true;
          combinedInput.gas = keyInputRef.current.gas || touchInputRef.current.gas;
          combinedInput.brake = keyInputRef.current.brake || touchInputRef.current.brake;
          combinedInput.nitro = keyInputRef.current.nitro || touchInputRef.current.nitro;

          const result = sim.step(dt, combinedInput, physicsCallbacks);

          sound?.updateEngine(
            sim.body.rpm,
            sim.body.throttleSmooth,
            sim.body.nitroActive,
            !sim.body.crashed && !sim.victoryReached && sim.fuel > 0 && !sim.timeExpiredTriggered,
            sim.vehicleId,
            sim.body.speedKmh,
            sim.stunts.airTime > 0.15,
            sim.flipSlowMoIntensity
          );

          if (stuntBannerRef.current) {
            stuntBannerRef.current.timer -= dt;
            if (stuntBannerRef.current.timer <= 0) {
              stuntBannerRef.current = null;
            }
          }

          // Throttled HUD state sync (~13 Hz so React stays completely off the 60 FPS critical path)
          hudSyncAccum += dt;
          if (hudSyncAccum >= 0.075) {
            hudSyncAccum = 0;
            const fuelRatio = sim.maxFuel > 0 ? sim.fuel / sim.maxFuel : 0;
            const curSave = saveRef.current;
            const biome = BIOMES[curSave.selectedBiome];
            const prevBest = sim.previousBestMeters;
            const unbankedCoins = Math.max(0, sim.runCoins - bankedRunCoinsRef.current);
            const unbankedGems = Math.max(0, sim.runGems - bankedRunGemsRef.current);
            setHud({
              gameMode: sim.gameMode,
              distance: sim.distanceMeters,
              bestDistance: Math.max(prevBest, sim.distanceMeters),
              previousBest: prevBest,
              stageLength: biome.stageLengthMeters,
              stageName: biome.name,
              runCoins: sim.runCoins,
              totalCoins: curSave.coins + unbankedCoins,
              runGems: sim.runGems,
              totalGems: curSave.gems + unbankedGems,
              fuelRatio,
              lowFuel: fuelRatio < 0.25,
              outOfFuelCoasting: fuelRatio <= 0,
              timeRemaining: sim.timeRemaining,
              lowTime: sim.gameMode === 'time_attack' && sim.timeRemaining <= 8,
              nextCheckpointMeters: sim.getNextCheckpointMeters(),
              checkpointsPassed: sim.checkpointsPassed,
              shieldActive: sim.shieldTimer > 0,
              activeWeather: sim.activeWeather,
              speedKmh: sim.body.speedKmh,
              rpm: sim.body.rpm,
              nitroCharge: sim.body.nitroCharge,
              nitroActive: sim.body.nitroActive,
              airTime: sim.stunts.airTime,
              vehiclePerkName: sim.vehicleConfig.perk.name,
              vehiclePerkAccent: sim.vehicleConfig.perk.accentColor,
              vehiclePerkFlashing: sim.perkFlashTimer > 0,
              vehiclePerkCharges:
                sim.stats.rollcageCharges > 0 ? sim.rollcageChargesRemaining : null,
              stuntBanner: stuntBannerRef.current
                ? {
                    label: stuntBannerRef.current.label,
                    bonus: stuntBannerRef.current.bonus,
                    id: stuntBannerRef.current.id,
                  }
                : null,
            });
          }

          if (result.finishedVictory) {
            victoryCutsceneTimerRef.current = 0;
            victoryFireworkBeatRef.current = 0;
            clearInputs();
            sound?.silenceLoops();
            phaseRef.current = 'victory_cutscene';
            setPhase('victory_cutscene');
          } else if (result.finishedCrashSlowMo) {
            finalizeGameOver('flipped');
          } else if (result.timeExpiredEnded) {
            finalizeGameOver('time');
          } else if (result.outOfFuelEnded) {
            finalizeGameOver('fuel');
          }
        } else {
          sound?.silenceLoops();
        }

        if (!renderedCutsceneFrame && (!isStaticModal || needsStaticRender)) {
          const effectiveCam: CameraViewMode =
            currentPhase === 'title' ? 'side' : cameraModeRef.current;
          const activeSettings = saveRef.current.settings;
          renderer.render(ctx, sim, viewW, viewH, isStaticModal ? 0 : dt, effectiveCam, {
            graphicsQuality: activeSettings.graphicsQuality,
            screenShake: activeSettings.screenShake,
          });
          if (isStaticModal) needsStaticRender = false;
        }
      }

      scheduleNext(isStaticModal, performance.now() - frameStart);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('orientationchange', resizeCanvas);
      window.visualViewport?.removeEventListener('resize', resizeCanvas);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      soundRef.current?.dispose();
    };
  }, [buildSimulation, clearInputs, finalizeGameOver]);

  return (
    <main
      onContextMenu={(e) => e.preventDefault()}
      className="relative h-dvh w-screen select-none overflow-hidden bg-[#0b1117] touch-none"
    >
      {/* Isolated Full-Viewport HTML5 Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        onContextMenu={(e) => e.preventDefault()}
        className="block h-full w-full touch-none select-none"
      />

      {/* Title Screen Overlay */}
      {phase === 'title' && !anyModalOpen && !loadingActive && (
        <TitleOverlay
          save={save}
          freeGemCooldownMs={freeGemCooldownMs}
          adBusy={adBusy}
          onWatchFreeGemAd={() => {
            void handleWatchFreeGemAd();
          }}
          onOpenShop={handleOpenShop}
          onPlay={() => enterRaceWithLoading()}
          onSelectMode={handleSelectMode}
          onOpenStages={() => {
            soundRef.current?.unlock();
            soundRef.current?.playUiClick();
            setStagesOpen(true);
          }}
          onOpenGarage={() => {
            soundRef.current?.unlock();
            soundRef.current?.playUiClick();
            setGarageOpen(true);
          }}
          onOpenRewards={(tab) => {
            soundRef.current?.unlock();
            soundRef.current?.playUiClick();
            setRewardsTab(tab);
            setRewardsOpen(true);
          }}
          onOpenSettings={() => {
            soundRef.current?.unlock();
            soundRef.current?.playUiClick();
            setSettingsOpen(true);
          }}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Active Gameplay HUD */}
      {(phase === 'playing' || phase === 'crashing') && !loadingActive && (
        <GameHud
          hud={hud}
          equippedGadget={save.equippedGadget}
          muted={save.muted}
          cameraMode={cameraMode}
          controlSize={save.settings.controlSize}
          activeInput={activeInput}
          onPedalChange={handlePedalChange}
          onToggleCameraMode={handleToggleCameraMode}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
          onRestart={() => startRun()}
        />
      )}

      {/* 3D Finish-Line Victory Cutscene Skip Button */}
      {phase === 'victory_cutscene' && !loadingActive && (
        <div
          dir="rtl"
          className="pointer-events-none fixed inset-0 z-30 flex items-start justify-end p-3 sm:p-4"
        >
          <button
            type="button"
            data-testid="skip-cutscene-btn"
            onClick={handleSkipVictoryCutscene}
            className="anime-skew pointer-events-auto flex items-center gap-1.5 rounded-lg border-2 border-amber-300/80 bg-[#080e1c]/85 px-3.5 py-1.5 text-xs font-black text-amber-200 shadow-[3px_3px_0_rgba(2,6,23,0.92)] backdrop-blur-md transition-transform active:scale-95 hover:bg-amber-400/20"
          >
            <span className="anime-unskew flex items-center gap-1.5">
              <span>تخطي</span>
              <span aria-hidden="true" className="text-[11px]">⏭</span>
            </span>
          </button>
        </div>
      )}

      {/* Pause Modal */}
      {phase === 'paused' && !anyModalOpen && (
        <PauseModal
          onResume={handlePause}
          onRestart={() => startRun()}
          onOpenGarage={() => setGarageOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onMainMenu={handleMainMenu}
        />
      )}

      {/* Game Over / Stage Victory Modal */}
      {phase === 'gameover' && runSummary && !anyModalOpen && (
        <GameOverModal
          summary={runSummary}
          totalCoins={save.coins}
          totalGems={save.gems}
          unlockedBiomes={save.unlockedBiomes}
          coinsDoubled={victoryCoinsDoubled}
          adBusy={adBusy}
          onRevive={handleRevive}
          onAdRevive={() => {
            void handleAdRevive();
          }}
          onAdDoubleCoins={() => {
            void handleAdDoubleCoins();
          }}
          onTryAgain={() => startRun()}
          onNextStage={handleNextStage}
          onOpenGarage={() => setGarageOpen(true)}
          onMainMenu={handleMainMenu}
        />
      )}

      {/* Stage Select Modal */}
      {stagesOpen && (
        <StageSelectModal
          save={save}
          onSelectBiome={handleSelectBiome}
          onStartSelected={() => enterRaceWithLoading()}
          onClose={() => setStagesOpen(false)}
        />
      )}

      {/* Daily Rewards & Profile/Achievements Modal */}
      {rewardsOpen && (
        <DailyRewardModal
          save={save}
          initialTab={rewardsTab}
          onClaimDaily={handleClaimDaily}
          onClaimMilestone={handleClaimMilestone}
          onClose={() => setRewardsOpen(false)}
        />
      )}

      {/* Garage & Upgrades Modal */}
      {garageOpen && (
        <GarageModal
          save={save}
          freeGemCooldownMs={freeGemCooldownMs}
          adBusy={adBusy}
          onWatchFreeGemAd={() => {
            void handleWatchFreeGemAd();
          }}
          onOpenShop={handleOpenShop}
          onClose={() => setGarageOpen(false)}
          onDriveNow={() => enterRaceWithLoading()}
          onPurchaseUpgrade={handlePurchaseUpgrade}
          onPurchaseUpgradeWithGems={handlePurchaseUpgradeWithGems}
          onSelectOrUnlockVehicle={handleSelectOrUnlockVehicle}
          onUnlockVehicleWithGems={handleUnlockVehicleWithGems}
          onEquipOrUnlockGadget={handleEquipOrUnlockGadget}
          onUpgradeGadget={handleUpgradeGadget}
        />
      )}

      {/* In-App Store / Shop Modal */}
      {shopOpen && (
        <ShopModal
          save={save}
          initialTab={shopTab}
          purchasingId={purchasingProductId}
          restoring={restoringPurchases}
          onPurchaseProduct={(pid) => {
            void handlePurchaseProduct(pid);
          }}
          onUnlockGemVehicle={handleUnlockGemVehicleFromShop}
          onSelectVehicle={handleSelectOrUnlockVehicle}
          onRestorePurchases={() => {
            void handleRestorePurchases();
          }}
          onDriveNow={() => enterRaceWithLoading()}
          onClose={() => setShopOpen(false)}
        />
      )}

      {/* Settings Modal */}
      {settingsOpen && (
        <SettingsModal
          settings={save.settings}
          muted={save.muted}
          onUpdateSettings={handleUpdateSettings}
          onToggleMute={handleToggleMute}
          onResetProgress={handleResetProgress}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* Purchase Confirmation Toast */}
      {shopToast && (
        <div
          key={shopToast.id}
          dir="rtl"
          role="status"
          aria-live="polite"
          data-testid="shop-toast"
          className="racing-modal-enter pointer-events-none fixed left-1/2 top-5 z-50 flex -translate-x-1/2 items-center gap-2.5 rounded-2xl border border-emerald-400/65 bg-[#09121B]/95 px-5 py-3 text-sm font-black text-emerald-200 shadow-[0_12px_36px_rgba(16,185,129,0.35)] backdrop-blur-md"
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-400 text-xs font-black text-slate-950">
            ✓
          </span>
          <span className="whitespace-nowrap">{shopToast.message}</span>
        </div>
      )}

      {/* App Boot Loading Screen (Custom Artwork + Progress Bar) */}
      {bootLoading && (
        <LoadingScreen
          mode="boot"
          biomeId={save.selectedBiome}
          vehicleId={save.selectedVehicle}
          gameMode={save.selectedMode}
          onComplete={() => setBootLoading(false)}
        />
      )}

      {/* Stage / Race Entry Loading Screen (Biome-Matched Artwork + Tips) */}
      {raceLoading && (
        <LoadingScreen
          mode="race"
          biomeId={raceLoading.save.selectedBiome}
          vehicleId={raceLoading.save.selectedVehicle}
          gameMode={raceLoading.save.selectedMode}
          onComplete={() => {
            const pendingSave = raceLoading.save;
            setRaceLoading(null);
            startRun(pendingSave, true);
          }}
        />
      )}

      {/* Web Preview Mock Unity Ads Overlay (Test Mode) */}
      <MockAdOverlay />
    </main>
  );
}
