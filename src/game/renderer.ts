import { CockpitRenderer } from './cockpitRenderer';
import { applyVehicleSkin, BIOMES, VEHICLE_SKINS, VEHICLES } from './progression';
import { GameSimulation } from './physics';
import { PIXELS_PER_METER } from './terrain';
import type {
  BiomeConfig,
  BiomeId,
  BridgeSpan,
  CameraViewMode,
  RenderOptions,
  VehicleBody,
  VehicleConfig,
  VehicleId,
  VehicleSkinId,
  WheelState,
} from './types';

interface WeatherParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  kind: 'mote' | 'leaf' | 'streak';
}

interface CloudPuff {
  ox: number;
  oy: number;
  rx: number;
  ry: number;
}

interface CloudCluster {
  x: number;
  y: number;
  scale: number;
  speed: number;
  alpha: number;
  puffs: CloudPuff[];
}

interface ScarfNode {
  x: number;
  y: number;
}

interface BiomePatterns {
  soil: CanvasPattern | null;
  subsoil: CanvasPattern | null;
  grass: CanvasPattern | null;
}

function mixHex(hexA: string, hexB: string, t: number): string {
  const clampT = Math.max(0, Math.min(1, t));
  const parse = (h: string) => {
    const clean = h.replace('#', '');
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  };
  const [r1, g1, b1] = parse(hexA);
  const [r2, g2, b2] = parse(hexB);
  const r = Math.round(r1 + (r2 - r1) * clampT);
  const g = Math.round(g1 + (g2 - g1) * clampT);
  const b = Math.round(b1 + (b2 - b1) * clampT);
  return `rgb(${r}, ${g}, ${b})`;
}

function hash2D(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

interface VisualFxPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  endSize: number;
  color: string;
  alpha: number;
  kind: 'exhaust' | 'mud' | 'pebble' | 'dust' | 'spark';
}

interface ImpactDustRing {
  x: number;
  y: number;
  angle: number;
  life: number;
  maxLife: number;
  maxRx: number;
  color: string;
}

interface SkyBird {
  x: number;
  y: number;
  speed: number;
  scale: number;
  flapPhase: number;
  flapRate: number;
}

export class GameRenderer {
  private weather: WeatherParticle[] = [];
  private clouds: CloudCluster[] = [];
  private birds: SkyBird[] = [];
  private skyCache: HTMLCanvasElement | null = null;
  private skyCacheKey = '';
  private mistCache = new Map<BiomeId, HTMLCanvasElement>();
  private patternCache = new Map<BiomeId, BiomePatterns>();
  private scarfNodes: ScarfNode[] = [];
  private scarfInitialized = false;
  private fxPuffs: VisualFxPuff[] = [];
  private impactRings: ImpactDustRing[] = [];
  private exhaustCooldown = 0;
  private mudCooldown = 0;
  private airborneTimer = 0;
  private prevRearGrounded = true;
  private prevFrontGrounded = true;
  private prevBodyVx = 0;
  private prevBodyVy = 0;
  private landingShake = 0;
  private rearFlapAngle = 0;
  private frontFlapAngle = 0;
  private rearFlapVel = 0;
  private frontFlapVel = 0;
  private prevRearComp = 0;
  private prevFrontComp = 0;
  private cockpitRenderer = new CockpitRenderer();
  private cockpitBlend = 0;
  private terrainPts: { x: number; y: number }[] = [];
  private cameraBankRad = 0;

  constructor() {
    for (let i = 0; i < 6; i++) {
      this.birds.push({
        x: 0.14 + (i * 0.16) + (i % 2) * 0.03,
        y: 0.12 + (i % 3) * 0.048 + (i > 3 ? 0.03 : 0),
        speed: 0.014 + (i % 3) * 0.0045,
        scale: 0.72 + (i % 3) * 0.22,
        flapPhase: i * 1.15,
        flapRate: 4.4 + (i % 3) * 0.75,
      });
    }

    for (let i = 0; i < 72; i++) {
      const kind: WeatherParticle['kind'] =
        i % 9 === 0 ? 'streak' : i % 5 === 0 ? 'leaf' : 'mote';
      this.weather.push({
        x: Math.random(),
        y: Math.random(),
        vx: -0.05 - Math.random() * 0.12,
        vy: 0.08 + Math.random() * 0.22,
        size: kind === 'streak' ? 28 + Math.random() * 44 : 1.6 + Math.random() * 2.8,
        alpha: kind === 'streak' ? 0.14 + Math.random() * 0.12 : 0.25 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2,
        kind,
      });
    }

    // Build rich sculpted multi-puff cumulus cloud clusters
    for (let i = 0; i < 8; i++) {
      const seed = i + 1;
      const puffCount = 5 + (i % 3);
      const puffs: CloudPuff[] = [];
      for (let p = 0; p < puffCount; p++) {
        const frac = puffCount > 1 ? p / (puffCount - 1) - 0.5 : 0;
        const arch = 1 - Math.abs(frac) * 1.45;
        puffs.push({
          ox: frac * (115 + (i % 3) * 28),
          oy: -arch * (18 + hash2D(seed, p) * 14) + 6,
          rx: 28 + arch * 26 + hash2D(p, seed * 3) * 12,
          ry: 16 + arch * 16 + hash2D(seed * 7, p) * 7,
        });
      }
      this.clouds.push({
        x: (i / 8) * 1.45,
        y: 0.065 + (i % 4) * 0.058,
        scale: 0.78 + (i % 3) * 0.24,
        speed: 0.0032 + (i % 3) * 0.0022,
        alpha: 0.76 + (i % 3) * 0.07,
        puffs,
      });
    }
  }

  /**
   * Generates tileable procedural offscreen canvas grain/noise textures per biome
   * so soil, rocky subsoil, and turf read like hand-painted stylized game art.
   */
  private ensureBiomePatterns(ctx: CanvasRenderingContext2D, biome: BiomeConfig): BiomePatterns {
    const existing = this.patternCache.get(biome.id);
    if (existing) return existing;

    if (typeof document === 'undefined') {
      return { soil: null, subsoil: null, grass: null };
    }

    const makePattern = (
      size: number,
      drawFn: (pctx: CanvasRenderingContext2D, s: number) => void
    ): CanvasPattern | null => {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const pctx = c.getContext('2d');
      if (!pctx) return null;
      drawFn(pctx, size);
      return ctx.createPattern(c, 'repeat');
    };

    // 1. Mid/Upper Soil Hand-Painted Grain Pattern
    const soil = makePattern(128, (pctx, s) => {
      pctx.fillStyle = biome.dirtTop;
      pctx.fillRect(0, 0, s, s);

      // Soft organic brushstroke bands
      for (let i = 0; i < 18; i++) {
        const y = hash2D(i, 1) * s;
        pctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,245,220,0.045)';
        pctx.fillRect(0, y, s, 4 + hash2D(i, 2) * 8);
      }

      // Fine mineral speckle & clay pebbles
      for (let i = 0; i < 190; i++) {
        const x = hash2D(i, 11) * s;
        const y = hash2D(i, 23) * s;
        const r = 0.8 + hash2D(i, 37) * 2.4;
        pctx.fillStyle =
          i % 3 === 0
            ? 'rgba(0, 0, 0, 0.14)'
            : i % 3 === 1
            ? 'rgba(255, 238, 210, 0.08)'
            : biome.dirtMid;
        pctx.beginPath();
        pctx.arc(x, y, r, 0, Math.PI * 2);
        pctx.fill();
      }
    });

    // 2. Darker Rocky Subsoil Grain & Facet Pattern
    const subsoil = makePattern(128, (pctx, s) => {
      pctx.fillStyle = biome.dirtMid;
      pctx.fillRect(0, 0, s, s);

      // Angular rocky mineral patches
      for (let i = 0; i < 24; i++) {
        const x = hash2D(i, 51) * s;
        const y = hash2D(i, 67) * s;
        const rx = 5 + hash2D(i, 79) * 11;
        const ry = 3 + hash2D(i, 83) * 6;
        pctx.fillStyle = i % 2 === 0 ? 'rgba(0, 0, 0, 0.16)' : 'rgba(255, 255, 255, 0.045)';
        pctx.beginPath();
        pctx.ellipse(x, y, rx, ry, (hash2D(i, 97) - 0.5) * 0.9, 0, Math.PI * 2);
        pctx.fill();
      }

      // Fine rock grit
      for (let i = 0; i < 160; i++) {
        const x = hash2D(i, 101) * s;
        const y = hash2D(i, 109) * s;
        pctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.06)';
        pctx.fillRect(x, y, 2, 1.5);
      }
    });

    // 3. Grass Organic Stipple Pattern
    const grass = makePattern(64, (pctx, s) => {
      pctx.fillStyle = biome.grassTop;
      pctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 95; i++) {
        const x = hash2D(i, 211) * s;
        const y = hash2D(i, 223) * s;
        pctx.fillStyle = i % 2 === 0 ? biome.grassHighlight : biome.grassShadow;
        pctx.globalAlpha = 0.25;
        pctx.fillRect(x, y, 2, 4);
      }
      pctx.globalAlpha = 1;
    });

    const bundle: BiomePatterns = { soil, subsoil, grass };
    this.patternCache.set(biome.id, bundle);
    return bundle;
  }

  private ensureSkyCache(biome: BiomeConfig, width: number, height: number): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    const key = `${biome.id}:${w}x${h}`;
    if (this.skyCache && this.skyCacheKey === key) {
      return this.skyCache;
    }
    const c = this.skyCache ?? document.createElement('canvas');
    c.width = w;
    c.height = h;
    const sctx = c.getContext('2d');
    if (!sctx) return null;

    // 4-stop rich Alto-inspired atmospheric sky gradient
    const grad = sctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, biome.skyTop);
    grad.addColorStop(0.42, biome.skyMid);
    grad.addColorStop(0.78, biome.skyHorizon);
    grad.addColorStop(1, mixHex(biome.skyHorizon, biome.fogColor, 0.45));
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, w, h);

    // Sun disk & wide atmospheric halo
    const sunX = w * biome.sunXRatio;
    const sunY = h * biome.sunYRatio;
    const haloRadius = Math.max(w, h) * (biome.id === 'desert' ? 0.44 : 0.3);
    const halo = sctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, haloRadius);
    halo.addColorStop(0, biome.sunColor);
    halo.addColorStop(0.18, biome.sunGlow);
    halo.addColorStop(
      0.55,
      biome.id === 'desert'
        ? 'rgba(255, 148, 68, 0.16)'
        : biome.id === 'snow'
          ? 'rgba(186, 230, 253, 0.14)'
          : 'rgba(255, 240, 185, 0.08)'
    );
    halo.addColorStop(1, 'rgba(255,255,255,0)');
    sctx.fillStyle = halo;
    sctx.beginPath();
    sctx.arc(sunX, sunY, haloRadius, 0, Math.PI * 2);
    sctx.fill();

    // Soft outer corona + crisp sun core
    sctx.fillStyle = biome.sunColor;
    sctx.globalAlpha = biome.id === 'forest' ? 0.36 : 0.94;
    sctx.beginPath();
    sctx.arc(sunX, sunY, biome.id === 'desert' ? 42 : 28, 0, Math.PI * 2);
    sctx.fill();
    sctx.globalAlpha = 1;

    // Subtle warm/crisp horizon bloom glow
    const horizonGlow = sctx.createLinearGradient(0, h * 0.48, 0, h * 0.85);
    horizonGlow.addColorStop(0, 'rgba(255,255,255,0)');
    horizonGlow.addColorStop(
      0.65,
      biome.id === 'desert'
        ? 'rgba(255,172,82,0.24)'
        : biome.id === 'snow'
          ? 'rgba(219,239,255,0.22)'
          : 'rgba(255,250,235,0.16)'
    );
    horizonGlow.addColorStop(1, 'rgba(255,255,255,0)');
    sctx.fillStyle = horizonGlow;
    sctx.fillRect(0, h * 0.48, w, h * 0.37);

    this.skyCache = c;
    this.skyCacheKey = key;
    return c;
  }

  private ensureMistCache(biome: BiomeConfig): HTMLCanvasElement | null {
    const existing = this.mistCache.get(biome.id);
    if (existing) return existing;
    if (typeof document === 'undefined') return null;

    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 128;
    const mctx = c.getContext('2d');
    if (!mctx) return null;
    const g = mctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.55, biome.fogColor);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    mctx.fillStyle = g;
    mctx.fillRect(0, 0, 4, 128);
    this.mistCache.set(biome.id, c);
    return c;
  }

  render(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    width: number,
    height: number,
    dt: number,
    cameraMode: CameraViewMode = 'side',
    options?: RenderOptions
  ): void {
    const targetBlend = cameraMode === 'cockpit' ? 1 : 0;
    if (dt > 0) {
      const step = Math.min(dt, 0.05) * 4.4;
      if (this.cockpitBlend < targetBlend) {
        this.cockpitBlend = Math.min(targetBlend, this.cockpitBlend + step);
      } else if (this.cockpitBlend > targetBlend) {
        this.cockpitBlend = Math.max(targetBlend, this.cockpitBlend - step);
      }
    } else {
      this.cockpitBlend = targetBlend;
    }

    // Smooth cinematic ease-in-out curve for camera view transition
    const tBlend =
      this.cockpitBlend * this.cockpitBlend * (3 - 2 * this.cockpitBlend);

    if (tBlend >= 0.995) {
      this.cockpitRenderer.render(ctx, sim, width, height, dt, options);
      return;
    }

    if (tBlend > 0.005) {
      // Halfway crossfade + subtle lens zoom shift so camera switch feels buttery smooth
      if (tBlend < 0.5) {
        const localT = tBlend * 2;
        ctx.save();
        const zoomPush = 1 + localT * 0.08;
        ctx.translate(width * 0.5, height * 0.5);
        ctx.scale(zoomPush, zoomPush);
        ctx.translate(-width * 0.5, -height * 0.5);
        this.renderSideView(ctx, sim, width, height, dt, options);
        ctx.restore();
        ctx.fillStyle = `rgba(8, 12, 18, ${(localT * 0.62).toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
      } else {
        const localT = (tBlend - 0.5) * 2;
        ctx.save();
        const zoomSettle = 1.07 - localT * 0.07;
        ctx.translate(width * 0.5, height * 0.5);
        ctx.scale(zoomSettle, zoomSettle);
        ctx.translate(-width * 0.5, -height * 0.5);
        this.cockpitRenderer.render(ctx, sim, width, height, dt, options);
        ctx.restore();
        ctx.fillStyle = `rgba(8, 12, 18, ${((1 - localT) * 0.62).toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
      }
      return;
    }

    this.renderSideView(ctx, sim, width, height, dt, options);
  }

  private renderSideView(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    width: number,
    height: number,
    dt: number,
    options?: RenderOptions
  ): void {
    const quality = options?.graphicsQuality ?? 'high';
    const shakeEnabled = options?.screenShake !== false;
    const biome = BIOMES[sim.terrain.biomeId];
    const t = sim.elapsedTime;
    const patterns = this.ensureBiomePatterns(ctx, biome);

    // 1. Atmospheric Sky, Sun & Fluffy Sunlit Clouds (quality-scaled volumetric rays & cloud passes)
    this.drawSkyAndClouds(ctx, biome, width, height, sim.cameraX, t, quality);

    // 2. 4-Layer Atmospheric Parallax Mountains, Skylines & 3D Vertical Altitude Shift
    const groundRefY = sim.terrain.getSurfaceHeight(sim.body.x);
    const altitudeLift = Math.max(-70, Math.min(220, groundRefY - sim.cameraY - 40));
    const vertParallaxShift = Math.max(-18, Math.min(34, altitudeLift * 0.14));
    ctx.save();
    ctx.translate(0, vertParallaxShift);
    this.drawParallaxBackdrop(ctx, biome, width, height, sim.cameraX, t);
    ctx.restore();

    // 2b. Soft Atmospheric Horizon Depth Haze & Cinematic Sun Bloom (medium/high quality)
    if (quality !== 'low') {
      this.drawAtmosphericHorizonHaze(ctx, biome, width, height, t, quality);
    }

    // Decay subtle renderer-side landing camera shake
    if (dt > 0 && this.landingShake > 0.001) {
      this.landingShake *= Math.exp(-Math.min(dt, 0.05) * 11);
      if (this.landingShake < 0.002) this.landingShake = 0;
    }

    // Combined camera shake offset from physics trauma^2 + jump landing thump
    const totalShake = shakeEnabled
      ? Math.min(1.15, sim.trauma * sim.trauma + this.landingShake * 0.65)
      : 0;
    const shakeX = totalShake > 0.001 ? Math.sin(t * 73) * totalShake * 14 : 0;
    const shakeY = totalShake > 0.001 ? Math.cos(t * 61) * totalShake * 12 : 0;

    // Smooth Dynamic 3D Camera Banking (subtle ±1.9° tilt on high speed, jumps & nitro)
    const speedFactor = Math.min(1, Math.abs(sim.body.vx) / 520);
    const targetBank =
      sim.body.crashed || !shakeEnabled
        ? 0
        : Math.max(
            -0.032,
            Math.min(
              0.032,
              Math.sin(sim.body.angle) * 0.022 * speedFactor +
                (sim.body.nitroActive ? -0.012 : 0)
            )
          );
    if (dt > 0) {
      this.cameraBankRad += (targetBank - this.cameraBankRad) * (1 - Math.exp(-dt * 5.2));
    }

    // Portrait-aware ergonomic camera framing:
    // On mobile portrait screens, frame road ahead generously (car sits at ~28% X)
    // and use a crisp zoom so neither empty sky nor empty soil dominates the viewport.
    const isPortrait = height > width * 1.08;
    const responsiveScale = isPortrait
      ? Math.min(0.84, Math.max(0.7, width / 510))
      : Math.min(1.12, Math.max(0.72, Math.min(width / 1020, height / 580)));
    const zoom = sim.cameraZoom * responsiveScale;

    // Note: physics.ts already applies a ~150px forward look-ahead to sim.cameraX.
    // On narrow portrait viewports, trim that offset slightly so the entire car +
    // trailing scarf stay cleanly framed around ~28% X with ~70% road ahead visible.
    const anchorX = isPortrait ? width * 0.48 : width * 0.48;
    const anchorY = isPortrait ? height * 0.55 : height * 0.54;
    const camShiftX = isPortrait ? -52 : 0;
    const camShiftY = isPortrait ? -10 : 0;

    ctx.save();
    ctx.translate(anchorX + shakeX, anchorY + shakeY);
    if (Math.abs(this.cameraBankRad) > 0.0005) {
      ctx.rotate(this.cameraBankRad);
    }
    ctx.scale(zoom, zoom);
    ctx.translate(-(sim.cameraX + camShiftX), -(sim.cameraY + camShiftY));

    const viewLeftW = (anchorX + 180) / zoom;
    const viewRightW = (width - anchorX + 200) / zoom;
    const minX = sim.cameraX + camShiftX - viewLeftW;
    const maxX = sim.cameraX + camShiftX + viewRightW;
    const bottomWorldY = sim.cameraY + camShiftY + (height - anchorY + 260) / zoom;

    // 3. Background Roadside Props (sunlit pines, moss boulders, bushes, jump chevrons)
    this.drawRoadsideProps(ctx, sim, biome, minX, maxX, t);

    // 4. Detailed Wooden Trestle Bridges
    this.drawBridges(ctx, sim, minX, maxX);

    // 5. 3-Band Hand-Painted Textured Terrain (grass turf, rocky subsoil w/ roots & cracks, bedrock)
    this.drawTerrain(ctx, sim, biome, patterns, minX, maxX, bottomWorldY, t);

    // 5b. Persistent Tire Skid Marks (rubber, mud, sand, snow & neon trails)
    this.drawSkidMarks(ctx, sim, minX, maxX);

    // 5c. Interactive Boost Ramps, Breakable Crates & Extreme Environmental Hazards
    this.drawExtremeHazards(ctx, sim, minX, maxX, t);
    this.drawBoostRamps(ctx, sim, minX, maxX, t);
    this.drawBreakableCrates(ctx, sim, minX, maxX, t);

    // 6. Painted Wood-Grain 100m Distance Signs, Best Distance Ghost Flag, Checkpoints & Finish Archway
    this.drawDistanceSigns(ctx, sim, minX, maxX);
    this.drawBestDistanceFlag(ctx, sim, minX, maxX, t);
    this.drawCheckpointGates(ctx, sim, minX, maxX, t);
    if (sim.terrain.hasFinishLine) {
      this.drawFinishArchway(ctx, sim, minX, maxX, t);
    }

    // 7. Collectibles (3D spinning shimmering coins, pulsing red beacon fuel cans & rare gems)
    this.drawCollectibles(ctx, sim, minX, maxX, t);

    // 7b. Translucent Holographic Ghost Racer & Live AI Rival Racer
    this.drawGhostRacer(ctx, sim, t);
    this.drawRivalRacer(ctx, sim, minX, maxX, t);

    // 8. Soft Dynamic Sloped Ground Shadow & Real-Time Vehicle Road Lighting Spill
    this.drawVehicleGroundShadow(ctx, sim);
    if (!sim.body.crashed && quality !== 'low') {
      this.drawVehicleGroundGlow(ctx, sim, biome, t);
    }

    // 9. Headlight Volumetric Beam (skipped on low quality for extra performance)
    if (!sim.body.crashed && quality !== 'low') {
      this.drawHeadlightCone(ctx, sim.body, sim.vehicleConfig, biome);
    }

    // 10. Detailed Cel-Shaded Vehicle, Squash & Stretch, Rim Light, Expressive Anime Driver & Flowing Scarf
    const driverMood: 'normal' | 'focused' | 'airborne' | 'nitro' | 'victory' = sim.victoryReached
      ? 'victory'
      : sim.body.nitroActive
        ? 'nitro'
        : sim.body.airborne && sim.stunts.airTime > 0.25
          ? 'airborne'
          : sim.body.speedKmh > 68
            ? 'focused'
            : 'normal';
    const rimHex =
      biome.id === 'tokyo'
        ? '#38BDF8'
        : biome.id === 'volcano'
          ? '#FB923C'
          : biome.id === 'snow'
            ? '#E0F2FE'
            : biome.id === 'dubai'
              ? '#FDE68A'
              : biome.sunColor;

    this.updateDriverScarf(sim.body, sim.vehicleConfig, dt, t);
    this.updateAndDrawVisualFx(ctx, sim, biome, dt, t);
    if (sim.comboMultiplier >= 2 && !sim.body.crashed) {
      this.drawComboAura(ctx, sim, t);
    }
    this.drawVehicle(
      ctx,
      sim.body,
      sim.vehicleConfig,
      sim.equippedGadget,
      t,
      true,
      sim.skinId,
      sim.squashX,
      sim.squashY,
      rimHex,
      driverMood,
      sim.impactFlash,
      sim.impactFlashColor
    );

    // 10b. Supersonic Anime Mach Bow-Wave & Nitro Shockwave Rings when blasting at top speed
    if (!sim.body.crashed && quality !== 'low' && (sim.body.nitroActive || sim.body.speedKmh > 142)) {
      const machIntensity = sim.body.nitroActive
        ? 0.92
        : Math.min(0.75, (sim.body.speedKmh - 142) / 55);
      const hw = sim.vehicleConfig.chassisWidth * 0.54;
      ctx.save();
      ctx.translate(sim.body.x, sim.body.y);
      ctx.rotate(sim.body.angle);

      // Sleek forward aerodynamic Mach shock-arc hugging the car nose
      const coneGrad = ctx.createLinearGradient(hw + 14, 0, hw - 36, 0);
      coneGrad.addColorStop(0, `rgba(224, 242, 254, ${(0.72 * machIntensity).toFixed(3)})`);
      coneGrad.addColorStop(0.5, `rgba(56, 189, 248, ${(0.42 * machIntensity).toFixed(3)})`);
      coneGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.strokeStyle = coneGrad;
      ctx.lineWidth = sim.body.nitroActive ? 3.2 : 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hw - 26, -34);
      ctx.quadraticCurveTo(hw + 20, -2, hw - 26, 26);
      ctx.stroke();

      // Expanding animated sonic rings trailing behind the exhaust during Nitro
      if (sim.body.nitroActive) {
        for (let ring = 0; ring < 2; ring++) {
          const phase = (t * 4.8 + ring * 0.5) % 1;
          const rx = -hw - 12 - phase * 48;
          const ry = 8 + phase * 18;
          ctx.strokeStyle = `rgba(125, 211, 252, ${((1 - phase) * 0.58).toFixed(3)})`;
          ctx.lineWidth = 2.4 * (1 - phase * 0.6);
          ctx.beginPath();
          ctx.ellipse(rx, 4, ry * 0.36, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Protective golden Rollcage or cyan Revive Shield aura when active
    if (sim.shieldTimer > 0 && !sim.body.crashed) {
      const pulse = 0.55 + Math.sin(t * 14) * 0.2;
      const r = sim.vehicleConfig.chassisWidth * 0.68;
      const isGoldShield = sim.rollcageShieldActive;
      ctx.save();
      ctx.translate(sim.body.x, sim.body.y - 6);
      const shieldGrad = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r);
      shieldGrad.addColorStop(0, isGoldShield ? 'rgba(250, 204, 21, 0.08)' : 'rgba(34, 211, 238, 0.04)');
      shieldGrad.addColorStop(
        0.75,
        isGoldShield
          ? `rgba(245, 158, 11, ${(0.24 * pulse).toFixed(3)})`
          : `rgba(56, 189, 248, ${(0.18 * pulse).toFixed(3)})`
      );
      shieldGrad.addColorStop(1, `rgba(250, 204, 21, ${((isGoldShield ? 0.68 : 0.52) * pulse).toFixed(3)})`);
      ctx.fillStyle = shieldGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isGoldShield
        ? `rgba(253, 224, 71, ${(0.92 * pulse).toFixed(3)})`
        : `rgba(125, 211, 252, ${(0.82 * pulse).toFixed(3)})`;
      ctx.lineWidth = isGoldShield ? 3.2 : 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 11. Hand-Drawn Anime Particles (ink-outlined dust puffs, needle sparks, mud clods, nitro fire)
    this.drawParticles(ctx, sim);

    // 12. Floating World Popups
    this.drawPopups(ctx, sim);

    ctx.restore();

    // 13. Ambient Drifting Dust Motes, Leaves, Wind Streaks, Rain / Snow (skipped on low quality)
    if (quality !== 'low') {
      this.drawWeatherOverlay(
        ctx,
        biome,
        sim.activeWeather,
        width,
        height,
        sim.body.vx,
        dt,
        t,
        quality
      );
    }

    // 14. Fast-Moving Softly Blurred 2.5D Foreground Silhouette Parallax Layer (high quality only)
    if (quality === 'high') {
      this.drawForegroundParallax(ctx, biome, width, height, sim.cameraX, t);
    }

    // 15. Dynamic High-Speed / Nitro Screen-Edge Wind, Speed Lines & Turbo Vignette
    if (quality !== 'low' && !sim.body.crashed && (sim.body.speedKmh > 52 || sim.body.nitroActive)) {
      this.drawSpeedLinesOverlay(ctx, width, height, sim.body.speedKmh, sim.body.nitroActive, t);
    }

    // 15b. Crisp 2-Frame Anime Impact Flash Burst on Nitro Ignition, Flips, and Heavy Landings
    if (quality !== 'low' && sim.impactFlash > 0.04 && !sim.body.crashed) {
      this.drawImpactFrameOverlay(ctx, sim.impactFlash, sim.impactFlashColor, width, height);
    }

    // 16. Dynamic Slow-Motion Flip Action Cam Overlay (letterbox bars, anime speed lines, glowing arc)
    if (sim.flipSlowMoIntensity > 0.01 && !sim.body.crashed) {
      this.drawSlowMoActionOverlay(ctx, sim, width, height, t, quality);
    }

    // 16b. Subtle Anime Cinema Edge Vignette (frames foreground focus cleanly on high quality)
    if (quality === 'high' && !sim.body.crashed) {
      const vig = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.36,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.72
      );
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(
        1,
        biome.id === 'tokyo'
          ? 'rgba(6, 12, 34, 0.24)'
          : biome.id === 'volcano'
            ? 'rgba(28, 8, 4, 0.26)'
            : 'rgba(8, 13, 22, 0.16)'
      );
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
    }

    // 17. Crash slow-mo vignette
    if (sim.body.crashed) {
      ctx.fillStyle = 'rgba(130, 18, 18, 0.22)';
      ctx.fillRect(0, 0, width, height);
    }
  }

  /**
   * Soft biome-tinted horizon atmospheric depth mist + subtle anime sun bloom
   * separating distant mountain/city parallax from the foreground racing track.
   */
  private drawAtmosphericHorizonHaze(
    ctx: CanvasRenderingContext2D,
    biome: BiomeConfig,
    width: number,
    height: number,
    time: number,
    quality: 'low' | 'medium' | 'high'
  ): void {
    const hazeTop = height * 0.44;
    const hazeBot = height * 0.78;
    const hazeColor =
      biome.id === 'tokyo'
        ? 'rgba(56, 189, 248, 0.14)'
        : biome.id === 'volcano'
          ? 'rgba(249, 115, 22, 0.20)'
          : biome.id === 'baghdad' || biome.id === 'desert' || biome.id === 'cairo'
            ? 'rgba(251, 191, 36, 0.16)'
            : biome.id === 'dubai'
              ? 'rgba(245, 158, 11, 0.14)'
              : biome.id === 'snow'
                ? 'rgba(224, 242, 254, 0.22)'
                : 'rgba(219, 234, 254, 0.15)';

    ctx.save();
    const mistGrad = ctx.createLinearGradient(0, hazeTop, 0, hazeBot);
    mistGrad.addColorStop(0, 'rgba(0,0,0,0)');
    mistGrad.addColorStop(0.52, hazeColor);
    mistGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, hazeTop, width, hazeBot - hazeTop);

    // Volumetric crepuscular anime sunbeams & cinema lens flare on medium/high quality
    if (quality !== 'low') {
      const sunX = width * biome.sunXRatio;
      const sunY = height * biome.sunYRatio;
      const pulse = 0.85 + Math.sin(time * 1.4) * 0.15;

      if (biome.id === 'tokyo') {
        // Vertical cyberpunk neon sky-pillars rising softly behind skyline
        const pillarColors = [
          'rgba(56, 189, 248, 0.10)',
          'rgba(236, 72, 153, 0.09)',
          'rgba(168, 85, 247, 0.09)',
        ];
        for (let p = 0; p < 3; p++) {
          const px = width * (0.2 + p * 0.3) + Math.sin(time * 0.4 + p * 2) * 18;
          const pw = 54 + p * 14;
          const pGrad = ctx.createLinearGradient(px, height * 0.12, px, height * 0.72);
          pGrad.addColorStop(0, 'rgba(0,0,0,0)');
          pGrad.addColorStop(0.55, pillarColors[p]);
          pGrad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = pGrad;
          ctx.fillRect(px - pw * 0.5, height * 0.12, pw, height * 0.6);
        }
      } else {
        // Diagonal volumetric sun god-rays sweeping cleanly across the sky
        const rayCount = quality === 'high' ? 4 : 2;
        const rayTint =
          biome.id === 'volcano'
            ? '251, 146, 60'
            : biome.id === 'snow'
              ? '224, 242, 254'
              : '255, 244, 204';
        for (let r = 0; r < rayCount; r++) {
          const angle = 0.42 + r * 0.24 + Math.sin(time * 0.35 + r * 1.7) * 0.04;
          const len = Math.max(width, height) * 0.95;
          const spread = 0.065 + (r % 2) * 0.03;
          const alpha = (quality === 'high' ? 0.075 : 0.055) * pulse;
          const ex = sunX + Math.cos(angle) * len;
          const ey = sunY + Math.sin(angle) * len;
          const rayGrad = ctx.createLinearGradient(sunX, sunY, ex, ey);
          rayGrad.addColorStop(0, `rgba(${rayTint}, ${alpha.toFixed(3)})`);
          rayGrad.addColorStop(0.65, `rgba(${rayTint}, ${(alpha * 0.35).toFixed(3)})`);
          rayGrad.addColorStop(1, `rgba(${rayTint}, 0)`);
          ctx.fillStyle = rayGrad;
          ctx.beginPath();
          ctx.moveTo(sunX, sunY);
          ctx.lineTo(sunX + Math.cos(angle - spread) * len, sunY + Math.sin(angle - spread) * len);
          ctx.lineTo(sunX + Math.cos(angle + spread) * len, sunY + Math.sin(angle + spread) * len);
          ctx.closePath();
          ctx.fill();
        }

        // Anamorphic horizontal sun streak + 2 subtle floating bokeh rings on high quality
        if (quality === 'high') {
          const streakW = width * 0.44;
          const flareGrad = ctx.createLinearGradient(sunX - streakW, sunY, sunX + streakW, sunY);
          flareGrad.addColorStop(0, 'rgba(255, 244, 210, 0)');
          flareGrad.addColorStop(
            0.5,
            `rgba(${rayTint}, ${(biome.id === 'volcano' ? 0.24 : 0.19) * pulse})`
          );
          flareGrad.addColorStop(1, 'rgba(255, 244, 210, 0)');
          ctx.fillStyle = flareGrad;
          ctx.fillRect(sunX - streakW, sunY - 4, streakW * 2, 8);

          // 2 delicate cinema lens bokeh circles along sun -> viewport center axis
          const dx = width * 0.5 - sunX;
          const dy = height * 0.5 - sunY;
          for (let b = 0; b < 2; b++) {
            const frac = b === 0 ? 0.42 : 0.85;
            const bx = sunX + dx * frac;
            const by = sunY + dy * frac;
            const br = b === 0 ? 18 : 11;
            ctx.fillStyle = `rgba(${rayTint}, ${(0.07 * pulse).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(bx, by, br, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = `rgba(${rayTint}, ${(0.12 * pulse).toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }
    }
    ctx.restore();
  }

  /**
   * Real-time terrain-hugging ground light reflections beneath the vehicle:
   * - Glowing cyan/gold nitro underglow when nitro fires
   * - Crimson brake-light spill behind the rear tire when braking
   * - Warm/cyan road headlight pool on dusk/night tracks
   */
  private drawVehicleGroundGlow(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    biome: BiomeConfig,
    time: number
  ): void {
    const b = sim.body;
    const groundY = sim.terrain.getSurfaceHeight(b.x);
    const altitude = Math.max(0, groundY - b.y - 26);
    if (altitude > 170) return;

    const falloff = Math.max(0, 1 - altitude / 170);
    const n = sim.terrain.getSurfaceNormal(b.x);
    const slopeAngle = Math.atan2(n.nx, -n.ny);

    ctx.save();
    ctx.translate(b.x, groundY - 3);
    ctx.rotate(slopeAngle);

    // 1. Nitro ground underglow reflection
    if (b.nitroActive) {
      const flicker = 0.8 + Math.sin(time * 38) * 0.2;
      const rx = 74 * falloff;
      const grad = ctx.createRadialGradient(-18, 0, 4, -18, 0, rx);
      grad.addColorStop(0, `rgba(56, 189, 248, ${(0.55 * falloff * flicker).toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(251, 191, 36, ${(0.22 * falloff * flicker).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(-18, 0, rx, 16 * falloff, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Crimson brake-light road spill behind rear bumper
    if (b.throttleSmooth < -0.15 && !b.airborne) {
      const brakeGlow = ctx.createRadialGradient(-52, 0, 2, -52, 0, 42 * falloff);
      brakeGlow.addColorStop(0, `rgba(239, 68, 68, ${(0.48 * falloff).toFixed(3)})`);
      brakeGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = brakeGlow;
      ctx.beginPath();
      ctx.ellipse(-52, 0, 42 * falloff, 11 * falloff, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Headlight road surface pool ahead of front wheels (strongest in Tokyo, Dubai, Volcano, Baghdad dusk)
    const isLowLight =
      biome.id === 'tokyo' || biome.id === 'dubai' || biome.id === 'volcano' || biome.id === 'baghdad';
    const headAlpha = (isLowLight ? 0.34 : 0.14) * falloff;
    const headColor = biome.id === 'tokyo' ? '56, 189, 248' : '254, 240, 138';
    const headGrad = ctx.createRadialGradient(84, 0, 6, 84, 0, 96);
    headGrad.addColorStop(0, `rgba(${headColor}, ${headAlpha.toFixed(3)})`);
    headGrad.addColorStop(1, `rgba(${headColor}, 0)`);
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.ellipse(84, 0, 96, 15 * falloff, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /**
   * Renders all 4 Extreme Environmental Hazards:
   * - Flowing blue animated rivers filling carved valleys
   * - Collapsing bridge warning signs & cracked splintering planks
   * - Spinning falling mountain boulders + cliff landslide warning badges
   * - Erupting volcano lava geysers (calm vent -> amber warning -> molten plume)
   */
  private drawExtremeHazards(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    minX: number,
    maxX: number,
    time: number
  ): void {
    // 1. Flowing Rivers (translucent sparkling blue water + animated foam currents)
    for (let i = 0; i < sim.terrain.rivers.length; i++) {
      const r = sim.terrain.rivers[i];
      if (r.endX < minX - 40 || r.startX > maxX + 40) continue;
      ctx.save();
      const grad = ctx.createLinearGradient(0, r.waterY - 4, 0, r.waterY + r.depth + 22);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0.78)');
      grad.addColorStop(0.5, 'rgba(2, 132, 199, 0.86)');
      grad.addColorStop(1, 'rgba(7, 89, 133, 0.94)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(r.startX, r.waterY);
      const steps = 14;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const wx = r.startX + (r.endX - r.startX) * u;
        const wave = Math.sin(u * 12 + time * 4.5 * r.flowSpeed) * 2.4;
        ctx.lineTo(wx, r.waterY + wave);
      }
      ctx.lineTo(r.endX, r.waterY + r.depth + 26);
      ctx.lineTo(r.startX, r.waterY + r.depth + 26);
      ctx.closePath();
      ctx.fill();

      // Sparkling surface foam crest & flowing current streaks
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.86)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const wx = r.startX + (r.endX - r.startX) * u;
        const wave = Math.sin(u * 12 + time * 4.5 * r.flowSpeed) * 2.4;
        if (s === 0) ctx.moveTo(wx, r.waterY + wave);
        else ctx.lineTo(wx, r.waterY + wave);
      }
      ctx.stroke();

      ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
      ctx.lineWidth = 1.8;
      const riverW = r.endX - r.startX;
      for (let f = 0; f < 4; f++) {
        const u = ((f * 0.25 + time * 0.28 * r.flowSpeed) % 1);
        const fx = r.startX + u * (riverW - 26);
        const fy = r.waterY + 7 + (f % 2) * 7;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx + 22, fy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Collapsing Bridge Hazard Warning Sign & Falling Plank Visuals
    for (let i = 0; i < sim.terrain.bridges.length; i++) {
      const br = sim.terrain.bridges[i];
      if (!br.collapsing || br.endX < minX - 40 || br.startX > maxX + 40) continue;
      const pulse = 0.72 + 0.28 * Math.sin(time * 9);
      ctx.save();
      // Amber/Red hazard warning sign at bridge entrance
      const sx = br.startX - 18;
      const sy = br.startY - 42;
      ctx.fillStyle = '#451A03';
      ctx.fillRect(sx - 2, sy + 14, 4, 30);
      ctx.fillStyle = br.collapseTriggered ? '#EF4444' : '#F59E0B';
      ctx.strokeStyle = '#090D14';
      ctx.lineWidth = 2;
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 14);
      ctx.lineTo(sx + 15, sy + 14);
      ctx.lineTo(sx - 15, sy + 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#090D14';
      ctx.font = '900 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', sx, sy + 4);

      // Visual tumbling planks dropping down behind collapse front
      const prog = br.collapseProgress ?? 0;
      if (prog > 0.05) {
        const planks = 7;
        for (let p = 0; p < planks; p++) {
          const u = (p + 0.5) / planks;
          if (u < prog - 0.04) {
            const drop = Math.min(1, (prog - 0.04 - u) * 2.2);
            const px = br.startX + (br.endX - br.startX) * u;
            const py = br.startY + (br.endY - br.startY) * u + drop * drop * 110;
            ctx.save();
            ctx.globalAlpha = Math.max(0, 1 - drop * 0.9);
            ctx.translate(px, py);
            ctx.rotate(drop * (p % 2 === 0 ? 1.4 : -1.2));
            ctx.fillStyle = '#78350F';
            ctx.strokeStyle = '#090D14';
            ctx.lineWidth = 1.6;
            ctx.fillRect(-16, -4, 32, 8);
            ctx.strokeRect(-16, -4, 32, 8);
            ctx.restore();
          }
        }
      }
      ctx.restore();
    }

    // 3. Falling Mountain Boulders & Cliff Warning Icon
    for (let i = 0; i < sim.terrain.boulders.length; i++) {
      const rock = sim.terrain.boulders[i];
      if (rock.x < minX - 80 || rock.x > maxX + 180) continue;

      if (!rock.triggered && rock.x > sim.body.x && rock.x - sim.body.x < 520) {
        // Flashing overhead landslide warning icon above drop zone
        const gy = sim.terrain.getSurfaceHeight(rock.x);
        const flash = 0.55 + 0.45 * Math.sin(time * 12);
        ctx.save();
        ctx.globalAlpha = flash;
        ctx.translate(rock.x - 45, gy - 84);
        ctx.fillStyle = '#EF4444';
        ctx.strokeStyle = '#090D14';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -14);
        ctx.lineTo(15, 12);
        ctx.lineTo(-15, 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFF';
        ctx.font = '900 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', 0, 3);
        ctx.restore();
        continue;
      }

      if (!rock.triggered) continue;
      ctx.save();
      ctx.translate(rock.x, rock.y);
      ctx.rotate(rock.rotation);
      const r = rock.radius;
      ctx.fillStyle = '#57534E';
      ctx.strokeStyle = '#090D14';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let v = 0; v < 8; v++) {
        const a = (v / 8) * Math.PI * 2;
        const jitter = v % 2 === 0 ? 1.04 : 0.84;
        const vx = Math.cos(a) * r * jitter;
        const vy = Math.sin(a) * r * jitter;
        if (v === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Sunlit angular rock facet
      ctx.fillStyle = '#A8A29E';
      ctx.beginPath();
      ctx.arc(-r * 0.25, -r * 0.25, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Erupting Volcano Lava Geysers
    for (let i = 0; i < sim.terrain.lavaGeysers.length; i++) {
      const g = sim.terrain.lavaGeysers[i];
      if (g.x < minX - 80 || g.x > maxX + 80) continue;
      ctx.save();
      ctx.translate(g.x, g.y);

      // Dark volcanic crater vent embedded into the track
      ctx.fillStyle = '#1C1917';
      ctx.strokeStyle = '#090D14';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-26, 4);
      ctx.lineTo(-16, -9);
      ctx.lineTo(16, -9);
      ctx.lineTo(26, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing magma rim inside crater
      const glowPulse = 0.65 + 0.35 * Math.sin(time * 10 + g.id);
      ctx.fillStyle = g.active
        ? '#FEF08A'
        : g.warning
          ? `rgba(251, 146, 60, ${glowPulse.toFixed(2)})`
          : 'rgba(220, 38, 38, 0.72)';
      ctx.beginPath();
      ctx.ellipse(0, -7, 13, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();

      if (g.warning) {
        // Bubbling warning glow column right before eruption
        const warnGrad = ctx.createLinearGradient(0, -8, 0, -48);
        warnGrad.addColorStop(0, 'rgba(249, 115, 22, 0.65)');
        warnGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = warnGrad;
        ctx.fillRect(-14, -48, 28, 40);
      } else if (g.active) {
        // Full roaring molten lava column!
        const sway = Math.sin(time * 24 + g.id) * 5;
        const h = g.eruptHeight;
        const outerGrad = ctx.createLinearGradient(0, -6, 0, -h);
        outerGrad.addColorStop(0, '#EF4444');
        outerGrad.addColorStop(0.55, '#F97316');
        outerGrad.addColorStop(1, 'rgba(250, 204, 21, 0.15)');
        ctx.fillStyle = outerGrad;
        ctx.beginPath();
        ctx.moveTo(-16, -6);
        ctx.quadraticCurveTo(-20 + sway, -h * 0.55, -8 + sway, -h);
        ctx.lineTo(8 + sway, -h);
        ctx.quadraticCurveTo(20 + sway, -h * 0.55, 16, -6);
        ctx.closePath();
        ctx.fill();

        // White-gold molten core jet
        ctx.fillStyle = 'rgba(254, 249, 195, 0.85)';
        ctx.beginPath();
        ctx.moveTo(-7, -6);
        ctx.lineTo(-3 + sway * 0.6, -h * 0.86);
        ctx.lineTo(3 + sway * 0.6, -h * 0.86);
        ctx.lineTo(7, -6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /**
   * Renders the live AI Rival Racer driving on the track alongside the player.
   */
  private drawRivalRacer(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    minX: number,
    maxX: number,
    time: number
  ): void {
    const r = sim.rival;
    if (!r.active || r.x < minX - 140 || r.x > maxX + 140) return;

    const cfg = VEHICLES[r.vehicleId];
    const hw = cfg.chassisWidth * 0.46;
    const hh = cfg.chassisHeight * 0.46;

    ctx.save();
    ctx.translate(r.x, r.y);

    // Floating crimson "المنافس" badge above rival car
    ctx.save();
    ctx.translate(0, -hh - 32);
    ctx.fillStyle = 'rgba(24, 9, 18, 0.82)';
    ctx.strokeStyle = '#FB7185';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-30, -10, 60, 19, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FECDD3';
    ctx.font = '900 10px Cairo, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('المنافس', 0, -0.5);
    ctx.restore();

    ctx.rotate(r.angle);

    // Rival ground contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, hh + 16, hw * 0.96, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sleek crimson-violet cel-shaded rival sports racer body
    const bodyGrad = ctx.createLinearGradient(0, -hh - 14, 0, hh);
    bodyGrad.addColorStop(0, '#F43F5E');
    bodyGrad.addColorStop(0.55, '#9F1239');
    bodyGrad.addColorStop(1, '#1E1B4B');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#090D14';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-hw, 6);
    ctx.lineTo(-hw + 4, -hh);
    ctx.lineTo(-hw * 0.35, -hh - 15);
    ctx.lineTo(hw * 0.25, -hh - 15);
    ctx.lineTo(hw * 0.56, -hh + 2);
    ctx.lineTo(hw + 4, 2);
    ctx.lineTo(hw, 10);
    ctx.lineTo(-hw, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Racing stripe + tinted visor
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(-hw + 6, -2, hw * 1.75, 4);
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(-hw * 0.22, -hh - 12);
    ctx.lineTo(hw * 0.2, -hh - 12);
    ctx.lineTo(hw * 0.44, -hh + 1);
    ctx.lineTo(-hw * 0.24, -hh + 1);
    ctx.closePath();
    ctx.fill();

    // Glowing exhaust flame when moving fast
    if (r.vx > 160) {
      const flick = 10 + Math.sin(time * 42) * 4;
      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.moveTo(-hw, 2);
      ctx.lineTo(-hw - flick, 4);
      ctx.lineTo(-hw, 8);
      ctx.closePath();
      ctx.fill();
    }

    // Twin spinning alloy wheels
    const wheelR = 17;
    for (const wx of [-hw * 0.62, hw * 0.62]) {
      ctx.save();
      ctx.translate(wx, hh + 3);
      ctx.rotate(r.wheelSpin);
      ctx.fillStyle = '#18181B';
      ctx.strokeStyle = '#090D14';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, wheelR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FDA4AF';
      ctx.beginPath();
      ctx.arc(0, 0, wheelR * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#18181B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-wheelR * 0.44, 0);
      ctx.lineTo(wheelR * 0.44, 0);
      ctx.moveTo(0, -wheelR * 0.44);
      ctx.lineTo(0, wheelR * 0.44);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawBoostRamps(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    minX: number,
    maxX: number,
    time: number
  ): void {
    const ramps = sim.terrain.boostRamps;
    for (let i = 0; i < ramps.length; i++) {
      const ramp = ramps[i];
      if (ramp.x + ramp.width < minX || ramp.x - ramp.width > maxX) continue;
      const hw = ramp.width * 0.5;
      const flash = ramp.flashTimer > 0 ? 1 : 0;
      // Dynamic perspective depth offset into the 2.5D hillside road plane
      const perspX = Math.max(-10, Math.min(10, (sim.cameraX - ramp.x) * 0.022));
      const depthY = -12;

      ctx.save();
      ctx.translate(ramp.x, ramp.y);
      ctx.rotate(ramp.angle);

      // 3D Extruded Top Launch Deck receding onto the 2.5D highway surface
      ctx.fillStyle = flash ? '#155E75' : '#1E293B';
      ctx.strokeStyle = '#070B12';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-hw, 5);
      ctx.lineTo(hw, -10);
      ctx.lineTo(hw + perspX, -10 + depthY);
      ctx.lineTo(-hw + perspX, 5 + depthY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Rear-edge neon rail on top deck for true 3D width
      ctx.strokeStyle = flash ? '#FEF08A' : 'rgba(56, 189, 248, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-hw + perspX + 2, 4 + depthY);
      ctx.lineTo(hw + perspX - 2, -10 + depthY);
      ctx.stroke();

      // Front sloped steel launch wedge side wall with crisp ink contour
      ctx.fillStyle = flash ? '#0E7490' : '#0F172A';
      ctx.strokeStyle = '#070B12';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-hw, 5);
      ctx.lineTo(hw, -10);
      ctx.lineTo(hw, 6);
      ctx.lineTo(-hw, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Front glowing neon speed strip
      ctx.strokeStyle = flash ? '#FEF08A' : '#22D3EE';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-hw + 3, 3);
      ctx.lineTo(hw - 2, -11);
      ctx.stroke();

      // Animated scrolling turbo chevrons (>>>) across the 3D launch deck
      const shift = (time * 3.4) % 1;
      ctx.strokeStyle = flash ? '#FFFFFF' : '#38BDF8';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let c = 0; c < 3; c++) {
        const u = ((c / 3) + shift) % 1;
        const cx = -hw * 0.72 + u * (hw * 1.44) + perspX * 0.45;
        const cy = 2 - u * 12 + depthY * 0.45;
        ctx.globalAlpha = 0.45 + Math.sin(u * Math.PI) * 0.55;
        ctx.beginPath();
        ctx.moveTo(cx - 5, cy - 4);
        ctx.lineTo(cx + 2, cy - 1);
        ctx.lineTo(cx - 4, cy + 4);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawBreakableCrates(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    minX: number,
    maxX: number,
    time: number
  ): void {
    const crates = sim.terrain.crates;
    for (let i = 0; i < crates.length; i++) {
      const c = crates[i];
      if (c.broken) continue;
      if (c.x + c.width < minX || c.x - c.width > maxX) continue;
      const hw = c.width * 0.5;
      const hh = c.height * 0.5;
      // Dynamic perspective 3D depth offset relative to camera X
      const dx3d = Math.max(-10, Math.min(10, (sim.cameraX - c.x) * 0.028));
      const dy3d = -8;

      ctx.save();
      ctx.translate(c.x, c.y);

      // Soft ground contact shadow beneath 3D base
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.ellipse(dx3d * 0.35, hh + 2.5, hw * 1.15, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();

      if (c.kind === 'barrel') {
        // Stylized crimson nitro hazard barrel cylinder body
        ctx.fillStyle = '#DC2626';
        ctx.strokeStyle = '#090D14';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, c.width, c.height, 4);
        ctx.fill();
        ctx.stroke();

        // Cylindrical specular vertical highlight strip
        ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
        ctx.fillRect(-hw + 3.5, -hh + 3, 4.5, c.height - 6);

        // Flush 3D Top cap ellipse seated cleanly on cylinder rim
        ctx.fillStyle = '#EF4444';
        ctx.strokeStyle = '#090D14';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, -hh + 1.5, hw * 0.96, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#991B1B';
        ctx.beginPath();
        ctx.ellipse(0, -hh + 1.5, hw * 0.62, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // Hazard stripe & lightning bolt
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(-hw + 2, -2, c.width - 4, 8);
        ctx.fillStyle = '#090D14';
        ctx.beginPath();
        ctx.moveTo(2, -2);
        ctx.lineTo(-3, 2.5);
        ctx.lineTo(0.5, 2.5);
        ctx.lineTo(-2, 6);
        ctx.lineTo(3.5, 1.5);
        ctx.lineTo(0, 1.5);
        ctx.closePath();
        ctx.fill();
      } else {
        const isSupply = c.kind === 'supply';
        const topCol = isSupply ? '#FBBF24' : '#B45309';
        const sideCol = isSupply ? '#92400E' : '#5B2608';

        // 3D Top Bevel Face
        ctx.fillStyle = topCol;
        ctx.strokeStyle = '#090D14';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-hw, -hh);
        ctx.lineTo(hw, -hh);
        ctx.lineTo(hw + dx3d, -hh + dy3d);
        ctx.lineTo(-hw + dx3d, -hh + dy3d);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 3D Perspective Side Wall (left or right depending on camera position!)
        ctx.fillStyle = sideCol;
        ctx.beginPath();
        if (dx3d >= 0) {
          ctx.moveTo(hw, -hh);
          ctx.lineTo(hw + dx3d, -hh + dy3d);
          ctx.lineTo(hw + dx3d, hh + dy3d);
          ctx.lineTo(hw, hh);
        } else {
          ctx.moveTo(-hw, -hh);
          ctx.lineTo(-hw + dx3d, -hh + dy3d);
          ctx.lineTo(-hw + dx3d, hh + dy3d);
          ctx.lineTo(-hw, hh);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Front hand-inked wooden or golden supply crate face
        ctx.fillStyle = isSupply ? '#D97706' : '#92400E';
        ctx.strokeStyle = '#090D14';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, c.width, c.height, 3);
        ctx.fill();
        ctx.stroke();

        // Inner panel + diagonal plank brace
        ctx.fillStyle = isSupply ? '#F59E0B' : '#B45309';
        ctx.fillRect(-hw + 4, -hh + 4, c.width - 8, c.height - 8);
        ctx.strokeStyle = isSupply ? '#FEF08A' : '#78350F';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-hw + 4, -hh + 4);
        ctx.lineTo(hw - 4, hh - 4);
        ctx.moveTo(hw - 4, -hh + 4);
        ctx.lineTo(-hw + 4, hh - 4);
        ctx.stroke();

        if (isSupply) {
          // Pulsing gold coin emblem in center of supply crate
          const pulse = 0.8 + Math.sin(time * 7 + c.id) * 0.2;
          ctx.fillStyle = '#FEF08A';
          ctx.globalAlpha = pulse;
          ctx.beginPath();
          ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  private drawGhostRacer(ctx: CanvasRenderingContext2D, sim: GameSimulation, time: number): void {
    const pose = sim.getGhostPose();
    if (!pose) return;
    const cfg = VEHICLES[pose.vehicleId];
    const pulse = 0.36 + Math.sin(time * 6) * 0.08;
    const hw = cfg.chassisWidth * 0.5;
    const hh = cfg.chassisHeight * 0.5;

    ctx.save();
    ctx.translate(pose.x, pose.y);

    // Floating Arabic Ghost Racer badge upright above hologram
    ctx.save();
    ctx.translate(0, -hh - 28);
    ctx.fillStyle = 'rgba(8, 24, 38, 0.72)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-36, -11, 72, 18, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7DD3FC';
    ctx.font = '800 10px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('شبحك (الأفضل)', 0, -2);
    ctx.restore();

    // Holographic Ghost Car Silhouette
    ctx.rotate(pose.angle);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#38BDF8';
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 2.2;

    // Chassis silhouette
    ctx.beginPath();
    ctx.roundRect(-hw, -hh * 0.65, cfg.chassisWidth, cfg.chassisHeight * 0.9, 7);
    ctx.fill();
    ctx.stroke();

    // Cabin / roll-cage arch silhouette
    ctx.beginPath();
    ctx.moveTo(-hw * 0.52, -hh * 0.65);
    ctx.lineTo(-hw * 0.25, -hh * 1.45);
    ctx.lineTo(hw * 0.28, -hh * 1.45);
    ctx.lineTo(hw * 0.56, -hh * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Holographic Ghost Wheels
    const wheelY = cfg.mountOffsetY + cfg.restSuspension * 0.75;
    for (const [wx, wr] of [
      [-cfg.wheelBaseHalf, cfg.rearWheelRadius],
      [cfg.wheelBaseHalf, cfg.frontWheelRadius],
    ]) {
      ctx.beginPath();
      ctx.arc(wx, wheelY, wr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawComboAura(ctx: CanvasRenderingContext2D, sim: GameSimulation, time: number): void {
    const mult = sim.comboMultiplier;
    const color =
      mult >= 5 ? '#EC4899' : mult >= 4 ? '#22D3EE' : mult >= 3 ? '#F97316' : '#FACC15';
    const r = sim.vehicleConfig.chassisWidth * (0.62 + (mult - 2) * 0.04);
    const pulse = 0.55 + Math.sin(time * (10 + mult * 2)) * 0.25;

    ctx.save();
    ctx.translate(sim.body.x, sim.body.y - 4);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.38 * pulse;
    ctx.lineWidth = 2.2 + mult * 0.5;
    ctx.setLineDash([12, 8]);
    ctx.rotate(time * (2.2 + mult * 0.6));
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawSkidMarks(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    minX: number,
    maxX: number
  ): void {
    const marks = sim.skidMarks;
    if (!marks || marks.length === 0) return;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < marks.length; i++) {
      const seg = marks[i];
      if (!seg.active || seg.alpha <= 0.02) continue;
      if (Math.max(seg.x1, seg.x2) < minX || Math.min(seg.x1, seg.x2) > maxX) continue;
      ctx.globalAlpha = seg.alpha;
      ctx.strokeStyle = seg.color;
      ctx.lineWidth = seg.width;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawImpactFrameOverlay(
    ctx: CanvasRenderingContext2D,
    intensity: number,
    accentHex: string,
    width: number,
    height: number
  ): void {
    const alpha = Math.min(1, intensity);
    ctx.save();
    // Subtle corner anime impact burst rays (2-3 frames, crisp & non-blinding)
    const cx = width * 0.48;
    const cy = height * 0.54;
    const maxR = Math.hypot(width, height) * 0.65;
    ctx.strokeStyle = accentHex;
    ctx.globalAlpha = alpha * 0.28;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.12;
      const inner = maxR * (0.56 + (i % 3) * 0.07);
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR);
    }
    ctx.stroke();

    // Soft bright screen edge pulse
    ctx.strokeStyle = '#FFFFFF';
    ctx.globalAlpha = alpha * 0.18;
    ctx.lineWidth = 10;
    ctx.strokeRect(4, 4, width - 8, height - 8);
    ctx.restore();
  }

  private drawSlowMoActionOverlay(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    width: number,
    height: number,
    time: number,
    quality: RenderOptions['graphicsQuality']
  ): void {
    const intensity = Math.max(0, Math.min(1, sim.flipSlowMoIntensity));
    const accent = sim.flipSlowMoIsBackFlip ? '#FACC15' : '#38BDF8';
    const accentSoft = sim.flipSlowMoIsBackFlip
      ? 'rgba(250, 204, 21, 0.24)'
      : 'rgba(56, 189, 248, 0.24)';

    ctx.save();
    // Subtle dramatic cinematic vignette
    const cx = width * 0.5;
    const cy = height * 0.5;
    const outerR = Math.hypot(cx, cy);
    const vig = ctx.createRadialGradient(cx, cy, outerR * 0.42, cx, cy, outerR);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, `rgba(4, 9, 20, ${(0.42 * intensity).toFixed(3)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);

    // Energetic Anime Radial Action Speed Lines around edges
    if (quality !== 'low') {
      const rays = quality === 'high' ? 26 : 16;
      ctx.save();
      ctx.globalAlpha = 0.55 * intensity;
      ctx.strokeStyle = accent;
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * Math.PI * 2 + Math.sin(time * 8 + i) * 0.03;
        const innerR = outerR * (0.62 + (i % 3) * 0.06);
        ctx.lineWidth = i % 2 === 0 ? 2.6 : 1.4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
        ctx.lineTo(cx + Math.cos(a) * outerR * 1.05, cy + Math.sin(a) * outerR * 1.05);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Smooth sliding top & bottom cinema letterbox bars
    const barH = Math.round(height * 0.072 * intensity);
    if (barH > 0) {
      ctx.fillStyle = '#04070D';
      ctx.fillRect(0, 0, width, barH);
      ctx.fillRect(0, height - barH, width, barH);
      ctx.fillStyle = accentSoft;
      ctx.fillRect(0, barH, width, 2);
      ctx.fillRect(0, height - barH - 2, width, 2);
    }

    // Slanted Anime Flip Callout Badge at top-center
    if (sim.flipSlowMoLabel) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, intensity * 1.3);
      ctx.translate(cx, barH + Math.max(26, height * 0.085));
      ctx.transform(1, 0, -0.18, 1, 0, 0);
      const pillW = Math.min(220, width * 0.42);
      const pillH = Math.max(30, Math.min(40, height * 0.1));
      ctx.fillStyle = 'rgba(7, 13, 25, 0.88)';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-pillW * 0.5, -pillH * 0.5, pillW, pillH, 10);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = Math.min(1, intensity * 1.3);
      ctx.fillStyle = accent;
      ctx.font = `900 ${Math.round(Math.max(15, Math.min(22, height * 0.055)))}px "Cairo", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`⚡ ${sim.flipSlowMoLabel}`, cx, barH + Math.max(26, height * 0.085));
      ctx.restore();
    }

    ctx.restore();
  }

  private drawSkyAndClouds(
    ctx: CanvasRenderingContext2D,
    biome: BiomeConfig,
    width: number,
    height: number,
    camX: number,
    time: number,
    quality: 'low' | 'medium' | 'high' = 'high'
  ): void {
    const cached = this.ensureSkyCache(biome, width, height);
    if (cached) {
      ctx.drawImage(cached, 0, 0, width, height);
    } else {
      ctx.fillStyle = biome.skyMid;
      ctx.fillRect(0, 0, width, height);
    }

    // Dramatic volumetric sunbeams / god-rays & radial golden sun corona (skipped on low quality for max FPS)
    if (biome.id !== 'forest' && quality !== 'low') {
      const sunX = width * biome.sunXRatio;
      const sunY = height * biome.sunYRatio;
      ctx.save();

      // Soft warm atmospheric sun corona bloom
      const coronaR = Math.max(width, height) * (biome.id === 'desert' || biome.id === 'dubai' ? 0.42 : 0.34);
      const coronaGrad = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, coronaR);
      const isWarm =
        biome.id === 'desert' || biome.id === 'baghdad' || biome.id === 'dubai' || biome.id === 'highlands';
      coronaGrad.addColorStop(0, isWarm ? 'rgba(255, 246, 200, 0.38)' : 'rgba(232, 246, 255, 0.25)');
      coronaGrad.addColorStop(0.32, isWarm ? 'rgba(253, 186, 116, 0.14)' : 'rgba(186, 230, 253, 0.08)');
      coronaGrad.addColorStop(1, 'rgba(255, 240, 200, 0)');
      ctx.fillStyle = coronaGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle cinematic horizontal anamorphic sun glint on high quality
      if (quality === 'high') {
        const streakW = width * 0.34;
        const glintGrad = ctx.createLinearGradient(sunX - streakW, sunY, sunX + streakW, sunY);
        glintGrad.addColorStop(0, 'rgba(255, 248, 220, 0)');
        glintGrad.addColorStop(0.5, isWarm ? 'rgba(255, 246, 210, 0.22)' : 'rgba(224, 242, 254, 0.16)');
        glintGrad.addColorStop(1, 'rgba(255, 248, 220, 0)');
        ctx.fillStyle = glintGrad;
        ctx.fillRect(sunX - streakW, sunY - 2.5, streakW * 2, 5);
      }

      // Feathered volumetric diagonal light shafts fanning across the sky
      const rayLen = Math.hypot(width, height) * 1.15;
      const rayCount = quality === 'high' ? 7 : 4;
      for (let i = 0; i < rayCount; i++) {
        const drift = Math.sin(time * 0.22 + i * 1.35) * 0.036;
        const angle = 1.62 + i * (quality === 'high' ? 0.18 : 0.29) + drift;
        const halfSpread = 0.034 + (i % 3) * 0.017;
        const baseAlpha =
          (biome.id === 'desert' || biome.id === 'baghdad' || biome.id === 'dubai'
            ? 0.095
            : biome.id === 'snow'
              ? 0.055
              : 0.075) * (0.72 + 0.28 * Math.sin(time * 0.46 + i * 1.1));

        const endX = sunX + Math.cos(angle) * rayLen;
        const endY = sunY + Math.sin(angle) * rayLen;
        const rayGrad = ctx.createLinearGradient(sunX, sunY, endX, endY);
        rayGrad.addColorStop(0, isWarm ? `rgba(255, 248, 210, ${(baseAlpha * 1.45).toFixed(3)})` : `rgba(236, 248, 255, ${(baseAlpha * 1.3).toFixed(3)})`);
        rayGrad.addColorStop(0.55, isWarm ? `rgba(253, 205, 134, ${(baseAlpha * 0.52).toFixed(3)})` : `rgba(198, 230, 255, ${(baseAlpha * 0.45).toFixed(3)})`);
        rayGrad.addColorStop(1, 'rgba(255, 236, 190, 0)');

        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(sunX, sunY);
        ctx.lineTo(
          sunX + Math.cos(angle - halfSpread) * rayLen,
          sunY + Math.sin(angle - halfSpread) * rayLen
        );
        ctx.lineTo(
          sunX + Math.cos(angle + halfSpread) * rayLen,
          sunY + Math.sin(angle + halfSpread) * rayLen
        );
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Painterly multi-puff clouds with warm golden crowns & cool atmospheric undersides
    const isSunsetWarm =
      biome.id === 'desert' ||
      biome.id === 'baghdad' ||
      biome.id === 'dubai' ||
      biome.id === 'cairo';
    const rimColor =
      biome.id === 'volcano'
        ? '#7C3626'
        : biome.id === 'tokyo'
          ? '#583A84'
          : isSunsetWarm
            ? '#FFF4CE'
            : biome.id === 'forest'
              ? '#DCE8EC'
              : biome.id === 'snow'
                ? '#FAFDFF'
                : '#FFFDF4';
    const bodyColor =
      biome.id === 'volcano'
        ? '#3A1C1B'
        : biome.id === 'tokyo'
          ? '#261E4D'
          : isSunsetWarm
            ? '#F7C691'
            : biome.id === 'forest'
              ? '#9DB5BC'
              : biome.id === 'snow'
                ? '#DCEAF7'
                : '#F2F6FC';
    const shadowColor =
      biome.id === 'volcano'
        ? '#210C0F'
        : biome.id === 'tokyo'
          ? '#121230'
          : isSunsetWarm
            ? '#A95D51'
            : biome.id === 'forest'
              ? '#607B85'
              : biome.id === 'snow'
                ? '#8BAEC9'
                : '#AEBFD6';
    const hotEdgeColor =
      biome.id === 'volcano'
        ? '#FB923C'
        : biome.id === 'tokyo'
          ? '#F472B6'
          : isSunsetWarm
            ? '#FFF9E2'
            : '#FFFFFF';
    const cloudAlphaMult =
      biome.id === 'volcano'
        ? 0.56
        : biome.id === 'tokyo'
          ? 0.48
          : biome.id === 'forest'
            ? 0.62
            : 0.84;

    ctx.save();
    for (const c of this.clouds) {
      const wrappedX = (((c.x - camX * 0.000038 - time * c.speed) % 1.4) + 1.4) % 1.4 - 0.2;
      const cx = wrappedX * width;
      const cy = c.y * height;
      const s = c.scale;

      ctx.globalAlpha = c.alpha * cloudAlphaMult;

      // Pass 1: Cool shadowed underside base for painterly volume
      ctx.fillStyle = shadowColor;
      for (const p of c.puffs) {
        ctx.beginPath();
        ctx.ellipse(cx + p.ox * s, cy + (p.oy + 6.2) * s, p.rx * 1.01 * s, p.ry * 0.88 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Pass 2: Sculpted soft cloud body
      ctx.fillStyle = bodyColor;
      for (const p of c.puffs) {
        ctx.beginPath();
        ctx.ellipse(cx + p.ox * s, cy + p.oy * s, p.rx * 0.96 * s, p.ry * 0.92 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Pass 3: Warm sunlit top crown catching the sun (skipped on low quality)
      if (quality !== 'low') {
        ctx.fillStyle = rimColor;
        for (const p of c.puffs) {
          ctx.beginPath();
          ctx.ellipse(
            cx + (p.ox + 3.2) * s,
            cy + (p.oy - p.ry * 0.26) * s,
            p.rx * 0.75 * s,
            p.ry * 0.56 * s,
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      }

      // Pass 4: Crisp hot sunlit rim crest (high quality only)
      if (quality === 'high') {
        ctx.fillStyle = hotEdgeColor;
        ctx.globalAlpha =
          c.alpha *
          (biome.id === 'forest' || biome.id === 'tokyo' || biome.id === 'volcano' ? 0.22 : 0.45);
        for (const p of c.puffs) {
          ctx.beginPath();
          ctx.ellipse(
            cx + (p.ox + 4.5) * s,
            cy + (p.oy - p.ry * 0.44) * s,
            p.rx * 0.48 * s,
            p.ry * 0.26 * s,
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      }
    }

    // Gliding distant birds drifting serenely across sunlit daytime/sunset skies (omitted in midnight Tokyo & erupting Volcano)
    if (biome.id !== 'volcano' && biome.id !== 'tokyo') {
      ctx.strokeStyle =
        biome.id === 'desert' || biome.id === 'cairo'
          ? 'rgba(84, 38, 30, 0.68)'
          : biome.id === 'forest'
            ? 'rgba(26, 48, 56, 0.58)'
            : biome.id === 'snow'
              ? 'rgba(30, 56, 86, 0.55)'
              : 'rgba(32, 56, 84, 0.64)';
      ctx.lineCap = 'round';
      for (const bird of this.birds) {
        const bx = (((bird.x - camX * 0.000018 + time * bird.speed) % 1.24) + 1.24) % 1.24 - 0.12;
        const sx = bx * width;
        const sy = (bird.y + Math.sin(time * 0.85 + bird.flapPhase) * 0.012) * height;
        // Alternating glide & soft wingbeat cycle
        const cycle = Math.sin(time * 0.7 + bird.flapPhase);
        const flap = cycle > -0.25 ? Math.sin(time * bird.flapRate + bird.flapPhase) * 5.2 : -1.5;
        const span = 11.5 * bird.scale;
        ctx.lineWidth = 2.0 * bird.scale;
        ctx.beginPath();
        ctx.moveTo(sx - span, sy + flap * bird.scale);
        ctx.quadraticCurveTo(sx - span * 0.45, sy - 4.4 * bird.scale, sx, sy);
        ctx.quadraticCurveTo(sx + span * 0.45, sy - 4.4 * bird.scale, sx + span, sy + flap * bird.scale);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawParallaxBackdrop(
    ctx: CanvasRenderingContext2D,
    biome: BiomeConfig,
    width: number,
    height: number,
    camX: number,
    time: number
  ): void {
    // Rich scenic atmospheric-perspective palette per world
    const farPeakTop =
      biome.id === 'desert'
        ? '#B05A3E'
        : biome.id === 'forest'
          ? '#4B6F7A'
          : biome.id === 'snow'
            ? '#4B6E94'
            : '#5A7EA3';
    const farPeakBase =
      biome.id === 'desert'
        ? '#E39B62'
        : biome.id === 'forest'
          ? '#7E9EA6'
          : biome.id === 'snow'
            ? '#9EC0DF'
            : '#9AB8D2';
    const farShadowColor =
      biome.id === 'desert'
        ? 'rgba(84, 34, 24, 0.28)'
        : biome.id === 'forest'
          ? 'rgba(26, 48, 56, 0.24)'
          : biome.id === 'snow'
            ? 'rgba(22, 42, 72, 0.28)'
            : 'rgba(38, 62, 92, 0.26)';
    const farSnowLit =
      biome.id === 'desert'
        ? '#FFE8C8'
        : biome.id === 'forest'
          ? '#E4F0F3'
          : '#FFFFFF';
    const farSnowShade =
      biome.id === 'desert'
        ? '#E6B298'
        : biome.id === 'forest'
          ? '#B2CDD4'
          : '#C9E1F5';

    const midPeakTop =
      biome.id === 'desert'
        ? '#92452E'
        : biome.id === 'forest'
          ? '#375A63'
          : biome.id === 'snow'
            ? '#375578'
            : '#3E657E';
    const midPeakBase =
      biome.id === 'desert'
        ? '#CA7B48'
        : biome.id === 'forest'
          ? '#587E84'
          : biome.id === 'snow'
            ? '#6D93B8'
            : '#6F95AC';
    const rimHighlight =
      biome.id === 'desert'
        ? '#FDE0A6'
        : biome.id === 'forest'
          ? '#CBE4E8'
          : biome.id === 'snow'
            ? '#F0F9FF'
            : '#EFF9FF';
    const forestHillColor =
      biome.id === 'desert'
        ? '#8B4A2B'
        : biome.id === 'forest'
          ? '#2D524E'
          : biome.id === 'snow'
            ? '#304C6B'
            : '#3A6B5C';
    const nearTreeRidgeColor = biome.nearRidge;

    // Sculpted jagged alpine mountain range generator (triangular ridged summits + snow caps + sunlit rims)
    const drawAlpineRange = (
      parallax: number,
      baseYRatio: number,
      peakSpacing: number,
      maxHeight: number,
      topColor: string,
      baseColor: string,
      seedOffset: number,
      withSnowCaps: boolean,
      rimColor: string
    ) => {
      const baseY = height * baseYRatio;
      const scroll = camX * parallax;
      const startPeak = Math.floor((scroll - peakSpacing * 2) / peakSpacing);
      const peakCount = Math.ceil((width + peakSpacing * 4) / peakSpacing);

      // Build deterministic summit + saddle vertices for sharp alpine ridgelines
      const verts: { x: number; y: number; isPeak: boolean; peakH: number }[] = [];
      for (let i = 0; i <= peakCount; i++) {
        const idx = startPeak + i;
        const h1 = hash2D(idx, seedOffset);
        const h2 = hash2D(idx, seedOffset + 17);
        const h3 = hash2D(idx, seedOffset + 31);

        // Peak summit
        const peakWorldX = (idx + 0.25 + h2 * 0.45) * peakSpacing;
        const peakH = maxHeight * (0.48 + h1 * 0.56);
        const peakScreenX = peakWorldX - scroll;
        const peakY = baseY - peakH;

        // Saddle valley before next peak
        const valleyWorldX = (idx + 0.8 + h3 * 0.28) * peakSpacing;
        const valleyH = maxHeight * (0.1 + hash2D(idx, seedOffset + 53) * 0.22);
        const valleyScreenX = valleyWorldX - scroll;
        const valleyY = baseY - valleyH;

        // Subtle mid-shoulder crag on left slope for natural alpine character
        if (verts.length > 0) {
          const prev = verts[verts.length - 1];
          const shoulderT = 0.46 + h3 * 0.14;
          const sx = prev.x + (peakScreenX - prev.x) * shoulderT;
          const sy = prev.y + (peakY - prev.y) * shoulderT - peakH * (0.04 + h2 * 0.06);
          verts.push({ x: sx, y: sy, isPeak: false, peakH: 0 });
        }

        verts.push({ x: peakScreenX, y: peakY, isPeak: true, peakH });
        verts.push({ x: valleyScreenX, y: valleyY, isPeak: false, peakH: 0 });
      }

      if (verts.length < 3) return;

      // 1. Main mountain body with vertical atmospheric fade toward horizon
      const grad = ctx.createLinearGradient(0, baseY - maxHeight, 0, baseY + 60);
      grad.addColorStop(0, topColor);
      grad.addColorStop(1, baseColor);

      ctx.beginPath();
      ctx.moveTo(verts[0].x - 40, height);
      for (let i = 0; i < verts.length; i++) {
        ctx.lineTo(verts[i].x, verts[i].y);
      }
      ctx.lineTo(verts[verts.length - 1].x + 40, height);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // 2. Sculpted shaded left faces, sunlit right facets, & draped alpine snow caps
      ctx.save();
      for (let i = 1; i < verts.length - 1; i++) {
        const v = verts[i];
        if (!v.isPeak) continue;
        const leftV = verts[i - 1];
        const rightV = verts[i + 1];
        const spineX = v.x + (rightV.x - leftV.x) * 0.04;
        const spineBottomY = baseY + 28;

        // Cool shaded left mountain face (opposite sun)
        ctx.fillStyle = farShadowColor;
        ctx.beginPath();
        ctx.moveTo(v.x, v.y);
        ctx.lineTo(leftV.x, leftV.y);
        ctx.lineTo(leftV.x, spineBottomY);
        ctx.lineTo(spineX, spineBottomY);
        ctx.closePath();
        ctx.fill();

        // Warm sunlit right slope facet catching sunlight
        ctx.fillStyle = withSnowCaps ? farSnowLit : biome.sunColor;
        ctx.globalAlpha = withSnowCaps ? 0.14 : 0.18;
        ctx.beginPath();
        ctx.moveTo(v.x, v.y);
        ctx.lineTo(rightV.x, rightV.y);
        ctx.lineTo(v.x + (rightV.x - v.x) * 0.35, v.y + (rightV.y - v.y) * 1.15);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;

        // Draped multi-faceted alpine snow cap on tall peaks
        if (withSnowCaps && v.peakH > maxHeight * 0.54) {
          const capFrac = 0.36;
          const lx = v.x + (leftV.x - v.x) * capFrac;
          const ly = v.y + (leftV.y - v.y) * capFrac;
          const rx = v.x + (rightV.x - v.x) * (capFrac * 1.12);
          const ry = v.y + (rightV.y - v.y) * (capFrac * 1.12);
          const midY = Math.max(ly, ry) - 8;

          // Left shaded snow half
          ctx.fillStyle = farSnowShade;
          ctx.globalAlpha = biome.id === 'forest' ? 0.52 : 0.82;
          ctx.beginPath();
          ctx.moveTo(v.x, v.y);
          ctx.lineTo(lx, ly);
          ctx.lineTo(v.x + (lx - v.x) * 0.42, midY - 6);
          ctx.lineTo(v.x, midY + 7);
          ctx.closePath();
          ctx.fill();

          // Right sunlit snow half
          ctx.fillStyle = farSnowLit;
          ctx.globalAlpha = biome.id === 'forest' ? 0.64 : 0.92;
          ctx.beginPath();
          ctx.moveTo(v.x, v.y);
          ctx.lineTo(rx, ry);
          ctx.lineTo(v.x + (rx - v.x) * 0.48, midY - 5);
          ctx.lineTo(v.x, midY + 7);
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      // 3. Crisp sunlit mountain ridge rim highlight tracing the entire silhouette
      ctx.strokeStyle = rimColor;
      ctx.globalAlpha = withSnowCaps ? 0.62 : 0.48;
      ctx.lineWidth = withSnowCaps ? 2.1 : 1.7;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < verts.length; i++) {
        if (i === 0) ctx.moveTo(verts[i].x, verts[i].y + 0.8);
        else ctx.lineTo(verts[i].x, verts[i].y + 0.8);
      }
      ctx.stroke();
      ctx.restore();
    };

    const mistImg = this.ensureMistCache(biome);
    const drawMistBand = (topRatio: number, heightRatio: number, alpha: number) => {
      if (!mistImg || alpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(mistImg, 0, height * topRatio, width, height * heightRatio);
      ctx.restore();
    };

    const isCustomSkylineWorld =
      biome.id === 'baghdad' ||
      biome.id === 'dubai' ||
      biome.id === 'cairo' ||
      biome.id === 'volcano' ||
      biome.id === 'tokyo';
    const isAridOrCustomWorld = biome.id === 'desert' || isCustomSkylineWorld;

    // Layer 1 & 2: Majestic alpine peaks for mountain worlds; tailored low horizon & haze for landmark worlds
    if (!isCustomSkylineWorld) {
      drawAlpineRange(
        0.04,
        0.56,
        290,
        height * 0.34,
        farPeakTop,
        farPeakBase,
        11,
        biome.id !== 'desert',
        rimHighlight
      );
      drawMistBand(0.38, 0.2, biome.fogAlpha * 0.45);

      drawAlpineRange(
        0.1,
        0.61,
        235,
        height * 0.22,
        midPeakTop,
        midPeakBase,
        37,
        biome.id === 'snow' || biome.id === 'kurdistan',
        rimHighlight
      );
      drawMistBand(0.46, 0.18, biome.fogAlpha * 0.38);
    } else {
      // Soft atmospheric horizon haze behind custom landmark skylines
      drawMistBand(0.42, 0.24, biome.fogAlpha * 0.55);
    }

    // Layer 3: Rolling misty forest hills / golden desert sand dunes / Mesopotamian plains
    const hill3BaseY = isCustomSkylineWorld ? height * 0.64 : height * 0.58;
    const step3 = 34;
    ctx.beginPath();
    ctx.moveTo(-step3, height);
    for (let sx = -step3; sx <= width + step3 * 2; sx += step3) {
      const wx = sx + camX * 0.19;
      const amp = isCustomSkylineWorld ? 14 : 34;
      const y =
        hill3BaseY -
        Math.sin(wx * 0.0038 + 0.8) * amp -
        Math.cos(wx * 0.0079 + 2.3) * (amp * 0.45);
      ctx.lineTo(sx, y);
    }
    ctx.lineTo(width + step3 * 2, height);
    ctx.closePath();
    ctx.fillStyle = isCustomSkylineWorld ? biome.farMountain : forestHillColor;
    ctx.fill();

    // Dense 3-tier distant pine silhouettes carpeting Layer 3 (skip in desert & landmark city/volcano worlds)
    if (!isAridOrCustomWorld) {
      ctx.fillStyle = mixHex(forestHillColor, biome.treeFar, 0.42);
      const tStep3 = 16;
      const startIdx3 = Math.floor((camX * 0.19 - 60) / tStep3);
      const count3 = Math.ceil((width + 120) / tStep3);
      ctx.beginPath();
      for (let i = 0; i < count3; i++) {
        const idx = startIdx3 + i;
        const frac = hash2D(idx, 19);
        if (frac < 0.12) continue;
        const wx = idx * tStep3;
        const sx = wx - camX * 0.19;
        const ry =
          hill3BaseY -
          Math.sin(wx * 0.0038 + 0.8) * 34 -
          Math.cos(wx * 0.0079 + 2.3) * 16;
        const th = 22 + frac * 34;
        const tw = th * 0.36;
        ctx.moveTo(sx, ry - th);
        ctx.lineTo(sx - tw * 0.62, ry - th * 0.52);
        ctx.lineTo(sx - tw * 0.28, ry - th * 0.52);
        ctx.lineTo(sx - tw * 0.86, ry - th * 0.2);
        ctx.lineTo(sx - tw * 0.45, ry - th * 0.2);
        ctx.lineTo(sx - tw, ry + 8);
        ctx.lineTo(sx + tw, ry + 8);
        ctx.lineTo(sx + tw * 0.45, ry - th * 0.2);
        ctx.lineTo(sx + tw * 0.86, ry - th * 0.2);
        ctx.lineTo(sx + tw * 0.28, ry - th * 0.52);
        ctx.lineTo(sx + tw * 0.62, ry - th * 0.52);
        ctx.closePath();
      }
      ctx.fill();
    }

    drawMistBand(0.5, 0.18, biome.fogAlpha * 0.4);

    // Layer 4: Near forested foothills / desert foreground dunes
    const nearBaseY = height * 0.63;
    const step4 = 32;
    ctx.beginPath();
    ctx.moveTo(-step4, height);
    for (let sx = -step4; sx <= width + step4 * 2; sx += step4) {
      const wx = sx + camX * 0.31;
      const y =
        nearBaseY -
        Math.sin(wx * 0.0048 + 2.1) * 30 -
        Math.cos(wx * 0.0094 + 0.4) * 14;
      ctx.lineTo(sx, y);
    }
    ctx.lineTo(width + step4 * 2, height);
    ctx.closePath();
    ctx.fillStyle = nearTreeRidgeColor;
    ctx.fill();

    // Dense swaying 3-tier near conifer forest canopy (skip in desert & landmark city/volcano worlds)
    if (!isAridOrCustomWorld) {
      ctx.fillStyle = biome.treeFar;
      const treeStep4 = 18;
      const startIdx4 = Math.floor((camX * 0.31 - 80) / treeStep4);
      const count4 = Math.ceil((width + 160) / treeStep4);
      ctx.beginPath();
      for (let i = 0; i < count4; i++) {
        const idx = startIdx4 + i;
        const frac = hash2D(idx, 41);
        if (frac < 0.14) continue;
        const wx = idx * treeStep4;
        const sx = wx - camX * 0.31;
        const ridgeY =
          nearBaseY -
          Math.sin(wx * 0.0048 + 2.1) * 30 -
          Math.cos(wx * 0.0094 + 0.4) * 14;
        const th = 26 + frac * 38;
        const tw = th * 0.38;
        const sway = Math.sin(time * 1.45 + idx * 0.7) * 1.8;
        ctx.moveTo(sx + sway, ridgeY - th);
        ctx.lineTo(sx - tw * 0.64 + sway * 0.5, ridgeY - th * 0.5);
        ctx.lineTo(sx - tw * 0.3 + sway * 0.4, ridgeY - th * 0.5);
        ctx.lineTo(sx - tw * 0.88 + sway * 0.25, ridgeY - th * 0.18);
        ctx.lineTo(sx - tw * 0.44 + sway * 0.2, ridgeY - th * 0.18);
        ctx.lineTo(sx - tw, ridgeY + 8);
        ctx.lineTo(sx + tw, ridgeY + 8);
        ctx.lineTo(sx + tw * 0.44 + sway * 0.2, ridgeY - th * 0.18);
        ctx.lineTo(sx + tw * 0.88 + sway * 0.25, ridgeY - th * 0.18);
        ctx.lineTo(sx + tw * 0.3 + sway * 0.4, ridgeY - th * 0.5);
        ctx.lineTo(sx + tw * 0.64 + sway * 0.5, ridgeY - th * 0.5);
        ctx.closePath();
      }
      ctx.fill();
    }

    // Baghdad iconic parallax: Sculpted Abbasid Minarets with balconies, Golden Domes with crescents, Heritage Arches & shimmering Tigris River
    if (biome.id === 'baghdad') {
      const baseHorizonY = height * 0.61;
      const tileW = 480;
      const startTile = Math.floor((camX * 0.14 - 220) / tileW);
      const tiles = Math.ceil((width + 440) / tileW);
      const drawMinaret = (mx: number, mh: number, baseW: number, isTall: boolean) => {
        const topW = baseW * 0.68;
        // Tapered brick minaret tower with warm sunlit right rim
        const towerGrad = ctx.createLinearGradient(mx - baseW * 0.5, 0, mx + baseW * 0.5, 0);
        towerGrad.addColorStop(0, '#3B1920');
        towerGrad.addColorStop(0.68, '#5C2A2E');
        towerGrad.addColorStop(1, '#B46936');
        ctx.fillStyle = towerGrad;
        ctx.beginPath();
        ctx.moveTo(mx - baseW * 0.5, baseHorizonY + 6);
        ctx.lineTo(mx - topW * 0.5, baseHorizonY - mh);
        ctx.lineTo(mx + topW * 0.5, baseHorizonY - mh);
        ctx.lineTo(mx + baseW * 0.5, baseHorizonY + 6);
        ctx.closePath();
        ctx.fill();

        // Carved balcony (Shurfa) projecting cleanly near top
        const balcY = baseHorizonY - mh * 0.78;
        const balcW = topW * 1.65;
        ctx.fillStyle = '#33141B';
        ctx.beginPath();
        ctx.roundRect(mx - balcW * 0.5, balcY, balcW, 6.5, 2);
        ctx.fill();
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(mx - balcW * 0.44, balcY + 1, balcW * 0.88, 1.8);

        // Warm glowing arched window slit
        ctx.fillStyle = 'rgba(253, 224, 71, 0.72)';
        ctx.beginPath();
        ctx.roundRect(mx - 2.2, balcY + 14, 4.4, 11, [2.2, 2.2, 0, 0]);
        ctx.fill();

        // Pointed golden crown cupola + slender crescent spire
        const capH = isTall ? 20 : 15;
        const capGrad = ctx.createLinearGradient(mx - topW * 0.5, baseHorizonY - mh - capH, mx + topW * 0.5, baseHorizonY - mh);
        capGrad.addColorStop(0, '#FEF08A');
        capGrad.addColorStop(0.55, '#F59E0B');
        capGrad.addColorStop(1, '#92400E');
        ctx.fillStyle = capGrad;
        ctx.beginPath();
        ctx.moveTo(mx - topW * 0.58, baseHorizonY - mh + 1);
        ctx.quadraticCurveTo(mx - topW * 0.62, baseHorizonY - mh - capH * 0.55, mx, baseHorizonY - mh - capH);
        ctx.quadraticCurveTo(mx + topW * 0.62, baseHorizonY - mh - capH * 0.55, mx + topW * 0.58, baseHorizonY - mh + 1);
        ctx.closePath();
        ctx.fill();

        // Crescent finial (Hilal)
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(mx, baseHorizonY - mh - capH);
        ctx.lineTo(mx, baseHorizonY - mh - capH - 8);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(mx, baseHorizonY - mh - capH - 10, 3.2, 0.35 * Math.PI, 1.85 * Math.PI);
        ctx.stroke();
      };

      for (let i = 0; i < tiles; i++) {
        const tx = (startTile + i) * tileW - camX * 0.14;

        // Low riverside heritage wall silhouette with pointed Abbasid arches
        ctx.fillStyle = '#472128';
        ctx.fillRect(tx + 18, baseHorizonY - 30, 336, 36);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.24)';
        for (let a = 0; a < 7; a++) {
          const ax = tx + 34 + a * 44;
          ctx.beginPath();
          ctx.roundRect(ax, baseHorizonY - 20, 14, 18, [7, 7, 0, 0]);
          ctx.fill();
        }

        // Tall Main Minaret & Secondary Minaret flanking the Golden Dome
        drawMinaret(tx + 76, 128, 17, true);
        drawMinaret(tx + 312, 108, 14, false);

        // Iconic Sculpted Golden Dome with drum base & sunlit crest
        ctx.fillStyle = '#4E222A';
        ctx.fillRect(tx + 132, baseHorizonY - 38, 104, 44);
        const domeGrad = ctx.createLinearGradient(tx + 136, baseHorizonY - 116, tx + 232, baseHorizonY - 34);
        domeGrad.addColorStop(0, '#FEF9C3');
        domeGrad.addColorStop(0.32, '#F59E0B');
        domeGrad.addColorStop(0.75, '#B45309');
        domeGrad.addColorStop(1, '#58241C');
        ctx.fillStyle = domeGrad;
        ctx.beginPath();
        ctx.moveTo(tx + 134, baseHorizonY - 36);
        ctx.bezierCurveTo(
          tx + 132,
          baseHorizonY - 82,
          tx + 162,
          baseHorizonY - 104,
          tx + 184,
          baseHorizonY - 118
        );
        ctx.bezierCurveTo(
          tx + 206,
          baseHorizonY - 104,
          tx + 236,
          baseHorizonY - 82,
          tx + 234,
          baseHorizonY - 36
        );
        ctx.closePath();
        ctx.fill();

        // Dome crescent spire
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(tx + 184, baseHorizonY - 118);
        ctx.lineTo(tx + 184, baseHorizonY - 130);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(tx + 184, baseHorizonY - 133, 4.2, 0.35 * Math.PI, 1.85 * Math.PI);
        ctx.stroke();
      }
      // Tigris River reflective dusk band
      const riverGrad = ctx.createLinearGradient(0, baseHorizonY - 4, 0, baseHorizonY + 36);
      riverGrad.addColorStop(0, 'rgba(72, 42, 66, 0.78)');
      riverGrad.addColorStop(0.45, 'rgba(245, 158, 11, 0.38)');
      riverGrad.addColorStop(1, 'rgba(54, 30, 44, 0.0)');
      ctx.fillStyle = riverGrad;
      ctx.fillRect(0, baseHorizonY - 4, width, 40);
      // Shimmering sun reflection ripples on Tigris
      const sunX = width * biome.sunXRatio;
      ctx.fillStyle = 'rgba(254, 240, 138, 0.48)';
      for (let r = 0; r < 6; r++) {
        const rw = 104 - r * 13 + Math.sin(time * 2.4 + r * 1.1) * 9;
        ctx.fillRect(sunX - rw * 0.5, baseHorizonY + 2.5 + r * 4.8, rw, 2.2);
      }
    }

    // Dubai iconic parallax: Burj Khalifa central spire + illuminated twilight skyscrapers
    if (biome.id === 'dubai') {
      const baseHorizonY = height * 0.62;
      const tileW = 620;
      const startTile = Math.floor((camX * 0.13 - 240) / tileW);
      const tiles = Math.ceil((width + 480) / tileW);
      for (let i = 0; i < tiles; i++) {
        const tx = (startTile + i) * tileW - camX * 0.13;
        // Side skyscrapers
        const towers = [
          { x: 24, w: 46, h: 140, tint: '#20264A' },
          { x: 84, w: 58, h: 185, tint: '#1B2142' },
          { x: 158, w: 42, h: 122, tint: '#262C52' },
          { x: 382, w: 56, h: 168, tint: '#1C2245' },
          { x: 454, w: 48, h: 136, tint: '#24294E' },
          { x: 518, w: 62, h: 194, tint: '#191E3C' },
        ];
        for (const tw of towers) {
          ctx.fillStyle = tw.tint;
          ctx.fillRect(tx + tw.x, baseHorizonY - tw.h, tw.w, tw.h + 24);
          // Warm & cyan glowing glass bands
          ctx.fillStyle = tw.x > 300 ? 'rgba(253, 224, 71, 0.32)' : 'rgba(125, 211, 252, 0.34)';
          for (let wy = baseHorizonY - tw.h + 14; wy < baseHorizonY - 12; wy += 16) {
            ctx.fillRect(tx + tw.x + 7, wy, tw.w - 14, 3);
          }
        }
        // Iconic Burj Khalifa stepped spire
        const bx = tx + 292;
        ctx.fillStyle = '#181E3B';
        ctx.beginPath();
        ctx.moveTo(bx - 36, baseHorizonY + 20);
        ctx.lineTo(bx - 22, baseHorizonY - 95);
        ctx.lineTo(bx - 12, baseHorizonY - 178);
        ctx.lineTo(bx - 4, baseHorizonY - 256);
        ctx.lineTo(bx, baseHorizonY - 294);
        ctx.lineTo(bx + 4, baseHorizonY - 256);
        ctx.lineTo(bx + 12, baseHorizonY - 178);
        ctx.lineTo(bx + 22, baseHorizonY - 95);
        ctx.lineTo(bx + 36, baseHorizonY + 20);
        ctx.closePath();
        ctx.fill();
        // Cyan glass rim highlight along spire
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bx, baseHorizonY - 294);
        ctx.lineTo(bx + 12, baseHorizonY - 178);
        ctx.lineTo(bx + 22, baseHorizonY - 95);
        ctx.stroke();
      }
    }

    // Cairo iconic parallax: Great Pyramids of Giza, Great Sphinx silhouette & shimmering Nile band
    if (biome.id === 'cairo') {
      const baseHorizonY = height * 0.62;
      const hScale = Math.min(1, height / 620);
      const tileW = 680;
      const startTile = Math.floor((camX * 0.11 - 280) / tileW);
      const tiles = Math.ceil((width + 560) / tileW);
      for (let i = 0; i < tiles; i++) {
        const tx = (startTile + i) * tileW - camX * 0.11;
        const drawPyramid = (cx: number, w: number, rawH: number) => {
          const h = rawH * hScale;
          // Shadowed left face
          const leftGrad = ctx.createLinearGradient(cx - w * 0.5, baseHorizonY - h, cx, baseHorizonY);
          leftGrad.addColorStop(0, '#9B512A');
          leftGrad.addColorStop(1, '#582917');
          ctx.fillStyle = leftGrad;
          ctx.beginPath();
          ctx.moveTo(cx, baseHorizonY - h);
          ctx.lineTo(cx - w * 0.5, baseHorizonY + 18);
          ctx.lineTo(cx + w * 0.1, baseHorizonY + 18);
          ctx.closePath();
          ctx.fill();

          // Sunlit golden right face catching Egyptian sunset
          const rightGrad = ctx.createLinearGradient(cx, baseHorizonY - h, cx + w * 0.5, baseHorizonY);
          rightGrad.addColorStop(0, '#FDE68A');
          rightGrad.addColorStop(0.45, '#D98236');
          rightGrad.addColorStop(1, '#8C431E');
          ctx.fillStyle = rightGrad;
          ctx.beginPath();
          ctx.moveTo(cx, baseHorizonY - h);
          ctx.lineTo(cx + w * 0.1, baseHorizonY + 18);
          ctx.lineTo(cx + w * 0.52, baseHorizonY + 18);
          ctx.closePath();
          ctx.fill();

          // Subtle stepped limestone courses highlight
          ctx.strokeStyle = 'rgba(255, 241, 200, 0.16)';
          ctx.lineWidth = 1.2;
          for (let c = 1; c <= 5; c++) {
            const frac = c / 6;
            const cy = baseHorizonY - h + h * frac;
            ctx.beginPath();
            ctx.moveTo(cx + w * 0.1 * frac, cy);
            ctx.lineTo(cx + w * 0.5 * frac, cy);
            ctx.stroke();
          }
        };

        // Three iconic Pyramids of Giza (Menkaure, Khafre, Khufu)
        drawPyramid(tx + 125, 165, 118);
        drawPyramid(tx + 315, 285, 212);
        drawPyramid(tx + 515, 220, 164);

        // Sculpted Sphinx silhouette resting on mid-plateau
        const sx = tx + 215;
        ctx.fillStyle = '#4B2416';
        ctx.beginPath();
        ctx.moveTo(sx - 44, baseHorizonY + 12);
        ctx.lineTo(sx - 38, baseHorizonY - 12 * hScale);
        ctx.lineTo(sx - 10, baseHorizonY - 18 * hScale);
        ctx.lineTo(sx + 6, baseHorizonY - 38 * hScale);
        ctx.lineTo(sx + 22, baseHorizonY - 40 * hScale);
        ctx.lineTo(sx + 28, baseHorizonY - 22 * hScale);
        ctx.lineTo(sx + 44, baseHorizonY - 10 * hScale);
        ctx.lineTo(sx + 48, baseHorizonY + 12);
        ctx.closePath();
        ctx.fill();
      }
      // Golden Nile Oasis reflection ribbon
      const nileGrad = ctx.createLinearGradient(0, baseHorizonY - 2, 0, baseHorizonY + 34);
      nileGrad.addColorStop(0, 'rgba(124, 52, 28, 0.56)');
      nileGrad.addColorStop(0.5, 'rgba(251, 191, 36, 0.34)');
      nileGrad.addColorStop(1, 'rgba(92, 42, 20, 0)');
      ctx.fillStyle = nileGrad;
      ctx.fillRect(0, baseHorizonY - 2, width, 36);
    }

    // Volcano iconic parallax: Erupting smoking caldera peaks, pulsing craters & glowing lava rivers
    if (biome.id === 'volcano') {
      const baseHorizonY = height * 0.63;
      const hScale = Math.min(1, height / 620);
      const tileW = 640;
      const startTile = Math.floor((camX * 0.12 - 260) / tileW);
      const tiles = Math.ceil((width + 520) / tileW);
      const pulse = 0.68 + 0.32 * Math.sin(time * 3.1);

      for (let i = 0; i < tiles; i++) {
        const tx = (startTile + i) * tileW - camX * 0.12;
        const cones = [
          { cx: tx + 160, w: 290, h: 175 * hScale, active: false },
          { cx: tx + 430, w: 390, h: 250 * hScale, active: true },
        ];
        for (const cone of cones) {
          // Rising volcanic ash plume above active caldera
          if (cone.active) {
            const smokeR = 128 * hScale;
            const smokeGrad = ctx.createRadialGradient(
              cone.cx + Math.sin(time * 0.8 + i) * 14,
              baseHorizonY - cone.h - 42 * hScale,
              10 * hScale,
              cone.cx,
              baseHorizonY - cone.h - 48 * hScale,
              smokeR
            );
            smokeGrad.addColorStop(0, `rgba(251, 146, 60, ${(0.34 * pulse).toFixed(3)})`);
            smokeGrad.addColorStop(0.45, 'rgba(56, 26, 24, 0.48)');
            smokeGrad.addColorStop(1, 'rgba(22, 9, 13, 0)');
            ctx.fillStyle = smokeGrad;
            ctx.beginPath();
            ctx.arc(cone.cx, baseHorizonY - cone.h - 44 * hScale, smokeR, 0, Math.PI * 2);
            ctx.fill();
          }

          // Jagged dark obsidian mountain body
          const bodyGrad = ctx.createLinearGradient(cone.cx, baseHorizonY - cone.h, cone.cx, baseHorizonY + 20);
          bodyGrad.addColorStop(0, '#3C181B');
          bodyGrad.addColorStop(0.55, '#251013');
          bodyGrad.addColorStop(1, '#14080B');
          ctx.fillStyle = bodyGrad;
          ctx.beginPath();
          ctx.moveTo(cone.cx - cone.w * 0.54, baseHorizonY + 24);
          ctx.lineTo(cone.cx - cone.w * 0.24, baseHorizonY - cone.h * 0.56);
          ctx.lineTo(cone.cx - cone.w * 0.11, baseHorizonY - cone.h);
          ctx.lineTo(cone.cx, baseHorizonY - cone.h + 11 * hScale);
          ctx.lineTo(cone.cx + cone.w * 0.11, baseHorizonY - cone.h);
          ctx.lineTo(cone.cx + cone.w * 0.27, baseHorizonY - cone.h * 0.52);
          ctx.lineTo(cone.cx + cone.w * 0.55, baseHorizonY + 24);
          ctx.closePath();
          ctx.fill();

          // Molten crater rim & glowing lava rivers cascading down slope
          ctx.fillStyle = `rgba(254, 215, 170, ${(0.82 * pulse).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(cone.cx, baseHorizonY - cone.h + 8 * hScale, cone.w * 0.085, 5.2 * hScale, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = `rgba(249, 115, 22, ${(0.76 * pulse).toFixed(3)})`;
          ctx.lineWidth = cone.active ? 4.2 : 2.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(cone.cx - 4, baseHorizonY - cone.h + 10 * hScale);
          ctx.quadraticCurveTo(cone.cx - 24, baseHorizonY - cone.h * 0.55, cone.cx - cone.w * 0.18, baseHorizonY + 14);
          if (cone.active) {
            ctx.moveTo(cone.cx + 5, baseHorizonY - cone.h + 11 * hScale);
            ctx.quadraticCurveTo(cone.cx + 32, baseHorizonY - cone.h * 0.45, cone.cx + cone.w * 0.15, baseHorizonY + 14);
          }
          ctx.stroke();
        }
      }
      // Glowing molten horizon valley reflection
      const magmaMist = ctx.createLinearGradient(0, baseHorizonY - 12, 0, baseHorizonY + 40);
      magmaMist.addColorStop(0, 'rgba(234, 88, 12, 0)');
      magmaMist.addColorStop(0.5, `rgba(249, 115, 22, ${(0.32 * pulse).toFixed(3)})`);
      magmaMist.addColorStop(1, 'rgba(124, 45, 18, 0)');
      ctx.fillStyle = magmaMist;
      ctx.fillRect(0, baseHorizonY - 12, width, 52);
    }

    // Tokyo Night iconic parallax: Snow-capped Mount Fuji + illuminated crimson Tokyo Tower + cyber-neon skyline
    if (biome.id === 'tokyo') {
      const baseHorizonY = height * 0.62;
      const hScale = Math.min(1, height / 620);
      // Distant majestic Mount Fuji (slow parallax so it anchors the horizon)
      const fujiTile = 920;
      const fujiStart = Math.floor((camX * 0.055 - 320) / fujiTile);
      const fujiCount = Math.ceil((width + 640) / fujiTile);
      for (let i = 0; i < fujiCount; i++) {
        const fx = (fujiStart + i) * fujiTile + 420 - camX * 0.055;
        const fw = 460;
        const fh = 225 * hScale;
        const fujiGrad = ctx.createLinearGradient(fx, baseHorizonY - fh, fx, baseHorizonY + 12);
        fujiGrad.addColorStop(0, '#312E68');
        fujiGrad.addColorStop(0.55, '#1B1D47');
        fujiGrad.addColorStop(1, '#111330');
        ctx.fillStyle = fujiGrad;
        ctx.beginPath();
        ctx.moveTo(fx - fw * 0.56, baseHorizonY + 16);
        ctx.quadraticCurveTo(fx - fw * 0.2, baseHorizonY - fh * 0.42, fx - 32, baseHorizonY - fh);
        ctx.lineTo(fx + 32, baseHorizonY - fh);
        ctx.quadraticCurveTo(fx + fw * 0.2, baseHorizonY - fh * 0.42, fx + fw * 0.56, baseHorizonY + 16);
        ctx.closePath();
        ctx.fill();

        // Moonlit pink-white snow cap on Mount Fuji
        ctx.fillStyle = 'rgba(244, 238, 255, 0.85)';
        ctx.beginPath();
        ctx.moveTo(fx - 32, baseHorizonY - fh);
        ctx.lineTo(fx + 32, baseHorizonY - fh);
        ctx.lineTo(fx + 76, baseHorizonY - fh * 0.63);
        ctx.lineTo(fx + 44, baseHorizonY - fh * 0.72);
        ctx.lineTo(fx + 18, baseHorizonY - fh * 0.6);
        ctx.lineTo(fx - 12, baseHorizonY - fh * 0.71);
        ctx.lineTo(fx - 42, baseHorizonY - fh * 0.6);
        ctx.lineTo(fx - 76, baseHorizonY - fh * 0.64);
        ctx.closePath();
        ctx.fill();
      }

      // Tokyo Neon Skyline & Crimson-White Tokyo Tower
      const tileW = 640;
      const startTile = Math.floor((camX * 0.14 - 240) / tileW);
      const tiles = Math.ceil((width + 480) / tileW);
      for (let i = 0; i < tiles; i++) {
        const tx = (startTile + i) * tileW - camX * 0.14;
        const towers = [
          { x: 18, w: 50, h: 152 * hScale, neon: '#F43F5E' },
          { x: 80, w: 62, h: 196 * hScale, neon: '#38BDF8' },
          { x: 156, w: 46, h: 128 * hScale, neon: '#A855F7' },
          { x: 388, w: 54, h: 174 * hScale, neon: '#38BDF8' },
          { x: 456, w: 66, h: 204 * hScale, neon: '#EC4899' },
          { x: 536, w: 52, h: 144 * hScale, neon: '#FBBF24' },
        ];
        for (const tw of towers) {
          ctx.fillStyle = '#0F152D';
          ctx.fillRect(tx + tw.x, baseHorizonY - tw.h, tw.w, tw.h + 24);
          // Neon rooftop sign bar
          ctx.fillStyle = tw.neon;
          ctx.fillRect(tx + tw.x + 4, baseHorizonY - tw.h - 4, tw.w - 8, 3.5);
          // Vertical cyberpunk neon edge strip
          ctx.globalAlpha = 0.72;
          ctx.fillRect(tx + tw.x + 3, baseHorizonY - tw.h + 8, 2.5, Math.max(8, tw.h - 14));
          // Illuminated office window rows
          ctx.fillStyle = 'rgba(224, 242, 254, 0.34)';
          for (let wy = baseHorizonY - tw.h + 14; wy < baseHorizonY - 12; wy += 13) {
            ctx.fillRect(tx + tw.x + 10, wy, tw.w - 18, 2.4);
          }
          ctx.globalAlpha = 1;
        }

        // Iconic Red & White Illuminated Tokyo Tower Lattice
        const kx = tx + 296;
        const kh = 264 * hScale;
        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(kx - 42, baseHorizonY + 18);
        ctx.quadraticCurveTo(kx - 16, baseHorizonY - kh * 0.45, kx - 3, baseHorizonY - kh);
        ctx.moveTo(kx + 42, baseHorizonY + 18);
        ctx.quadraticCurveTo(kx + 16, baseHorizonY - kh * 0.45, kx + 3, baseHorizonY - kh);
        ctx.stroke();

        // White observation decks & cross-beams
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(kx - 22, baseHorizonY - kh * 0.46, 44, 9 * hScale);
        ctx.fillRect(kx - 12, baseHorizonY - kh * 0.74, 24, 7 * hScale);
        ctx.fillStyle = '#FB7185';
        const spireH = 22 * hScale;
        ctx.fillRect(kx - 2, baseHorizonY - kh - spireH, 4, spireH + 2);

        // Glowing crimson tower beacon
        const beacon = 0.55 + 0.45 * Math.sin(time * 5.2 + i);
        const beaconY = baseHorizonY - kh - spireH;
        const bg = ctx.createRadialGradient(kx, beaconY, 1, kx, beaconY, 20 * hScale);
        bg.addColorStop(0, `rgba(255, 255, 255, ${beacon.toFixed(3)})`);
        bg.addColorStop(0.45, `rgba(244, 63, 94, ${(beacon * 0.72).toFixed(3)})`);
        bg.addColorStop(1, 'rgba(244, 63, 94, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(kx, beaconY, 20 * hScale, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Living Animated World Layer (flocking birds, Tokyo bullet train, Tigris shimmer, volcano embers, god rays)
    this.drawLivingWorldAnimation(ctx, biome, width, height, camX, time);

    // Stronger atmospheric separation haze directly behind the mid-ground & 2.5D road plane
    drawMistBand(0.55, 0.24, Math.min(0.68, biome.fogAlpha * 0.56 + 0.14));
  }

  private drawLivingWorldAnimation(
    ctx: CanvasRenderingContext2D,
    biome: BiomeConfig,
    width: number,
    height: number,
    camX: number,
    time: number
  ): void {
    ctx.save();
    const horizonY = height * 0.62;

    // 1. Slanted Anime Sunbeams / God Rays for sunlit & golden-hour worlds
    if (
      biome.id === 'highlands' ||
      biome.id === 'baghdad' ||
      biome.id === 'desert' ||
      biome.id === 'kurdistan' ||
      biome.id === 'cairo' ||
      biome.id === 'dubai'
    ) {
      const sunX = width * biome.sunXRatio;
      const sunY = height * biome.sunYRatio;
      ctx.fillStyle = biome.sunColor;
      for (let i = 0; i < 3; i++) {
        const sway = Math.sin(time * 0.45 + i * 2.1) * 18;
        const spread = -width * 0.28 + i * width * 0.16 + sway;
        ctx.globalAlpha = 0.045 + 0.02 * Math.sin(time * 0.9 + i);
        ctx.beginPath();
        ctx.moveTo(sunX - 18, sunY);
        ctx.lineTo(sunX + 18, sunY);
        ctx.lineTo(sunX + spread + 95, horizonY + 35);
        ctx.lineTo(sunX + spread - 35, horizonY + 35);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // 2. Animated Flocking Birds soaring across sky in outdoor daytime/sunset worlds
    if (
      biome.id === 'highlands' ||
      biome.id === 'baghdad' ||
      biome.id === 'kurdistan' ||
      biome.id === 'desert' ||
      biome.id === 'cairo' ||
      biome.id === 'forest'
    ) {
      const span = width + 240;
      const birdColor =
        biome.id === 'baghdad' || biome.id === 'cairo' || biome.id === 'desert'
          ? 'rgba(42, 18, 22, 0.72)'
          : 'rgba(20, 35, 48, 0.65)';
      ctx.strokeStyle = birdColor;
      ctx.lineWidth = 1.7;
      ctx.lineCap = 'round';
      for (let b = 0; b < 6; b++) {
        const bx = (((b * 185 + time * (26 + (b % 3) * 8) - camX * 0.045) % span) + span) % span - 120;
        const by = height * (0.14 + (b % 3) * 0.065) + Math.sin(time * 1.8 + b * 1.9) * 7;
        const wing = Math.sin(time * 7.8 + b * 1.5) * 4.2;
        const s = 5.5 + (b % 2) * 2.2;
        ctx.beginPath();
        ctx.moveTo(bx - s, by + wing);
        ctx.quadraticCurveTo(bx - s * 0.45, by - 3.2 - wing * 0.25, bx, by);
        ctx.quadraticCurveTo(bx + s * 0.45, by - 3.2 - wing * 0.25, bx + s, by + wing);
        ctx.stroke();
      }
    }

    // 3. Baghdad Live Golden Tigris River Shimmering Ripples
    if (biome.id === 'baghdad') {
      const riverY = horizonY - 2;
      ctx.fillStyle = '#FDE68A';
      for (let r = 0; r < 14; r++) {
        const rx = (((r * 92 - camX * 0.14 + Math.sin(time * 1.3 + r) * 14) % (width + 120)) + (width + 120)) % (width + 120) - 60;
        const ry = riverY + (r % 3) * 5.2;
        const rw = 16 + ((r * 13) % 24) + Math.sin(time * 3.8 + r) * 6;
        ctx.globalAlpha = 0.22 + 0.34 * Math.abs(Math.sin(time * 2.6 + r * 0.9));
        ctx.fillRect(rx, ry, rw, 1.8);
      }
      ctx.globalAlpha = 1;
    }

    // 4. Tokyo Elevated Shinkansen Bullet Train with glowing neon windows & light streak!
    if (biome.id === 'tokyo') {
      const trackY = horizonY - 6;
      // Sleek elevated viaduct rail bar
      ctx.fillStyle = '#090D1F';
      ctx.fillRect(0, trackY + 7, width, 5);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.fillRect(0, trackY + 7, width, 1.2);

      const cycle = width + 520;
      const trainX = ((time * 245) % cycle) - 280;
      const trainW = 210;

      // Trailing neon red tail-light streak
      ctx.fillStyle = 'rgba(244, 63, 94, 0.35)';
      ctx.fillRect(trainX - 85, trackY + 2, 85, 3);

      // Streamlined white-silver Shinkansen body
      ctx.fillStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(trainX, trackY + 7);
      ctx.lineTo(trainX, trackY - 1);
      ctx.lineTo(trainX + trainW - 20, trackY - 1);
      ctx.quadraticCurveTo(trainX + trainW, trackY + 1, trainX + trainW + 10, trackY + 7);
      ctx.closePath();
      ctx.fill();

      // Iconic blue-cyan speed stripe + glowing cabin windows
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(trainX + 2, trackY + 4, trainW - 8, 1.8);
      ctx.fillStyle = '#FEF08A';
      for (let wx = 8; wx < trainW - 28; wx += 14) {
        ctx.fillRect(trainX + wx, trackY + 0.5, 8, 2.5);
      }

      // Bright headlight cone sweeping ahead of the bullet train
      ctx.fillStyle = 'rgba(224, 242, 254, 0.22)';
      ctx.beginPath();
      ctx.moveTo(trainX + trainW + 8, trackY + 4);
      ctx.lineTo(trainX + trainW + 95, trackY - 4);
      ctx.lineTo(trainX + trainW + 95, trackY + 12);
      ctx.closePath();
      ctx.fill();
    }

    // 5. Dubai Twilight Sweeping Searchlights + Distant Blinking Jet
    if (biome.id === 'dubai') {
      const beams = [width * 0.26, width * 0.72];
      for (let i = 0; i < beams.length; i++) {
        const bx = beams[i];
        const ang = Math.sin(time * 0.75 + i * 2.2) * 0.36;
        ctx.save();
        ctx.translate(bx, horizonY + 10);
        ctx.rotate(ang);
        ctx.fillStyle = i === 0 ? 'rgba(56, 189, 248, 0.08)' : 'rgba(251, 191, 36, 0.08)';
        ctx.beginPath();
        ctx.moveTo(-6, 0);
        ctx.lineTo(6, 0);
        ctx.lineTo(36, -height * 0.65);
        ctx.lineTo(-36, -height * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // 6. Volcano Rising Glowing Magma Embers drifting across dark sky
    if (biome.id === 'volcano') {
      for (let e = 0; e < 18; e++) {
        const ex = (((e * 73 + Math.sin(time * 1.4 + e) * 28 - camX * 0.08) % (width + 60)) + (width + 60)) % (width + 60) - 30;
        const ey = horizonY + 25 - (((time * (28 + (e % 4) * 10) + e * 39) % (horizonY + 40)));
        const pulse = 0.45 + 0.55 * Math.sin(time * 6 + e * 1.7);
        ctx.globalAlpha = pulse * 0.82;
        ctx.fillStyle = e % 3 === 0 ? '#FEF08A' : '#FB923C';
        ctx.beginPath();
        ctx.arc(ex, ey, 1.5 + (e % 3) * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // 7. Snow Peaks Shimmering Polar Aurora Ribbon
    if (biome.id === 'snow') {
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.16)';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let sx = 0; sx <= width; sx += 48) {
        const sy = height * 0.18 + Math.sin(sx * 0.008 + time * 0.7) * 18 + Math.cos(sx * 0.015 - time * 0.5) * 9;
        if (sx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 6;
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawRoadsideProps(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    biome: BiomeConfig,
    minX: number,
    maxX: number,
    time: number
  ): void {
    const props = sim.terrain.props;
    // Soften mid-ground prop colors subtly toward horizon haze for clear 2.5D plane separation
    const fogBlend = biome.id === 'forest' ? 0.22 : biome.id === 'desert' ? 0.16 : 0.14;
    const midTreeNear = mixHex(biome.treeNear, biome.fogColor, fogBlend);
    const midGrassShadow = mixHex(biome.grassShadow, biome.fogColor, fogBlend);
    const midGrassTop = mixHex(biome.grassTop, biome.fogColor, fogBlend * 0.85);
    const midGrassHighlight = mixHex(biome.grassHighlight, biome.fogColor, fogBlend * 0.7);
    const midRockColor = mixHex(biome.rockColor, biome.fogColor, fogBlend);
    const sunlitPineEdge = mixHex(
      biome.id === 'desert'
        ? '#6D4838'
        : biome.id === 'forest'
          ? '#3E7B5A'
          : biome.id === 'snow'
            ? '#CFE7F7'
            : '#4E8C44',
      biome.fogColor,
      fogBlend * 0.75
    );

    // Seat roadside props cleanly behind the deeper 2.5D driving plane on the far road verge
    const farVergeYOffset = -23;

    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (p.x < minX - 90) continue;
      if (p.x > maxX + 90) break;
      if (sim.terrain.getBridgeAt(p.x)) continue;

      const y = sim.terrain.getGroundHeight(p.x) + farVergeYOffset;
      const sway = Math.sin(time * 1.7 + p.seed * 12) * 2.6;

      if (p.type === 'pine') {
        // Varied pine heights and rich evergreen shades per tree seed
        const heightMod = 0.82 + p.seed * 0.46;
        const h = 72 * p.scale * heightMod;
        const w = 26 * p.scale * (0.88 + (1 - p.seed) * 0.24);
        const shadeBase =
          p.seed > 0.66
            ? mixHex(midTreeNear, '#0F291E', 0.26)
            : p.seed < 0.33
            ? mixHex(midTreeNear, midGrassShadow, 0.38)
            : midTreeNear;
        const shadeTop =
          p.seed > 0.66
            ? mixHex(midGrassShadow, '#1E4D32', 0.28)
            : midGrassShadow;

        // Directional ground shadow cast onto far road verge
        ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
        ctx.beginPath();
        ctx.ellipse(p.x - 5 * p.scale, y + 3, w * 0.82, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Bark trunk with sunlit right edge
        ctx.fillStyle = mixHex('#3B261A', biome.fogColor, fogBlend * 0.6);
        ctx.fillRect(p.x - 4.5 * p.scale, y - h * 0.34, 9 * p.scale, h * 0.42);
        ctx.fillStyle = mixHex('#5A3D2B', biome.fogColor, fogBlend * 0.6);
        ctx.fillRect(p.x + 0.5 * p.scale, y - h * 0.34, 3.5 * p.scale, h * 0.4);

        // 4 lush layered conifer boughs with sunlit right-hand edge!
        for (let tier = 0; tier < 4; tier++) {
          const ty = y - h * (0.24 + tier * 0.2);
          const tw = w * (1.06 - tier * 0.19);
          const th = h * 0.35;
          const tipX = p.x + sway * (tier + 1) * 0.32;
          const tipY = ty - th;

          // Shadowed full tier silhouette
          ctx.fillStyle = tier >= 2 ? shadeTop : shadeBase;
          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(p.x - tw, ty + 5);
          ctx.quadraticCurveTo(p.x, ty + 1, p.x + tw, ty + 5);
          ctx.closePath();
          ctx.fill();

          // Sunlit right edge highlight facing sun
          ctx.fillStyle = sunlitPineEdge;
          ctx.globalAlpha = 0.62;
          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(p.x + tw * 0.12, ty + 3);
          ctx.lineTo(p.x + tw, ty + 5);
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      } else if (p.type === 'bush') {
        const r = 13.5 * p.scale;
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.beginPath();
        ctx.ellipse(p.x - 3, y + 2.5, r * 1.45, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = midGrassShadow;
        ctx.beginPath();
        ctx.arc(p.x - r * 0.72, y - r * 0.32, r * 0.74, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.x + r * 0.72, y - r * 0.28, r * 0.7, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = midGrassTop;
        ctx.beginPath();
        ctx.arc(p.x, y - r * 0.62, r * 0.94, 0, Math.PI * 2);
        ctx.fill();

        // Sunlit berry/leaf highlight on upper right
        ctx.fillStyle = midGrassHighlight;
        ctx.beginPath();
        ctx.arc(p.x + r * 0.25, y - r * 0.85, r * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'rock') {
        const rw = 18.5 * p.scale;
        const rh = 12.5 * p.scale;

        ctx.fillStyle = 'rgba(0,0,0,0.2)';
        ctx.beginPath();
        ctx.ellipse(p.x - 3, y + 4.5, rw * 1.05, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        // Faceted granite boulder
        ctx.fillStyle = midRockColor;
        ctx.strokeStyle = 'rgba(0,0,0,0.34)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(p.x - rw, y + 5);
        ctx.lineTo(p.x - rw * 0.68, y - rh * 0.82);
        ctx.lineTo(p.x - rw * 0.08, y - rh * 1.08);
        ctx.lineTo(p.x + rw * 0.62, y - rh * 0.66);
        ctx.lineTo(p.x + rw, y + 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Sunlit right stone plane
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.beginPath();
        ctx.moveTo(p.x - rw * 0.08, y - rh * 1.08);
        ctx.lineTo(p.x + rw * 0.62, y - rh * 0.66);
        ctx.lineTo(p.x + rw, y + 5);
        ctx.lineTo(p.x + rw * 0.1, y + 4);
        ctx.closePath();
        ctx.fill();

        // Draped lush moss patch on top of boulder
        ctx.fillStyle = midGrassTop;
        ctx.beginPath();
        ctx.moveTo(p.x - rw * 0.64, y - rh * 0.72);
        ctx.quadraticCurveTo(p.x - rw * 0.1, y - rh * 1.18, p.x + rw * 0.56, y - rh * 0.66);
        ctx.quadraticCurveTo(p.x + rw * 0.1, y - rh * 0.46, p.x - rw * 0.64, y - rh * 0.72);
        ctx.fill();
        ctx.fillStyle = midGrassHighlight;
        ctx.beginPath();
        ctx.ellipse(p.x + rw * 0.06, y - rh * 0.86, rw * 0.3, rh * 0.14, 0.1, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'chevron') {
        // Jump ramp wooden warning post seated on far road verge
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.ellipse(p.x - 2, y + 3, 12, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4A3425';
        ctx.fillRect(p.x - 3.5, y - 48, 7, 52);
        ctx.fillStyle = '#FACC15';
        ctx.strokeStyle = '#18181B';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(p.x - 17, y - 64, 34, 24, 4);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#18181B';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p.x - 7, y - 58);
        ctx.lineTo(p.x + 1, y - 52);
        ctx.lineTo(p.x - 7, y - 46);
        ctx.moveTo(p.x + 2, y - 58);
        ctx.lineTo(p.x + 10, y - 52);
        ctx.lineTo(p.x + 2, y - 46);
        ctx.stroke();
      } else if (p.type === 'cactus') {
        // Sculpted desert saguaro cactus with sunlit ribs & arms
        const ch = (48 + p.seed * 26) * p.scale;
        const cw = 11 * p.scale;
        const cactusDark = mixHex('#2E6B3E', biome.fogColor, fogBlend * 0.6);
        const cactusLit = mixHex('#4FA35A', biome.fogColor, fogBlend * 0.5);

        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.ellipse(p.x - 4 * p.scale, y + 3, cw * 1.4, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Left & right cactus arms
        ctx.strokeStyle = cactusDark;
        ctx.lineWidth = cw * 0.78;
        ctx.beginPath();
        ctx.moveTo(p.x - cw * 0.2, y - ch * 0.45);
        ctx.lineTo(p.x - cw * 1.65, y - ch * 0.45);
        ctx.lineTo(p.x - cw * 1.65, y - ch * (0.7 + p.seed * 0.12));
        if (p.seed > 0.25) {
          ctx.moveTo(p.x + cw * 0.2, y - ch * 0.56);
          ctx.lineTo(p.x + cw * 1.55, y - ch * 0.56);
          ctx.lineTo(p.x + cw * 1.55, y - ch * (0.82 - p.seed * 0.08));
        }
        ctx.stroke();

        // Main trunk
        ctx.fillStyle = cactusDark;
        ctx.beginPath();
        ctx.roundRect(p.x - cw * 0.55, y - ch, cw * 1.1, ch + 4, cw * 0.55);
        ctx.fill();

        // Sunlit right rib highlight
        ctx.fillStyle = cactusLit;
        ctx.beginPath();
        ctx.roundRect(p.x + cw * 0.04, y - ch + 2, cw * 0.42, ch, cw * 0.25);
        ctx.fill();

        // Optional desert blossom on cactus tip
        if (p.seed > 0.55) {
          ctx.fillStyle = '#FB7185';
          ctx.beginPath();
          ctx.arc(p.x, y - ch - 2, 3.2 * p.scale, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (p.type === 'flower') {
        const fx = p.x + sway * 0.35;
        const fy = y - 12 * p.scale;
        ctx.strokeStyle = midGrassShadow;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x, y + 2);
        ctx.quadraticCurveTo(p.x + sway * 0.15, y - 6 * p.scale, fx, fy);
        ctx.stroke();

        // Petals + center
        ctx.fillStyle =
          p.seed > 0.65
            ? '#FB7185'
            : biome.id === 'desert'
              ? '#FBBF24'
              : p.seed > 0.32
                ? '#FEF08A'
                : '#F8FAFC';
        ctx.beginPath();
        ctx.arc(fx, fy, 3.4 * p.scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#D97706';
        ctx.beginPath();
        ctx.arc(fx, fy, 1.4 * p.scale, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'palm') {
        // Tall curved Arabian date palm with swaying fronds
        const h = 76 * p.scale;
        const lean = (p.seed - 0.5) * 26 + sway * 0.5;
        const topX = p.x + lean;
        const topY = y - h;
        ctx.strokeStyle = '#5C3A21';
        ctx.lineWidth = 7.5 * p.scale;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, y + 6);
        ctx.quadraticCurveTo(p.x + lean * 0.42, y - h * 0.52, topX, topY);
        ctx.stroke();

        ctx.strokeStyle = '#8B5A2B';
        ctx.lineWidth = 2.4 * p.scale;
        ctx.beginPath();
        ctx.moveTo(p.x - 1.5, y + 4);
        ctx.quadraticCurveTo(p.x + lean * 0.42 - 1.5, y - h * 0.52, topX - 1, topY);
        ctx.stroke();

        // 6 graceful fronds
        const frondAngles = [-2.55, -2.1, -1.65, -0.55, -0.15, 0.3];
        for (let f = 0; f < frondAngles.length; f++) {
          const ang = frondAngles[f] + Math.sin(time * 2 + p.seed * 6 + f) * 0.06;
          const len = (28 + (f % 2) * 8) * p.scale;
          const ex = topX + Math.cos(ang) * len;
          const ey = topY + Math.sin(ang) * len + 12 * p.scale;
          ctx.strokeStyle = f % 2 === 0 ? '#2D6A36' : '#3E8E41';
          ctx.lineWidth = 4.2 * p.scale;
          ctx.beginPath();
          ctx.moveTo(topX, topY);
          ctx.quadraticCurveTo(
            topX + Math.cos(ang) * len * 0.55,
            topY + Math.sin(ang) * len * 0.4 - 7 * p.scale,
            ex,
            ey
          );
          ctx.stroke();
        }
      } else if (p.type === 'lamp') {
        // Modern Dubai amber or Tokyo neon cyan/magenta curved LED streetlamp
        const h = 84 * p.scale;
        const isTokyo = biome.id === 'tokyo';
        ctx.strokeStyle = isTokyo ? '#334155' : '#64748B';
        ctx.lineWidth = 4.2 * p.scale;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, y + 4);
        ctx.lineTo(p.x, y - h * 0.86);
        ctx.quadraticCurveTo(p.x, y - h, p.x + 18 * p.scale, y - h);
        ctx.stroke();

        const lx = p.x + 18 * p.scale;
        const ly = y - h;
        const glow = ctx.createRadialGradient(lx, ly + 4, 2, lx, ly + 10, 34 * p.scale);
        if (isTokyo) {
          const isPink = p.seed > 0.5;
          glow.addColorStop(0, isPink ? 'rgba(244, 114, 182, 0.84)' : 'rgba(56, 189, 248, 0.84)');
          glow.addColorStop(0.5, isPink ? 'rgba(236, 72, 153, 0.28)' : 'rgba(14, 165, 233, 0.28)');
          glow.addColorStop(1, 'rgba(14, 165, 233, 0)');
        } else {
          glow.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
          glow.addColorStop(0.5, 'rgba(245, 158, 11, 0.22)');
          glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
        }
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lx, ly + 8, 34 * p.scale, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isTokyo ? '#F0F9FF' : '#FEF9C3';
        ctx.beginPath();
        ctx.roundRect(lx - 7 * p.scale, ly - 2.5, 14 * p.scale, 5, 2.5);
        ctx.fill();
      } else if (p.type === 'arch') {
        // Heritage Baghdad / Cairo sandstone archway silhouette beside the road
        const w = 48 * p.scale;
        const h = 62 * p.scale;
        ctx.fillStyle = '#9C6843';
        ctx.strokeStyle = '#4B2D19';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x - w * 0.5, y + 6);
        ctx.lineTo(p.x - w * 0.5, y - h);
        ctx.lineTo(p.x + w * 0.5, y - h);
        ctx.lineTo(p.x + w * 0.5, y + 6);
        ctx.lineTo(p.x + w * 0.28, y + 6);
        ctx.lineTo(p.x + w * 0.28, y - h * 0.48);
        ctx.quadraticCurveTo(p.x, y - h * 0.88, p.x - w * 0.28, y - h * 0.48);
        ctx.lineTo(p.x - w * 0.28, y + 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Warm ochre top cornice band
        ctx.fillStyle = '#D99B43';
        ctx.fillRect(p.x - w * 0.54, y - h - 5, w * 1.08, 6);
      } else if (p.type === 'obelisk') {
        // Ancient Egyptian Granite Obelisk with golden pyramidion cap
        const h = 82 * p.scale;
        const baseW = 18 * p.scale;
        const topW = 10 * p.scale;

        ctx.fillStyle = 'rgba(0,0,0,0.24)';
        ctx.beginPath();
        ctx.ellipse(p.x - 5 * p.scale, y + 4, baseW * 0.95, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        // Pedestal
        ctx.fillStyle = '#7C4B2A';
        ctx.fillRect(p.x - baseW * 0.78, y - 8 * p.scale, baseW * 1.56, 12 * p.scale);

        // Tapered shaft (shaded left + sunlit right)
        ctx.fillStyle = '#9C6639';
        ctx.beginPath();
        ctx.moveTo(p.x - baseW * 0.5, y - 6 * p.scale);
        ctx.lineTo(p.x - topW * 0.5, y - h * 0.86);
        ctx.lineTo(p.x, y - h * 0.86);
        ctx.lineTo(p.x, y - 6 * p.scale);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#D49A5E';
        ctx.beginPath();
        ctx.moveTo(p.x, y - 6 * p.scale);
        ctx.lineTo(p.x, y - h * 0.86);
        ctx.lineTo(p.x + topW * 0.5, y - h * 0.86);
        ctx.lineTo(p.x + baseW * 0.5, y - 6 * p.scale);
        ctx.closePath();
        ctx.fill();

        // Gilded pyramidion cap catching sunset light
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.moveTo(p.x - topW * 0.5, y - h * 0.86);
        ctx.lineTo(p.x, y - h);
        ctx.lineTo(p.x + topW * 0.5, y - h * 0.86);
        ctx.closePath();
        ctx.fill();

        // Subtle engraved hieroglyph gold lines
        ctx.fillStyle = 'rgba(254, 240, 138, 0.55)';
        for (let r = 0; r < 4; r++) {
          ctx.fillRect(p.x - 2.2 * p.scale, y - h * (0.28 + r * 0.14), 4.4 * p.scale, 2.2 * p.scale);
        }
      } else if (p.type === 'lava_vent') {
        // Jagged volcanic basalt fumarole with pulsing glowing magma core
        const w = 34 * p.scale;
        const h = 36 * p.scale;
        const glowPulse = 0.65 + 0.35 * Math.sin(time * 4.5 + p.seed * 12);

        const magmaHalo = ctx.createRadialGradient(p.x, y - h * 0.72, 2, p.x, y - h * 0.72, 34 * p.scale);
        magmaHalo.addColorStop(0, `rgba(254, 215, 170, ${(0.75 * glowPulse).toFixed(3)})`);
        magmaHalo.addColorStop(0.45, `rgba(249, 115, 22, ${(0.42 * glowPulse).toFixed(3)})`);
        magmaHalo.addColorStop(1, 'rgba(234, 88, 12, 0)');
        ctx.fillStyle = magmaHalo;
        ctx.beginPath();
        ctx.arc(p.x, y - h * 0.72, 34 * p.scale, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#241B1E';
        ctx.beginPath();
        ctx.moveTo(p.x - w * 0.55, y + 6);
        ctx.lineTo(p.x - w * 0.34, y - h * 0.78);
        ctx.lineTo(p.x - w * 0.16, y - h);
        ctx.lineTo(p.x + w * 0.16, y - h);
        ctx.lineTo(p.x + w * 0.38, y - h * 0.72);
        ctx.lineTo(p.x + w * 0.58, y + 6);
        ctx.closePath();
        ctx.fill();

        // Glowing molten vent crack
        ctx.fillStyle = '#F97316';
        ctx.beginPath();
        ctx.ellipse(p.x, y - h + 2, w * 0.17, 3.6 * p.scale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.ellipse(p.x, y - h + 2, w * 0.09, 2.0 * p.scale, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'torii') {
        // Iconic Crimson Japanese Torii Gate with glowing warm paper lantern
        const w = 54 * p.scale;
        const h = 68 * p.scale;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.beginPath();
        ctx.ellipse(p.x, y + 4, w * 0.52, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        // Vermilion pillars + lower tie beam (nuki)
        ctx.fillStyle = '#DC2626';
        ctx.fillRect(p.x - w * 0.34, y - h * 0.86, 6.2 * p.scale, h * 0.92);
        ctx.fillRect(p.x + w * 0.34 - 6.2 * p.scale, y - h * 0.86, 6.2 * p.scale, h * 0.92);
        ctx.fillRect(p.x - w * 0.44, y - h * 0.68, w * 0.88, 5.5 * p.scale);
        ctx.fillRect(p.x - w * 0.5, y - h * 0.88, w, 6.5 * p.scale);

        // Dark curved top kasagi beam
        ctx.fillStyle = '#1E1B2E';
        ctx.beginPath();
        ctx.moveTo(p.x - w * 0.58, y - h * 0.94);
        ctx.quadraticCurveTo(p.x, y - h * 0.86, p.x + w * 0.58, y - h * 0.94);
        ctx.lineTo(p.x + w * 0.54, y - h * 0.86);
        ctx.quadraticCurveTo(p.x, y - h * 0.8, p.x - w * 0.54, y - h * 0.86);
        ctx.closePath();
        ctx.fill();

        // Warm glowing chochin lantern hanging in center
        const lanY = y - h * 0.54;
        const lanGlow = ctx.createRadialGradient(p.x, lanY, 1, p.x, lanY, 16 * p.scale);
        lanGlow.addColorStop(0, 'rgba(254, 240, 138, 0.85)');
        lanGlow.addColorStop(0.55, 'rgba(244, 63, 94, 0.28)');
        lanGlow.addColorStop(1, 'rgba(244, 63, 94, 0)');
        ctx.fillStyle = lanGlow;
        ctx.beginPath();
        ctx.arc(p.x, lanY, 16 * p.scale, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.ellipse(p.x, lanY, 3.8 * p.scale, 5.2 * p.scale, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawBridges(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    minX: number,
    maxX: number
  ): void {
    // 2.5D extrusion vector pointing into the far-side depth plane
    const depthX = -10;
    const depthY = -14;

    for (let i = 0; i < sim.terrain.bridges.length; i++) {
      const b: BridgeSpan = sim.terrain.bridges[i];
      if (b.endX < minX - 40 || b.startX > maxX + 40) continue;

      const span = b.endX - b.startX;
      const pilings = Math.max(4, Math.round(span / 85));
      const postCount = Math.max(5, Math.floor(span / 46));

      // 1. Far-side (background) trestle pilings & darkened guardrail offset into 2.5D depth
      for (let p = 1; p < pilings; p++) {
        const px = b.startX + (span * p) / pilings + depthX;
        const deckY = sim.terrain.getSurfaceHeight(b.startX + (span * p) / pilings) + depthY;
        const groundY = sim.terrain.getGroundHeight(b.startX + (span * p) / pilings) + 18;

        ctx.strokeStyle = '#29170D';
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.moveTo(px - 4, deckY + 8);
        ctx.lineTo(px - 9, groundY);
        ctx.moveTo(px + 4, deckY + 8);
        ctx.lineTo(px + 9, groundY);
        ctx.stroke();

        // Diagonal cross-tie linking far piling to near piling
        ctx.strokeStyle = '#331D10';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(px + 3, deckY + 26);
        ctx.lineTo(px - depthX - 5, deckY - depthY + 46);
        ctx.stroke();
      }

      // Far-side shadowed rope guardrail & timber fence posts
      ctx.strokeStyle = '#6B4E35';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let k = 0; k <= postCount; k++) {
        const px = b.startX + (span * k) / postCount + depthX;
        const py = sim.terrain.getSurfaceHeight(b.startX + (span * k) / postCount) + depthY - 24;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      for (let k = 0; k <= postCount; k++) {
        const rx = b.startX + (span * k) / postCount;
        const px = rx + depthX;
        const py = sim.terrain.getSurfaceHeight(rx) + depthY;
        ctx.fillStyle = '#3B2314';
        ctx.fillRect(px - 3, py - 28, 6, 30);
      }

      // 2. Near-side ravine support timber trestle pilings, angled knee-braces & cross-bracing
      for (let p = 1; p < pilings; p++) {
        const px = b.startX + (span * p) / pilings;
        const deckY = sim.terrain.getSurfaceHeight(px);
        const groundY = sim.terrain.getGroundHeight(px) + 22;

        // Angled knee-brace support planks bracing the underside of the deck!
        ctx.strokeStyle = '#5E3B23';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(px - 6, deckY + 36);
        ctx.lineTo(px - 24, deckY + 13);
        ctx.moveTo(px + 6, deckY + 36);
        ctx.lineTo(px + 24, deckY + 13);
        ctx.stroke();

        // Cross braces
        ctx.strokeStyle = '#4B2D1B';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(px - 7, deckY + 18);
        ctx.lineTo(px + 10, Math.min(groundY - 12, deckY + 68));
        ctx.moveTo(px + 7, deckY + 18);
        ctx.lineTo(px - 10, Math.min(groundY - 12, deckY + 68));
        ctx.stroke();

        // Main twin pilings
        ctx.strokeStyle = '#3B2214';
        ctx.lineWidth = 7.5;
        ctx.beginPath();
        ctx.moveTo(px - 5, deckY + 8);
        ctx.lineTo(px - 11, groundY);
        ctx.moveTo(px + 5, deckY + 8);
        ctx.lineTo(px + 11, groundY);
        ctx.stroke();

        // Sunlit right bevel on timber post
        ctx.strokeStyle = '#7C5135';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px + 7.5, deckY + 10);
        ctx.lineTo(px + 13.5, groundY - 4);
        ctx.stroke();
      }

      // Bridge abutment stone anchors at both ends (3D bevelled block)
      for (const endX of [b.startX, b.endX]) {
        const ey = sim.terrain.getSurfaceHeight(endX);
        // Far abutment top face
        ctx.fillStyle = '#78716C';
        ctx.beginPath();
        ctx.moveTo(endX - 10, ey - 2);
        ctx.lineTo(endX - 10 + depthX, ey - 2 + depthY);
        ctx.lineTo(endX + 10 + depthX, ey - 2 + depthY);
        ctx.lineTo(endX + 10, ey - 2);
        ctx.closePath();
        ctx.fill();

        // Front stone face
        ctx.fillStyle = '#57534E';
        ctx.strokeStyle = '#292524';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(endX - 10, ey - 2, 20, 24, 3);
        ctx.fill();
        ctx.stroke();
      }

      // 3. Underside shadow soffit + heavy longitudinal support girder underneath deck
      ctx.strokeStyle = '#2B180D';
      ctx.lineWidth = 9;
      ctx.beginPath();
      for (let x = b.startX; x <= b.endX; x += 20) {
        const y = sim.terrain.getSurfaceHeight(x) + 15;
        if (x === b.startX) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.strokeStyle = '#54341F';
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let x = b.startX; x <= b.endX; x += 20) {
        const y = sim.terrain.getSurfaceHeight(x) + 13;
        if (x === b.startX) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // 4. 2.5D Extruded Wooden Planks: angled wide road top-surface + thick dark front fascia
      const plankW = 17;
      let plankIdx = 0;
      for (let x = b.startX; x < b.endX; x += plankW) {
        const x2 = Math.min(b.endX, x + plankW - 2.2);
        const y1 = sim.terrain.getSurfaceHeight(x);
        const y2 = sim.terrain.getSurfaceHeight(x2);

        // Angled 2.5D top plank driving deck (receding back-left along depthX/depthY)
        ctx.fillStyle = plankIdx % 2 === 0 ? '#AE764A' : '#9C653D';
        ctx.strokeStyle = '#4A2C19';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, y1);
        ctx.lineTo(x + depthX, y1 + depthY);
        ctx.lineTo(x2 + depthX, y2 + depthY);
        ctx.lineTo(x2, y2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Subtle tire-wear track darkening across bridge deck center
        ctx.fillStyle = 'rgba(42, 22, 10, 0.16)';
        ctx.beginPath();
        ctx.moveTo(x + depthX * 0.25, y1 + depthY * 0.25);
        ctx.lineTo(x + depthX * 0.68, y1 + depthY * 0.68);
        ctx.lineTo(x2 + depthX * 0.68, y2 + depthY * 0.68);
        ctx.lineTo(x2 + depthX * 0.25, y2 + depthY * 0.25);
        ctx.closePath();
        ctx.fill();

        // Visible thick front fascia / side edge of plank (darker depth shading)
        ctx.fillStyle = plankIdx % 2 === 0 ? '#784A2B' : '#683E23';
        ctx.strokeStyle = '#331D10';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x2, y2 + 13);
        ctx.lineTo(x, y1 + 13);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Crisp sunlit front bevel rim catching light between deck and side face
        ctx.strokeStyle = '#D9A477';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 1, y1 + 1.2);
        ctx.lineTo(x2 - 1, y2 + 1.2);
        ctx.stroke();

        // Iron bolt dot on front beam face
        ctx.fillStyle = '#292524';
        ctx.beginPath();
        ctx.arc((x + x2) * 0.5, (y1 + y2) * 0.5 + 6.5, 1.4, 0, Math.PI * 2);
        ctx.fill();
        plankIdx++;
      }

      // 5. Front timber guardrail posts & taut twin guide ropes
      ctx.strokeStyle = '#B8916A';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      for (let k = 0; k <= postCount; k++) {
        const px = b.startX + (span * k) / postCount;
        const py = sim.terrain.getSurfaceHeight(px) - 23;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      ctx.strokeStyle = '#8C6443';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 0; k <= postCount; k++) {
        const px = b.startX + (span * k) / postCount;
        const py = sim.terrain.getSurfaceHeight(px) - 11;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      for (let k = 0; k <= postCount; k++) {
        const px = b.startX + (span * k) / postCount;
        const py = sim.terrain.getSurfaceHeight(px);
        ctx.fillStyle = '#543520';
        ctx.fillRect(px - 3.5, py - 28, 7, 30);
        ctx.fillStyle = '#8C5E3C';
        ctx.fillRect(px + 0.5, py - 28, 2.5, 28);
      }
    }
  }

  private drawTerrain(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    biome: BiomeConfig,
    patterns: BiomePatterns,
    minX: number,
    maxX: number,
    bottomY: number,
    time: number
  ): void {
    const step = 12;
    const startX = Math.floor(minX / step) * step - step;
    const endX = Math.ceil(maxX / step) * step + step;

    const pts = this.terrainPts;
    let ptCount = 0;
    for (let x = startX; x <= endX; x += step) {
      const y = sim.terrain.getGroundHeight(x);
      if (ptCount < pts.length) {
        pts[ptCount].x = x;
        pts[ptCount].y = y;
      } else {
        pts.push({ x, y });
      }
      ptCount++;
    }
    pts.length = ptCount;
    if (pts.length < 2) return;

    // BAND A/B BASE: Upper soil layer filled with procedural hand-painted grain pattern
    ctx.beginPath();
    ctx.moveTo(pts[0].x, bottomY);
    for (let i = 0; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.lineTo(pts[pts.length - 1].x, bottomY);
    ctx.closePath();
    ctx.fillStyle = patterns.soil ?? biome.dirtTop;
    ctx.fill();

    // BAND B: Darker rocky subsoil band starting unevenly ~30px below the turf
    ctx.beginPath();
    ctx.moveTo(pts[0].x, bottomY);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const wave = Math.sin(p.x * 0.017) * 9 + Math.cos(p.x * 0.041) * 5;
      ctx.lineTo(p.x, p.y + 32 + wave);
    }
    ctx.lineTo(pts[pts.length - 1].x, bottomY);
    ctx.closePath();
    ctx.fillStyle = patterns.subsoil ?? biome.dirtMid;
    ctx.fill();

    // BAND C: Deep dark-earth bedrock gradient fading smoothly toward bottom of viewport
    const bedrockGrad = ctx.createLinearGradient(0, sim.cameraY + 60, 0, bottomY);
    bedrockGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    bedrockGrad.addColorStop(0.42, 'rgba(12, 8, 6, 0.42)');
    bedrockGrad.addColorStop(1, biome.dirtDeep);

    ctx.beginPath();
    ctx.moveTo(pts[0].x, bottomY);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const wave = Math.sin(p.x * 0.011 + 1.4) * 14;
      ctx.lineTo(p.x, p.y + 92 + wave);
    }
    ctx.lineTo(pts[pts.length - 1].x, bottomY);
    ctx.closePath();
    ctx.fillStyle = bedrockGrad;
    ctx.fill();

    // Subtle darker diagonal rock strata lines sweeping across the subsoil
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.lineWidth = 2.2;
    const strataStep = 130;
    const firstStrata = Math.floor(startX / strataStep);
    const lastStrata = Math.ceil(endX / strataStep);
    ctx.beginPath();
    for (let sx = firstStrata; sx <= lastStrata; sx++) {
      const wx = sx * strataStep + hash2D(sx, 91) * 55;
      const topY = sim.terrain.getGroundHeight(wx);
      const y1 = topY + 62 + hash2D(sx, 97) * 58;
      if (y1 > bottomY) continue;
      const len = 72 + hash2D(sx, 103) * 76;
      const slope = 0.22 + hash2D(sx, 107) * 0.18;
      ctx.moveTo(wx, y1);
      ctx.lineTo(wx + len * 0.5, y1 + len * slope * 0.45 + 3);
      ctx.lineTo(wx + len, y1 + len * slope);
    }
    ctx.stroke();

    // Embedded boulders, pebbles, sunlit stone highlights & branching roots under the grass lip
    const cell = 88;
    const firstCellX = Math.floor(startX / cell);
    const lastCellX = Math.ceil(endX / cell);

    for (let cx = firstCellX; cx <= lastCellX; cx++) {
      const worldX = cx * cell;

      // Branching dark root tendrils descending beneath grass lip
      const rootRoll = hash2D(cx, 313);
      if (rootRoll < 0.68) {
        const rx = worldX + hash2D(cx, 317) * cell;
        const ry = sim.terrain.getGroundHeight(rx) + 8;
        ctx.strokeStyle = 'rgba(26, 15, 9, 0.52)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.quadraticCurveTo(rx - 7, ry + 16, rx + 4, ry + 28 + rootRoll * 16);
        ctx.moveTo(rx - 2, ry + 11);
        ctx.lineTo(rx - 11, ry + 22);
        ctx.moveTo(rx + 1, ry + 18);
        ctx.lineTo(rx + 10, ry + 26);
        ctx.stroke();
      }

      // Larger embedded faceted bedrock boulders (sporadic high-craft landmarks in soil)
      const boulderRoll = hash2D(cx, 409);
      if (boulderRoll > 0.64) {
        const bx = worldX + hash2D(cx, 419) * cell;
        const by = sim.terrain.getGroundHeight(bx) + 74 + hash2D(cx, 431) * 95;
        if (by < bottomY - 12) {
          const bw = 20 + (boulderRoll - 0.64) * 58;
          const bh = 12 + (boulderRoll - 0.64) * 30;
          ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
          ctx.beginPath();
          ctx.moveTo(bx - bw, by + bh * 0.45);
          ctx.lineTo(bx - bw * 0.55, by - bh * 0.82);
          ctx.lineTo(bx + bw * 0.25, by - bh);
          ctx.lineTo(bx + bw, by - bh * 0.2);
          ctx.lineTo(bx + bw * 0.72, by + bh * 0.85);
          ctx.lineTo(bx - bw * 0.45, by + bh * 0.9);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = mixHex(biome.rockColor, biome.dirtDeep, 0.22);
          ctx.beginPath();
          ctx.moveTo(bx - bw * 0.94, by + bh * 0.35);
          ctx.lineTo(bx - bw * 0.52, by - bh * 0.8);
          ctx.lineTo(bx + bw * 0.22, by - bh * 0.95);
          ctx.lineTo(bx + bw * 0.92, by - bh * 0.22);
          ctx.lineTo(bx + bw * 0.66, by + bh * 0.72);
          ctx.lineTo(bx - bw * 0.42, by + bh * 0.78);
          ctx.closePath();
          ctx.fill();

          // Sunlit upper boulder facet
          ctx.fillStyle = 'rgba(255, 248, 230, 0.14)';
          ctx.beginPath();
          ctx.moveTo(bx - bw * 0.52, by - bh * 0.8);
          ctx.lineTo(bx + bw * 0.22, by - bh * 0.95);
          ctx.lineTo(bx + bw * 0.92, by - bh * 0.22);
          ctx.lineTo(bx + bw * 0.12, by - bh * 0.18);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Varied embedded stones & stratified soil cracks
      for (let row = 0; row < 3; row++) {
        const r1 = hash2D(cx, row * 19 + 5);
        const r2 = hash2D(cx, row * 31 + 17);
        const rx = worldX + r1 * cell;
        const localTopY = sim.terrain.getGroundHeight(rx);
        const ry = localTopY + 34 + row * 64 + r2 * 28;
        if (ry > bottomY) continue;

        if (row === 1 && r2 > 0.62) {
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.26)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(rx - 18, ry - 4);
          ctx.lineTo(rx - 2, ry + 2);
          ctx.lineTo(rx + 16, ry - 3);
          ctx.stroke();
          continue;
        }

        const radX = 8 + r1 * 15;
        const radY = 4.5 + r2 * 7.5;
        const rot = (r1 - 0.5) * 0.55;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
        ctx.beginPath();
        ctx.ellipse(rx, ry + 2, radX, radY, rot, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = row === 0 ? biome.rockColor : mixHex(biome.rockColor, biome.dirtDeep, 0.42);
        ctx.beginPath();
        ctx.ellipse(rx, ry, radX * 0.94, radY * 0.92, rot, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 250, 235, 0.12)';
        ctx.beginPath();
        ctx.ellipse(rx - radX * 0.15, ry - radY * 0.35, radX * 0.55, radY * 0.34, rot, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Volcano special: Glowing pulsing molten magma veins inside dark basalt subsoil!
    if (biome.id === 'volcano') {
      const magmaPulse = 0.65 + 0.35 * Math.sin(time * 3.6);
      const veinStep = 140;
      const firstVein = Math.floor(startX / veinStep);
      const lastVein = Math.ceil(endX / veinStep);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(249, 115, 22, ${(0.52 * magmaPulse).toFixed(3)})`;
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      for (let vx = firstVein; vx <= lastVein; vx++) {
        const wx = vx * veinStep + hash2D(vx, 811) * 52;
        const gy = sim.terrain.getGroundHeight(wx);
        const y0 = gy + 44 + hash2D(vx, 821) * 55;
        if (y0 > bottomY) continue;
        const len = 68 + hash2D(vx, 827) * 84;
        ctx.moveTo(wx, y0);
        ctx.lineTo(wx + len * 0.42, y0 + 18);
        ctx.lineTo(wx + len, y0 + 6);
      }
      ctx.stroke();
      ctx.strokeStyle = `rgba(254, 240, 138, ${(0.74 * magmaPulse).toFixed(3)})`;
      ctx.lineWidth = 2.1;
      ctx.stroke();
      ctx.restore();
    }

    // 2.5D EXTRUDED HILLSIDE ROAD RIBBON (deep perspective road deck + 3D far-side guardrails)
    const roadBackOffsetY = -26;
    const roadFarGrassTopY = -30;
    const isPavedHighway = biome.id === 'dubai' || biome.id === 'tokyo';

    // Far-side grassy/curb verge strip framing the back edge of the deeper 2.5D track
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i === 0) ctx.moveTo(p.x, p.y + roadFarGrassTopY);
      else ctx.lineTo(p.x, p.y + roadFarGrassTopY);
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      ctx.lineTo(p.x, p.y + roadBackOffsetY + 2);
    }
    ctx.closePath();
    ctx.fillStyle = isPavedHighway
      ? biome.id === 'tokyo'
        ? '#1E2540'
        : '#334155'
      : mixHex(biome.grassTop, biome.fogColor, 0.22);
    ctx.fill();

    // Subtle recessed far-side sunlit verge / curb highlight
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i === 0) ctx.moveTo(p.x, p.y + roadFarGrassTopY);
      else ctx.lineTo(p.x, p.y + roadFarGrassTopY);
    }
    ctx.strokeStyle =
      biome.id === 'tokyo'
        ? 'rgba(56, 189, 248, 0.65)'
        : biome.id === 'dubai'
          ? 'rgba(251, 191, 36, 0.58)'
          : biome.id === 'volcano'
            ? 'rgba(251, 146, 60, 0.44)'
            : mixHex(biome.grassHighlight, biome.fogColor, 0.24);
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 3D FAR-SIDE GUARDRAIL / FENCE / BALUSTRADE RIBBON for strong 2.5D spatial depth
    const railPostStep = isPavedHighway ? 68 : 82;
    const firstPost = Math.floor(startX / railPostStep);
    const lastPost = Math.ceil(endX / railPostStep);
    const railHeight = isPavedHighway ? 12 : biome.id === 'cairo' || biome.id === 'baghdad' ? 11 : 10;

    // Continuous far-side horizontal rail/beam
    if (biome.id !== 'desert') {
      ctx.save();
      ctx.beginPath();
      let startedRail = false;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (sim.terrain.getBridgeAt(p.x)) {
          startedRail = false;
          continue;
        }
        const ry = p.y + roadFarGrassTopY - railHeight + 3;
        if (!startedRail) {
          ctx.moveTo(p.x, ry);
          startedRail = true;
        } else {
          ctx.lineTo(p.x, ry);
        }
      }
      ctx.strokeStyle =
        biome.id === 'tokyo'
          ? 'rgba(244, 63, 94, 0.72)'
          : biome.id === 'dubai'
            ? 'rgba(148, 163, 184, 0.75)'
            : biome.id === 'volcano'
              ? 'rgba(74, 55, 58, 0.8)'
              : biome.id === 'cairo' || biome.id === 'baghdad'
                ? 'rgba(196, 148, 92, 0.72)'
                : biome.id === 'snow'
                  ? 'rgba(203, 225, 244, 0.76)'
                  : 'rgba(110, 78, 48, 0.68)';
      ctx.lineWidth = isPavedHighway ? 2.8 : 2.3;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Vertical guardrail / fence posts anchored onto far verge
      for (let pi = firstPost; pi <= lastPost; pi++) {
        const px = pi * railPostStep;
        if (sim.terrain.getBridgeAt(px)) continue;
        const py = sim.terrain.getGroundHeight(px) + roadFarGrassTopY + 1;
        ctx.fillStyle =
          isPavedHighway
            ? '#475569'
            : biome.id === 'volcano'
              ? '#332528'
              : biome.id === 'cairo' || biome.id === 'baghdad'
                ? '#A46F3E'
                : '#5C4028';
        ctx.fillRect(px - 1.6, py - railHeight, 3.2, railHeight + 1);
        if (biome.id === 'tokyo' || biome.id === 'dubai') {
          ctx.fillStyle = biome.id === 'tokyo' ? '#38BDF8' : '#FDE047';
          ctx.fillRect(px - 1.4, py - railHeight + 1, 2.8, 2.4);
        }
      }
      ctx.restore();
    }

    // Angled 2.5D track surface ribbon where the vehicle drives
    const trackSurfaceBase =
      biome.id === 'desert'
        ? '#D19147'
        : biome.id === 'cairo'
          ? '#CF964E'
          : biome.id === 'baghdad'
            ? '#B58352'
            : biome.id === 'forest'
              ? '#6A5845'
              : biome.id === 'snow'
                ? '#BFD9EE'
                : biome.id === 'volcano'
                  ? '#352D32'
                  : biome.id === 'tokyo'
                    ? '#1F2538'
                    : biome.id === 'dubai'
                      ? '#333C4F'
                      : '#A87D51';
    const trackSurfaceBack = mixHex(trackSurfaceBase, '#0D111A', isPavedHighway ? 0.28 : 0.18);
    const trackSurfaceLit =
      biome.id === 'desert'
        ? '#EAB267'
        : biome.id === 'cairo'
          ? '#ECC27B'
          : biome.id === 'baghdad'
            ? '#D2A16B'
            : biome.id === 'forest'
              ? '#826E58'
              : biome.id === 'snow'
                ? '#E6F3FC'
                : biome.id === 'volcano'
                  ? '#52444B'
                  : biome.id === 'tokyo'
                    ? '#3A4668'
                    : biome.id === 'dubai'
                      ? '#52607A'
                      : '#C49A6B';

    // Back half of 2.5D road plane (slightly darker recessed perspective band)
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i === 0) ctx.moveTo(p.x, p.y + roadBackOffsetY);
      else ctx.lineTo(p.x, p.y + roadBackOffsetY);
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      ctx.lineTo(p.x, p.y + roadBackOffsetY * 0.48);
    }
    ctx.closePath();
    ctx.fillStyle = trackSurfaceBack;
    ctx.fill();

    // Front half of 2.5D road plane (full lit driving lane)
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i === 0) ctx.moveTo(p.x, p.y + roadBackOffsetY * 0.5);
      else ctx.lineTo(p.x, p.y + roadBackOffsetY * 0.5);
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      ctx.lineTo(p.x, p.y - 1.5);
    }
    ctx.closePath();
    ctx.fillStyle = trackSurfaceBase;
    ctx.fill();

    // Dynamic slope-reactive directional light sheen across the 2.5D road plane
    ctx.save();
    for (let i = 0; i < pts.length - 1; i += 2) {
      const p0 = pts[i];
      const p1 = pts[Math.min(pts.length - 1, i + 2)];
      const slope = (p1.y - p0.y) / Math.max(1, p1.x - p0.x);
      if (Math.abs(slope) < 0.04) continue;
      // Uphill faces upper-right sunlight -> bright specular highlight; downhill -> subtle cool shade
      const strength = Math.min(0.2, Math.abs(slope) * 0.24);
      ctx.fillStyle =
        slope < 0
          ? biome.id === 'tokyo'
            ? `rgba(125, 211, 252, ${(strength * 0.85).toFixed(3)})`
            : `rgba(255, 244, 214, ${strength.toFixed(3)})`
          : `rgba(8, 12, 22, ${(strength * 0.9).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y + roadBackOffsetY + 1);
      ctx.lineTo(p1.x, p1.y + roadBackOffsetY + 1);
      ctx.lineTo(p1.x, p1.y - 2);
      ctx.lineTo(p0.x, p0.y - 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Sunlit / neon center crown along the deeper 2.5D road ribbon
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i === 0) ctx.moveTo(p.x, p.y - 14);
      else ctx.lineTo(p.x, p.y - 14);
    }
    ctx.strokeStyle = trackSurfaceLit;
    ctx.lineWidth = 6.2;
    ctx.lineJoin = 'round';
    ctx.globalAlpha = isPavedHighway ? 0.34 : 0.52;
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (isPavedHighway) {
      // Crisp dashed highway lane markings for Dubai & Tokyo expressways
      ctx.save();
      ctx.strokeStyle = biome.id === 'tokyo' ? 'rgba(56, 189, 248, 0.72)' : 'rgba(254, 240, 138, 0.74)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([24, 20]);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (i === 0) ctx.moveTo(p.x, p.y - 13.5);
        else ctx.lineTo(p.x, p.y - 13.5);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Wet neon horizon reflection ribbon along Tokyo midnight asphalt
      if (biome.id === 'tokyo') {
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.28)';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          if (i === 0) ctx.moveTo(p.x, p.y - 6.5);
          else ctx.lineTo(p.x, p.y - 6.5);
        }
        ctx.stroke();
      }
      ctx.restore();
    } else {
      // Dual recessed tire-rut wheel tracks along the extruded 2.5D off-road surface
      ctx.strokeStyle = biome.id === 'volcano' ? 'rgba(12, 8, 10, 0.38)' : 'rgba(42, 24, 12, 0.25)';
      ctx.lineWidth = 2.8;
      ctx.lineJoin = 'round';
      for (const rutOffset of [-18.5, -8.5]) {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          if (i === 0) ctx.moveTo(p.x, p.y + rutOffset);
          else ctx.lineTo(p.x, p.y + rutOffset);
        }
        ctx.stroke();
      }
    }

    // Scattered fine gravel specks & glowing volcanic embers resting on the 2.5D road surface
    const gravelStep = 28;
    const firstGravel = Math.floor(startX / gravelStep);
    const lastGravel = Math.ceil(endX / gravelStep);
    for (let gi = firstGravel; gi <= lastGravel; gi++) {
      const gr = hash2D(gi, 521);
      if (gr < 0.35) continue;
      const gx = gi * gravelStep + hash2D(gi, 523) * gravelStep;
      if (sim.terrain.getBridgeAt(gx)) continue;
      const gy = sim.terrain.getGroundHeight(gx) - 5.5 - hash2D(gi, 541) * 16;
      ctx.fillStyle =
        biome.id === 'volcano' && gr > 0.78
          ? 'rgba(251, 146, 60, 0.62)'
          : biome.id === 'tokyo' && gr > 0.76
            ? 'rgba(56, 189, 248, 0.32)'
            : gr > 0.72
              ? 'rgba(255, 244, 224, 0.32)'
              : 'rgba(38, 22, 12, 0.28)';
      ctx.beginPath();
      ctx.ellipse(gx, gy, 2.2 + (gr - 0.35) * 3.5, 1.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle far-side swaying grass blades lining the back edge of natural roads
    const tuftStep = 20;
    const firstTuft = Math.floor(startX / tuftStep);
    const lastTuft = Math.ceil(endX / tuftStep);
    if (!isPavedHighway && biome.id !== 'volcano') {
      ctx.lineCap = 'round';
      ctx.strokeStyle = mixHex(biome.grassTop, biome.fogColor, 0.24);
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      for (let idx = firstTuft; idx <= lastTuft; idx++) {
        const tx = idx * tuftStep + 7;
        if (sim.terrain.getBridgeAt(tx)) continue;
        const r = hash2D(idx, 131);
        if (r > 0.62) continue;
        const ty = sim.terrain.getGroundHeight(tx) + roadFarGrassTopY + 1;
        const sway = Math.sin(time * 2.2 + idx * 0.65) * 2;
        const h1 = 5.5 + r * 7;
        ctx.moveTo(tx, ty);
        ctx.quadraticCurveTo(tx + sway * 0.4, ty - h1 * 0.6, tx - 2 + sway, ty - h1);
      }
      ctx.stroke();
    }

    // BEVELLED FRONT CLIFF-EDGE SHADOW cast sharply onto rocky subsoil below overhang
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const scallop = Math.sin(p.x * 0.085) * 3.4;
      if (i === 0) ctx.moveTo(p.x, p.y + 15.5 + scallop);
      else ctx.lineTo(p.x, p.y + 15.5 + scallop);
    }
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.lineWidth = 12;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Dark bevelled under-lip cliff edge separating turf overhang from dirt cross-section
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i === 0) ctx.moveTo(p.x, p.y + 4);
      else ctx.lineTo(p.x, p.y + 4);
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      const scallop = Math.sin(p.x * 0.085) * 3.6 + Math.cos(p.x * 0.19) * 1.6;
      ctx.lineTo(p.x, p.y + 14.5 + scallop);
    }
    ctx.closePath();
    ctx.fillStyle = mixHex(biome.grassShadow, '#0A120C', 0.45);
    ctx.fill();

    // BAND A: Bevelled Front Overhanging Grass Turf Cap (rich 3D thickness)
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i === 0) ctx.moveTo(p.x, p.y - 3.5);
      else ctx.lineTo(p.x, p.y - 3.5);
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      const scallop = Math.sin(p.x * 0.085) * 3.2 + Math.cos(p.x * 0.19) * 1.4;
      ctx.lineTo(p.x, p.y + 10.5 + scallop);
    }
    ctx.closePath();
    ctx.fillStyle = biome.grassShadow;
    ctx.fill();

    // Inner lush front-verge grass turf ribbon
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i === 0) ctx.moveTo(p.x, p.y - 3.5);
      else ctx.lineTo(p.x, p.y - 3.5);
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      const scallop = Math.sin(p.x * 0.085) * 2.2;
      ctx.lineTo(p.x, p.y + 5.2 + scallop);
    }
    ctx.closePath();
    ctx.fillStyle = biome.grassTop;
    ctx.fill();

    // Crisp sunlit bevel rim along the front track edge
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i === 0) ctx.moveTo(p.x, p.y - 3);
      else ctx.lineTo(p.x, p.y - 3);
    }
    ctx.strokeStyle = biome.grassHighlight;
    ctx.lineWidth = 2.8;
    ctx.lineJoin = 'round';
    ctx.stroke();

    if (!isPavedHighway && biome.id !== 'volcano') {
      // Deeper shaded back grass blades along front verge
      ctx.strokeStyle = biome.grassTop;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      for (let idx = firstTuft; idx <= lastTuft; idx++) {
        const tx = idx * tuftStep;
        if (sim.terrain.getBridgeAt(tx)) continue;
        const r = hash2D(idx, 17);
        if (r > 0.78) continue;
        const ty = sim.terrain.getGroundHeight(tx);
        const sway = Math.sin(time * 2.5 + idx * 0.72) * 2.5;
        const h1 = 6.5 + r * 8.5;
        ctx.moveTo(tx - 2, ty - 1.5);
        ctx.quadraticCurveTo(tx - 3 + sway * 0.5, ty - 2 - h1 * 0.6, tx - 5 + sway, ty - 2 - h1);
      }
      ctx.stroke();

      // Sunlit foreground swaying grass tufts along front cliff lip
      ctx.strokeStyle = biome.grassHighlight;
      ctx.lineWidth = 1.85;
      ctx.beginPath();
      for (let idx = firstTuft; idx <= lastTuft; idx++) {
        const tx = idx * tuftStep;
        if (sim.terrain.getBridgeAt(tx)) continue;
        const r = hash2D(idx, 17);
        if (r > 0.76) continue;
        const ty = sim.terrain.getGroundHeight(tx);
        const sway = Math.sin(time * 2.5 + idx * 0.72) * 2.6;
        const h1 = 6 + r * 8;
        const h2 = 5 + hash2D(idx, 29) * 6.5;
        ctx.moveTo(tx, ty - 2);
        ctx.quadraticCurveTo(tx + sway * 0.4, ty - 2 - h1 * 0.55, tx - 2.5 + sway, ty - 2 - h1);
        ctx.moveTo(tx + 2.5, ty - 2);
        ctx.quadraticCurveTo(tx + 4 + sway * 0.5, ty - 2 - h2 * 0.55, tx + 6 + sway * 1.1, ty - 2 - h2);
      }
      ctx.stroke();

      // Subtle meadow micro-flowers nestled into grass tufts
      for (let idx = firstTuft; idx <= lastTuft; idx++) {
        const fr = hash2D(idx, 73);
        if (fr < 0.85) continue;
        const fx = idx * tuftStep + 4;
        if (sim.terrain.getBridgeAt(fx)) continue;
        const fy = sim.terrain.getGroundHeight(fx) - 7 - (fr - 0.85) * 26;
        const sway = Math.sin(time * 2.5 + idx * 0.72) * 2.1;
        ctx.fillStyle =
          fr > 0.94 ? '#FB7185' : fr > 0.89 ? '#FEF08A' : biome.id === 'desert' || biome.id === 'cairo' ? '#FDBA74' : '#F8FAFC';
        ctx.beginPath();
        ctx.arc(fx + sway, fy, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawDistanceSigns(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    minX: number,
    maxX: number
  ): void {
    const firstHundred = Math.max(1, Math.floor((minX - 40) / (100 * PIXELS_PER_METER)));
    const lastHundred = Math.ceil((maxX + 40) / (100 * PIXELS_PER_METER));

    for (let h = firstHundred; h <= lastHundred; h++) {
      const meters = h * 100;
      const sx = 40 + meters * PIXELS_PER_METER;
      // Avoid overlapping directly with the stage finish archway
      if (Math.abs(sx - sim.terrain.finishX) < 110) continue;
      // Plant distance sign on the far verge behind the 2.5D road surface
      const sy = sim.terrain.getSurfaceHeight(sx) - 14;

      // Ground contact shadow on far verge
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(sx - 3, sy + 2, 17, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Weathered timber post with sunlit side
      ctx.fillStyle = '#4B3221';
      ctx.fillRect(sx - 4.5, sy - 60, 9, 64);
      ctx.fillStyle = '#714D34';
      ctx.fillRect(sx + 1, sy - 60, 3, 62);

      // Painted wooden signboard with horizontal plank wood-grain lines
      ctx.fillStyle = '#E8D3AD';
      ctx.strokeStyle = '#3E281A';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(sx - 31, sy - 82, 62, 29, 4);
      ctx.fill();
      ctx.stroke();

      // Subtle painted wood grain streaks
      ctx.strokeStyle = 'rgba(110, 72, 42, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sx - 28, sy - 74);
      ctx.lineTo(sx + 28, sy - 74);
      ctx.moveTo(sx - 28, sy - 62);
      ctx.lineTo(sx + 28, sy - 62);
      ctx.stroke();

      // Corner nail rivets
      ctx.fillStyle = '#3E281A';
      for (const [nx, ny] of [
        [-25, -77],
        [25, -77],
        [-25, -58],
        [25, -58],
      ]) {
        ctx.beginPath();
        ctx.arc(sx + nx, sy + ny, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crisp distance label
      ctx.fillStyle = '#2A1A10';
      ctx.font = '800 15px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${meters}m`, sx, sy - 67);
    }
  }

  /**
   * Visible waving Best Distance Ghost Marker flag at the player's previous personal record.
   */
  private drawBestDistanceFlag(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    minX: number,
    maxX: number,
    time: number
  ): void {
    const prevBest = sim.previousBestMeters;
    if (prevBest < 15) return;
    const fx = 40 + prevBest * PIXELS_PER_METER;
    if (fx < minX - 100 || fx > maxX + 100) return;
    if (Math.abs(fx - sim.terrain.finishX) < 90) return;

    const fy = sim.terrain.getSurfaceHeight(fx) - 14;
    const wave = Math.sin(time * 6.5) * 4.5;
    const passed = sim.passedBestFlag;

    ctx.save();
    // Ground contact shadow
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.beginPath();
    ctx.ellipse(fx - 2, fy + 2, 16, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Vertical dashed ghost line on track
    ctx.strokeStyle = passed ? 'rgba(52, 211, 153, 0.55)' : 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(fx, fy + 16);
    ctx.lineTo(fx, fy - 115);
    ctx.stroke();
    ctx.setLineDash([]);

    // Metallic pole
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(fx - 2.5, fy - 104, 5, 108);
    ctx.fillStyle = passed ? '#34D399' : '#FBBF24';
    ctx.beginPath();
    ctx.arc(fx, fy - 106, 5, 0, Math.PI * 2);
    ctx.fill();

    // Waving pennant banner
    ctx.fillStyle = passed ? '#10B981' : '#F59E0B';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fx + 2, fy - 102);
    ctx.quadraticCurveTo(fx + 38, fy - 104 + wave, fx + 74, fy - 98 - wave * 0.6);
    ctx.lineTo(fx + 66, fy - 86 - wave * 0.4);
    ctx.lineTo(fx + 74, fy - 74 - wave * 0.6);
    ctx.quadraticCurveTo(fx + 38, fy - 76 + wave, fx + 2, fy - 74);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Arabic record label
    ctx.fillStyle = '#090E14';
    ctx.font = '800 12px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`أفضل ${prevBest}m`, fx + 36, fy - 88 + wave * 0.25);
    ctx.restore();
  }

  /**
   * 2.5D Checkered Finish Line Archway & Celebratory Track Tape at stage target distance.
   */
  private drawCheckpointGates(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    minX: number,
    maxX: number,
    time: number
  ): void {
    const cps = sim.terrain.checkpoints;
    if (cps.length === 0) return;

    for (let i = 0; i < cps.length; i++) {
      const cp = cps[i];
      if (cp.x < minX - 160 || cp.x > maxX + 160) continue;

      const fy = sim.terrain.getSurfaceHeight(cp.x);
      const archH = 136;
      const pulse = 0.72 + Math.sin(time * 6 + cp.index) * 0.25;
      const accent = cp.passed ? '#22C55E' : '#38BDF8';

      ctx.save();
      // Far pillar
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(cp.x - 14, fy - 14 - archH, 10, archH + 4);
      // Glowing light beam between pillars
      const beamGrad = ctx.createLinearGradient(cp.x, fy - archH, cp.x, fy);
      beamGrad.addColorStop(0, cp.passed ? 'rgba(34,197,94,0.34)' : 'rgba(56,189,248,0.38)');
      beamGrad.addColorStop(1, 'rgba(56,189,248,0.03)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(cp.x - 10, fy - archH, 22, archH);

      // Front pillar
      ctx.fillStyle = '#334155';
      ctx.fillRect(cp.x + 2, fy - archH, 11, archH + 6);
      ctx.fillStyle = accent;
      ctx.globalAlpha = pulse;
      ctx.fillRect(cp.x + 5, fy - archH + 6, 4, archH - 12);
      ctx.globalAlpha = 1;

      // Overhead glowing checkpoint badge
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(cp.x - 46, fy - archH - 18, 92, 32, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = cp.passed ? '#86EFAC' : '#E0F2FE';
      ctx.font = '800 13px "Cairo", "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cp.passed ? '✓ تم العبور' : `+${cp.bonusSeconds}s وقت`, cp.x, fy - archH - 2);
      ctx.restore();
    }
  }

  private drawFinishArchway(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    minX: number,
    maxX: number,
    time: number
  ): void {
    const fx = sim.terrain.finishX;
    if (!Number.isFinite(fx) || fx < minX - 180 || fx > maxX + 180) return;

    const fy = sim.terrain.getSurfaceHeight(fx);
    const farY = fy - 16;
    const archH = 148;
    const wave = Math.sin(time * 5.2) * 5;

    ctx.save();

    // 1. Checkered paint strip across the 2.5D road ribbon
    const sqW = 8;
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 3; col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#F8FAFC' : '#0F172A';
        ctx.fillRect(fx - 12 + col * sqW, fy - 16 + row * 7, sqW, 7);
      }
    }

    // 2. Far-side pillar (2.5D depth behind the road)
    ctx.fillStyle = '#334155';
    ctx.fillRect(fx - 14, farY - archH, 11, archH + 4);
    ctx.fillStyle = '#64748B';
    ctx.fillRect(fx - 11, farY - archH, 3, archH);

    // 3. Overhead 2.5D gantry truss & checkered banner
    const bannerW = 114;
    const bannerH = 38;
    const bx = fx - bannerW / 2;
    const by = farY - archH - 8;

    // Banner shadow & backing
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(bx, by, bannerW, bannerH, 8);
    ctx.fill();
    ctx.stroke();

    // Top & bottom checkered borders on the archway banner
    const cell = 9.5;
    const cols = Math.floor((bannerW - 10) / cell);
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = c % 2 === 0 ? '#F8FAFC' : '#1E293B';
      ctx.fillRect(bx + 5 + c * cell, by + 3, cell, 6);
      ctx.fillStyle = c % 2 === 1 ? '#F8FAFC' : '#1E293B';
      ctx.fillRect(bx + 5 + c * cell, by + bannerH - 9, cell, 6);
    }

    // Crisp Arabic "النهاية" archway text
    ctx.fillStyle = '#FDE047';
    ctx.font = '900 18px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('النهاية', fx, by + bannerH / 2 + 1);

    // Waving checkered flag atop the archway
    const flagBaseX = fx;
    const flagBaseY = by;
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(flagBaseX - 2, flagBaseY - 34, 4, 34);
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(flagBaseX + 2, flagBaseY - 33);
    ctx.quadraticCurveTo(flagBaseX + 22, flagBaseY - 36 + wave, flagBaseX + 42, flagBaseY - 30 - wave * 0.5);
    ctx.lineTo(flagBaseX + 38, flagBaseY - 14 - wave * 0.5);
    ctx.quadraticCurveTo(flagBaseX + 20, flagBaseY - 18 + wave, flagBaseX + 2, flagBaseY - 15);
    ctx.closePath();
    ctx.fill();

    // 4. Front-side pillar (red/white racing stripes)
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(fx + 5, fy - archH + 14, 11, archH - 12);
    ctx.fillStyle = '#EF4444';
    for (let s = 0; s < 5; s++) {
      ctx.fillRect(fx + 5, fy - archH + 22 + s * 24, 11, 10);
    }
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.strokeRect(fx + 5, fy - archH + 14, 11, archH - 12);

    ctx.restore();
  }

  private drawCollectibles(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    minX: number,
    maxX: number,
    time: number
  ): void {
    // Spinning 3D-Like Gold Coins with extruded metallic rim & sweeping specular shimmer glint
    for (let i = 0; i < sim.terrain.coins.length; i++) {
      const c = sim.terrain.coins[i];
      if (c.collected) continue;
      if (c.x < minX - 40) continue;
      if (c.x > maxX + 40) break;

      const bob = c.magnetized ? 0 : Math.sin(time * 4 + c.phase) * 4.2;
      const cy = c.y + bob;
      const spin = Math.cos(time * 4.6 + c.phase);
      const scaleX = Math.max(0.18, Math.abs(spin));
      const edgeDir = spin >= 0 ? -1 : 1;
      const r = c.value >= 500 ? 18.5 : c.value >= 100 ? 16.5 : c.value >= 25 ? 15 : 13.5;

      // Subtle warm golden aura behind coins
      if (c.value >= 25) {
        ctx.fillStyle = c.value >= 100 ? 'rgba(253, 224, 71, 0.2)' : 'rgba(250, 204, 21, 0.1)';
        ctx.beginPath();
        ctx.arc(c.x, cy, r * 1.48, 0, Math.PI * 2);
        ctx.fill();
      }

      const rimColor =
        c.value >= 500 ? '#EA580C' : c.value >= 100 ? '#D97706' : '#B45309';
      const sideThicknessColor =
        c.value >= 500 ? '#9A3412' : c.value >= 100 ? '#92400E' : '#78350F';
      const faceColor =
        c.value >= 500 ? '#FEF08A' : c.value >= 100 ? '#FDE047' : '#FACC15';

      // 3D extruded coin edge thickness (most visible when coin turns sideways!)
      const thickness = (1 - scaleX) * 4.8 + 1.4;
      ctx.save();
      ctx.translate(c.x + edgeDir * thickness, cy);
      ctx.scale(scaleX, 1);
      ctx.fillStyle = sideThicknessColor;
      ctx.strokeStyle = '#451A03';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Main front coin face
      ctx.save();
      ctx.translate(c.x, cy);
      ctx.scale(scaleX, 1);

      ctx.fillStyle = rimColor;
      ctx.strokeStyle = '#451A03';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner embossed face
      ctx.fillStyle = faceColor;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
      ctx.fill();

      // Inner embossed gold ring
      ctx.strokeStyle = 'rgba(180, 83, 9, 0.45)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.66, 0, Math.PI * 2);
      ctx.stroke();

      // Animated sweeping specular shimmer glint across coin face
      const shimmerSweep = ((time * 1.45 + c.phase * 0.35) % 1.6) - 0.8;
      if (Math.abs(shimmerSweep) < 0.55) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
        ctx.beginPath();
        ctx.ellipse(
          shimmerSweep * r * 1.1,
          -r * 0.15,
          r * 0.2,
          r * 0.62,
          0.35,
          0,
          Math.PI * 2
        );
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.24, -r * 0.3, r * 0.3, r * 0.17, -0.5, 0, Math.PI * 2);
        ctx.fill();
      }

      if (scaleX > 0.48) {
        ctx.fillStyle = '#78350F';
        ctx.font = `800 ${c.value >= 100 ? 11 : 12.5}px "Barlow Condensed", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(c.value), 0, 0.5);
      }
      ctx.restore();

      // Crisp 4-point star glint flashing periodically at coin rim
      const starPulse = Math.sin(time * 5.2 + c.phase * 2.1);
      if (starPulse > 0.72) {
        const sparkR = (starPulse - 0.72) * 18;
        const sx = c.x + r * 0.52 * scaleX;
        const sy = cy - r * 0.58;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(sx, sy - sparkR);
        ctx.lineTo(sx + sparkR * 0.28, sy - sparkR * 0.28);
        ctx.lineTo(sx + sparkR, sy);
        ctx.lineTo(sx + sparkR * 0.28, sy + sparkR * 0.28);
        ctx.lineTo(sx, sy + sparkR);
        ctx.lineTo(sx - sparkR * 0.28, sy + sparkR * 0.28);
        ctx.lineTo(sx - sparkR, sy);
        ctx.lineTo(sx - sparkR * 0.28, sy - sparkR * 0.28);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Glossy Red Fuel Cans with dual-ring pulsing crimson beacon aura + buoyant float
    for (let i = 0; i < sim.terrain.fuelCans.length; i++) {
      const f = sim.terrain.fuelCans[i];
      if (f.collected) continue;
      if (f.x < minX - 60) continue;
      if (f.x > maxX + 60) break;

      const bob = Math.sin(time * 3.8 + f.bobPhase) * 5.5;
      const tilt = Math.sin(time * 2.6 + f.bobPhase) * 0.06;
      const fy = f.y + bob;
      const pulse = 0.84 + 0.18 * Math.sin(time * 5.5 + f.bobPhase);
      const ringPhase = (time * 1.15 + f.bobPhase * 0.25) % 1;

      ctx.save();
      ctx.translate(f.x, fy);

      // Expanding pulsing crimson radar aura ring so player spots fuel cans effortlessly
      ctx.strokeStyle = `rgba(248, 113, 113, ${((1 - ringPhase) * 0.55).toFixed(3)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 22 + ringPhase * 28, 0, Math.PI * 2);
      ctx.stroke();

      // Warm pulsing red core halo glow
      const glow = ctx.createRadialGradient(0, 0, 5, 0, 0, 44 * pulse);
      glow.addColorStop(0, 'rgba(239, 68, 68, 0.56)');
      glow.addColorStop(0.55, 'rgba(239, 68, 68, 0.22)');
      glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 44 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(tilt);

      // Pouring nozzle spout
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#450A0A';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(7, -15);
      ctx.lineTo(16, -23);
      ctx.lineTo(19, -19.5);
      ctx.lineTo(11, -12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Top grip handle
      ctx.strokeStyle = '#7F1D1D';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(-10, -22, 14, 7.5, 2.5);
      ctx.stroke();

      // Metallic red jerrycan body gradient
      const canGrad = ctx.createLinearGradient(-14, -15, 14, 17);
      canGrad.addColorStop(0, '#EF4444');
      canGrad.addColorStop(0.55, '#DC2626');
      canGrad.addColorStop(1, '#991B1B');
      ctx.fillStyle = canGrad;
      ctx.strokeStyle = '#3B0707';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.roundRect(-15, -15, 30, 33, 5.5);
      ctx.fill();
      ctx.stroke();

      // Yellow label stripe
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-13, -2, 26, 9.5);
      ctx.fillStyle = '#7F1D1D';
      ctx.font = '800 9.5px "Cairo", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('وقود', 0, 3.2);

      // Glossy specular highlight strip
      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.beginPath();
      ctx.roundRect(-11.5, -12.5, 4.5, 26, 2);
      ctx.fill();

      ctx.restore();
    }

    // 3. Rare Faceted Cyan/Violet Gems high above crests
    for (let i = 0; i < sim.terrain.gems.length; i++) {
      const g = sim.terrain.gems[i];
      if (g.collected || g.x < minX - 50 || g.x > maxX + 50) continue;

      const bob = Math.sin(time * 3.8 + g.phase) * 7;
      const spinScale = 0.72 + Math.abs(Math.cos(time * 2.6 + g.phase)) * 0.28;
      const gy = g.baseY + bob;

      ctx.save();
      ctx.translate(g.x, gy);

      // Radiant crystalline halo
      const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 30);
      halo.addColorStop(0, 'rgba(34, 211, 238, 0.52)');
      halo.addColorStop(0.55, 'rgba(139, 92, 246, 0.22)');
      halo.addColorStop(1, 'rgba(34, 211, 238, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.fill();

      ctx.scale(spinScale, 1);

      // Outer diamond silhouette
      const gemGrad = ctx.createLinearGradient(-14, -18, 14, 18);
      gemGrad.addColorStop(0, '#E0F2FE');
      gemGrad.addColorStop(0.35, '#22D3EE');
      gemGrad.addColorStop(0.75, '#0284C7');
      gemGrad.addColorStop(1, '#7C3AED');
      ctx.fillStyle = gemGrad;
      ctx.strokeStyle = '#ECFEFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(15, -4);
      ctx.lineTo(0, 18);
      ctx.lineTo(-15, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner bright facet
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(7, -4);
      ctx.lineTo(0, 4);
      ctx.lineTo(-7, -4);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  private drawVehicleGroundShadow(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    const b = sim.body;
    const groundY = sim.terrain.getSurfaceHeight(b.x);
    const norm = sim.terrain.getSurfaceNormal(b.x);
    const altitude = Math.max(0, groundY - (b.y + 34));
    const fade = Math.max(0.06, 0.48 * Math.exp(-altitude / 155));
    const widthScale = 1 + Math.min(0.68, altitude / 230);
    const slopeAngle = Math.atan2(norm.nx, -norm.ny);
    // Directional sunlight comes from upper-right -> cast shadow slightly left & across the 2.5D extruded road
    const dirShiftX = -7 - Math.min(26, altitude * 0.14);
    const roadCenterYOffset = -9;

    ctx.save();
    ctx.translate(b.x + dirShiftX, groundY + roadCenterYOffset);
    ctx.rotate(slopeAngle);

    // Wet/neon asphalt chassis reflection shimmer on Tokyo, Dubai & rainy Forest roads
    if (
      sim.terrain.biomeId === 'tokyo' ||
      sim.terrain.biomeId === 'dubai' ||
      sim.terrain.biomeId === 'forest'
    ) {
      const reflAlpha = Math.max(0.04, fade * (sim.terrain.biomeId === 'tokyo' ? 0.55 : 0.34));
      ctx.fillStyle =
        sim.terrain.biomeId === 'tokyo'
          ? `rgba(56, 189, 248, ${reflAlpha.toFixed(3)})`
          : sim.terrain.biomeId === 'dubai'
            ? `rgba(251, 191, 36, ${reflAlpha.toFixed(3)})`
            : `rgba(186, 230, 253, ${(reflAlpha * 0.7).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(8, 2, sim.vehicleConfig.chassisWidth * 0.64 * widthScale, 7.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wide outer soft 2.5D penumbra covering the extruded hillside road width
    ctx.fillStyle = `rgba(6, 10, 16, ${(fade * 0.46).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, sim.vehicleConfig.chassisWidth * 0.8 * widthScale, 16.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Inner directional chassis umbra shadow seated across the track surface
    ctx.fillStyle = `rgba(6, 10, 16, ${(fade * 0.88).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(2, 1.5, sim.vehicleConfig.chassisWidth * 0.58 * widthScale, 9.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Crisp contact shadows directly under both far-side and near-side grounded wheels
    for (const w of [b.rearWheel, b.frontWheel]) {
      if (!w.grounded) continue;
      const wgY = sim.terrain.getSurfaceHeight(w.worldX);
      const wn = sim.terrain.getSurfaceNormal(w.worldX);
      const wSlope = Math.atan2(wn.nx, -wn.ny);

      // Far-side wheel contact shadow on the back tire rut of the deeper 2.5D road
      ctx.save();
      ctx.translate(w.worldX - 9, wgY - 13);
      ctx.rotate(wSlope);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.beginPath();
      ctx.ellipse(0, 0, w.radius * 0.78, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Near-side wheel contact shadow on the front track edge
      ctx.save();
      ctx.translate(w.worldX, wgY + 1);
      ctx.rotate(wSlope);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.54)';
      ctx.beginPath();
      ctx.ellipse(0, 0, w.radius * 0.88, 4.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawHeadlightCone(
    ctx: CanvasRenderingContext2D,
    b: VehicleBody,
    cfg: VehicleConfig,
    biome: BiomeConfig
  ): void {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);

    const startX = cfg.chassisWidth * 0.46;
    const startY = -3;

    // Soft local headlamp halo glow (always subtly visible for polished lighting)
    const halo = ctx.createRadialGradient(startX, startY, 2, startX + 8, startY, 24);
    halo.addColorStop(0, 'rgba(255, 248, 195, 0.65)');
    halo.addColorStop(1, 'rgba(255, 248, 195, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(startX + 4, startY, 24, 0, Math.PI * 2);
    ctx.fill();

    // Full volumetric cone on Misty Forest & Golden Sunset
    if (biome.headlightsOn) {
      const beamLen = 310;
      const grad = ctx.createLinearGradient(startX, startY, startX + beamLen, startY);
      grad.addColorStop(
        0,
        biome.id === 'snow' ? 'rgba(224, 244, 255, 0.38)' : 'rgba(220, 246, 255, 0.34)'
      );
      grad.addColorStop(0.55, 'rgba(255, 242, 190, 0.11)');
      grad.addColorStop(1, 'rgba(255, 245, 200, 0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(startX, startY - 4.5);
      ctx.lineTo(startX + beamLen, startY - 64);
      ctx.lineTo(startX + beamLen, startY + 78);
      ctx.lineTo(startX, startY + 6.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Simulates a flowing 7-segment cloth scarf anchored to the driver's neck,
   * whipping dynamically backward with vehicle speed and wind gusts.
   */
  private updateDriverScarf(
    b: VehicleBody,
    cfg: VehicleConfig,
    dt: number,
    time: number
  ): void {
    const cos = Math.cos(b.angle);
    const sin = Math.sin(b.angle);
    const neckLX = cfg.driverHeadLocalX - 6;
    const neckLY = cfg.driverHeadLocalY + 9;
    const anchorX = b.x + neckLX * cos - neckLY * sin;
    const anchorY = b.y + neckLX * sin + neckLY * cos;

    const segCount = 7;
    const segLen = 6.6;

    if (!this.scarfInitialized || this.scarfNodes.length !== segCount) {
      this.scarfNodes = [];
      for (let i = 0; i < segCount; i++) {
        this.scarfNodes.push({ x: anchorX - i * segLen, y: anchorY + i * 1.2 });
      }
      this.scarfInitialized = true;
      return;
    }

    // If vehicle teleported (e.g. restart), snap scarf cleanly
    if (Math.hypot(this.scarfNodes[0].x - anchorX, this.scarfNodes[0].y - anchorY) > 120) {
      for (let i = 0; i < segCount; i++) {
        this.scarfNodes[i].x = anchorX - i * segLen;
        this.scarfNodes[i].y = anchorY;
      }
      this.fxPuffs.length = 0;
      return;
    }

    const clampedDt = Math.min(dt, 0.05);
    this.scarfNodes[0].x = anchorX;
    this.scarfNodes[0].y = anchorY;

    // Wind & speed-reactive trail force
    const speed = Math.hypot(b.vx, b.vy);
    const trailWindX = -Math.max(60, b.vx * 0.6 + 70);
    const trailWindY = -b.vy * 0.25 + 16;

    for (let i = 1; i < segCount; i++) {
      const node = this.scarfNodes[i];
      const prev = this.scarfNodes[i - 1];
      const flutter = Math.sin(time * (11.5 + speed * 0.028) - i * 1.1) * (30 + speed * 0.16);

      node.x += trailWindX * clampedDt;
      node.y += (trailWindY + flutter) * clampedDt;

      // Distance constraint to previous node
      const dx = node.x - prev.x;
      const dy = node.y - prev.y;
      const d = Math.hypot(dx, dy) || 0.001;
      node.x = prev.x + (dx / d) * segLen;
      node.y = prev.y + (dy / d) * segLen;
    }
  }

  /**
   * Purely visual renderer-side physics-reactive juice:
   * - Glowing exhaust smoke puffs & sparks scaled with throttle/RPM/Nitro
   * - Wheel-ground contact dirt, pebble, and dust spray (accelerating, braking, landing)
   * - Expanding ground-aligned impact dust shockwave rings + landing camera shake
   * - Spring-damped wheel mud-flap oscillation reacting to bumps & wind speed
   */
  private updateAndDrawVisualFx(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    biome: BiomeConfig,
    dt: number,
    time: number
  ): void {
    const clampedDt = Math.min(dt, 0.05);
    const b = sim.body;
    const cfg = sim.vehicleConfig;

    if (clampedDt > 0) {
      // Animate spring-damped mud-flaps reacting to suspension compression bumps & wind drag
      const suspSpan = Math.max(1, cfg.restSuspension - cfg.minSuspension);
      const rearComp = (cfg.restSuspension - b.rearWheel.extension) / suspSpan;
      const frontComp = (cfg.restSuspension - b.frontWheel.extension) / suspSpan;
      const windDragTarget = Math.max(-0.25, Math.min(0.68, b.vx * 0.0014));
      const rearCompDelta = (rearComp - this.prevRearComp) / clampedDt;
      const frontCompDelta = (frontComp - this.prevFrontComp) / clampedDt;
      this.prevRearComp = rearComp;
      this.prevFrontComp = frontComp;

      const flapStiffness = 78;
      const flapDamp = 9.5;
      this.rearFlapVel +=
        ((windDragTarget - this.rearFlapAngle) * flapStiffness -
          this.rearFlapVel * flapDamp +
          rearCompDelta * 0.55) *
        clampedDt;
      this.frontFlapVel +=
        ((windDragTarget - this.frontFlapAngle) * flapStiffness -
          this.frontFlapVel * flapDamp +
          frontCompDelta * 0.55) *
        clampedDt;
      this.rearFlapAngle = Math.max(-0.4, Math.min(0.95, this.rearFlapAngle + this.rearFlapVel * clampedDt));
      this.frontFlapAngle = Math.max(-0.4, Math.min(0.95, this.frontFlapAngle + this.frontFlapVel * clampedDt));

      // Detect airborne duration & big jump landings
      const anyGrounded = b.rearWheel.grounded || b.frontWheel.grounded;
      if (!anyGrounded) {
        this.airborneTimer += clampedDt;
      }

      const rearJustLanded = b.rearWheel.grounded && !this.prevRearGrounded;
      const frontJustLanded = b.frontWheel.grounded && !this.prevFrontGrounded;

      if ((rearJustLanded || frontJustLanded) && (this.airborneTimer > 0.32 || this.prevBodyVy > 165)) {
        const impactStrength = Math.min(
          1,
          Math.max(this.airborneTimer * 0.72, (this.prevBodyVy - 130) / 360)
        );
        // Subtle tactile landing screen-shake!
        this.landingShake = Math.max(this.landingShake, 0.28 + impactStrength * 0.58);

        // Emit expanding ground-aligned impact dust rings + pebbles + dust burst at each landing wheel
        for (const w of [b.rearWheel, b.frontWheel]) {
          if (!w.grounded) continue;
          const groundY = sim.terrain.getSurfaceHeight(w.worldX);
          const norm = sim.terrain.getSurfaceNormal(w.worldX);
          const slopeAngle = Math.atan2(norm.nx, -norm.ny);

          if (this.impactRings.length < 10) {
            this.impactRings.push({
              x: w.worldX,
              y: groundY + 1,
              angle: slopeAngle,
              life: 0,
              maxLife: 0.42 + impactStrength * 0.22,
              maxRx: 34 + impactStrength * 44,
              color:
                biome.id === 'desert'
                  ? '#FDBA74'
                  : biome.id === 'snow'
                    ? '#E0F2FE'
                    : '#E7DEC8',
            });
          }

          // Burst of radial dirt clods, pebbles, and dust clouds from wheel contact point
          const burstCount = Math.round(5 + impactStrength * 7);
          for (let k = 0; k < burstCount && this.fxPuffs.length < 78; k++) {
            const side = k % 2 === 0 ? -1 : 1;
            const isDust = k % 3 === 0;
            const isPebble = k % 3 === 1;
            this.fxPuffs.push({
              x: w.worldX + side * (4 + Math.random() * 8),
              y: groundY - 1,
              vx: side * (55 + Math.random() * 115 * (0.6 + impactStrength)) + b.vx * 0.15,
              vy: -(60 + Math.random() * 145 * (0.6 + impactStrength)),
              life: 0,
              maxLife: isDust ? 0.48 + Math.random() * 0.28 : 0.36 + Math.random() * 0.24,
              size: isDust ? 5 + impactStrength * 5 : isPebble ? 2.1 + Math.random() * 2.2 : 2.6 + Math.random() * 2.6,
              endSize: isDust ? 16 + impactStrength * 12 : 1.1,
              color: isDust
                ? biome.id === 'desert'
                  ? '#FDE68A'
                  : biome.id === 'snow'
                    ? '#F0F9FF'
                    : '#D6CFC2'
                : isPebble
                  ? biome.rockColor
                  : biome.dirtTop,
              alpha: isDust ? 0.5 : 0.92,
              kind: isDust ? 'dust' : isPebble ? 'pebble' : 'mud',
            });
          }
        }
        this.airborneTimer = 0;
      } else if (anyGrounded) {
        this.airborneTimer = 0;
      }

      if (!b.crashed && sim.fuel > 0) {
        const throttle = Math.max(0, Math.min(1, b.throttleSmooth));
        const rpm = Math.max(0.1, Math.min(1, b.rpm));
        const cos = Math.cos(b.angle);
        const sin = Math.sin(b.angle);

        // 1. Glowing exhaust puffs & hot Nitro/throttle sparks scaled with throttle & RPM
        this.exhaustCooldown -= clampedDt;
        const spawnInterval = b.nitroActive ? 0.028 : Math.max(0.045, 0.2 - throttle * 0.14 - rpm * 0.04);
        if (this.exhaustCooldown <= 0 && this.fxPuffs.length < 78) {
          this.exhaustCooldown = spawnInterval;
          const exLX = -cfg.chassisWidth * 0.5 - 9;
          const exLY = 5.5;
          const exX = b.x + exLX * cos - exLY * sin;
          const exY = b.y + exLX * sin + exLY * cos;
          const puffBoost = 0.72 + throttle * 0.95 + (b.nitroActive ? 0.45 : 0);

          this.fxPuffs.push({
            x: exX,
            y: exY,
            vx: b.vx * 0.22 - (44 + throttle * 88 + (b.nitroActive ? 110 : 0)) * cos + (Math.random() - 0.5) * 18,
            vy: b.vy * 0.18 - (22 + throttle * 24) - Math.random() * 14,
            life: 0,
            maxLife: b.nitroActive ? 0.34 : 0.42 + throttle * 0.32,
            size: 3.6 * puffBoost,
            endSize: (10 + throttle * 10) * puffBoost,
            color: b.nitroActive
              ? Math.random() > 0.4
                ? '#38BDF8'
                : '#E0F2FE'
              : throttle > 0.72
              ? '#FED7AA'
              : '#CBD5E1',
            alpha: b.nitroActive ? 0.62 : 0.28 + throttle * 0.34,
            kind: 'exhaust',
          });

          // Emit hot embers/sparks when throttling hard or Nitro boosting
          if ((b.nitroActive || throttle > 0.62) && this.fxPuffs.length < 78) {
            this.fxPuffs.push({
              x: exX - cos * 4,
              y: exY - sin * 4,
              vx: b.vx * 0.15 - (120 + Math.random() * 130) * cos + (Math.random() - 0.5) * 42,
              vy: b.vy * 0.15 - (120 + Math.random() * 130) * sin + (Math.random() - 0.5) * 42,
              life: 0,
              maxLife: 0.18 + Math.random() * 0.16,
              size: b.nitroActive ? 2.8 : 2.1,
              endSize: 0.4,
              color: b.nitroActive ? '#7DD3FC' : '#FDBA74',
              alpha: 0.95,
              kind: 'spark',
            });
          }
        }

        // 2. Tire-ground contact dirt, pebble & dust spray on acceleration AND hard braking
        this.mudCooldown -= clampedDt;
        const speed = Math.abs(b.vx);
        const accelX = (b.vx - this.prevBodyVx) / clampedDt;
        const isHardBraking = b.vx > 70 && accelX < -130;
        const isAccelerating = throttle > 0.35 && speed > 28;
        if (this.mudCooldown <= 0 && (isAccelerating || isHardBraking || speed > 85) && this.fxPuffs.length < 78) {
          this.mudCooldown = isHardBraking ? 0.032 : Math.max(0.035, 0.105 - speed * 0.00018);
          const sprayDir = isHardBraking ? 1 : b.vx >= 0 ? -1 : 1;
          for (const w of [b.rearWheel, b.frontWheel]) {
            if (!w.grounded) continue;
            if (sim.terrain.getBridgeAt(w.worldX)) continue;
            const groundY = sim.terrain.getSurfaceHeight(w.worldX);
            const contactX = w.worldX + sprayDir * (w.radius * 0.22);
            const contactY = groundY - 1;

            const roll = Math.random();
            const isDust = roll < 0.34;
            const isPebble = roll >= 0.34 && roll < 0.64;

            this.fxPuffs.push({
              x: contactX,
              y: contactY,
              vx: sprayDir * (48 + speed * 0.36 + Math.random() * 68),
              vy: -(48 + speed * 0.2 + Math.random() * 78),
              life: 0,
              maxLife: isDust ? 0.42 + Math.random() * 0.22 : 0.34 + Math.random() * 0.24,
              size: isDust ? 4.2 + Math.random() * 3.5 : isPebble ? 1.9 + Math.random() * 1.9 : 2.3 + Math.random() * 2.4,
              endSize: isDust ? 12 + Math.random() * 6 : 1.0,
              color: isDust
                ? biome.id === 'desert'
                  ? '#FDE68A'
                  : biome.id === 'snow'
                    ? '#F0F9FF'
                    : '#D6CFC2'
                : isPebble
                  ? biome.rockColor
                : Math.random() > 0.4
                ? biome.dirtTop
                : biome.dirtDeep,
              alpha: isDust ? 0.42 : 0.92,
              kind: isDust ? 'dust' : isPebble ? 'pebble' : 'mud',
            });
          }
        }
      }

      this.prevRearGrounded = b.rearWheel.grounded;
      this.prevFrontGrounded = b.frontWheel.grounded;
      this.prevBodyVx = b.vx;
      this.prevBodyVy = b.vy;
    }

    // Render expanding ground impact dust shockwave rings first (beneath tires/particles)
    for (let i = this.impactRings.length - 1; i >= 0; i--) {
      const ring = this.impactRings[i];
      if (clampedDt > 0) {
        ring.life += clampedDt;
        if (ring.life >= ring.maxLife) {
          this.impactRings.splice(i, 1);
          continue;
        }
      }
      const frac = ring.life / ring.maxLife;
      const easeOut = 1 - (1 - frac) * (1 - frac);
      const rx = 10 + ring.maxRx * easeOut;
      const ry = Math.max(3, rx * 0.22);
      const alpha = (1 - frac) * 0.62;

      ctx.save();
      ctx.translate(ring.x, ring.y);
      ctx.rotate(ring.angle);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = Math.max(1.2, 4.2 * (1 - frac));
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Integrate & render visual puffs (exhaust, sparks, dust, pebbles, mud)
    for (let i = this.fxPuffs.length - 1; i >= 0; i--) {
      const p = this.fxPuffs[i];
      if (clampedDt > 0) {
        p.life += clampedDt;
        if (p.life >= p.maxLife) {
          this.fxPuffs.splice(i, 1);
          continue;
        }
        p.x += p.vx * clampedDt;
        p.y += p.vy * clampedDt;
        if (p.kind === 'mud' || p.kind === 'pebble') {
          p.vy += 450 * clampedDt;
        } else if (p.kind === 'dust') {
          p.vx *= 0.93;
          p.vy *= 0.92;
          p.vy -= 12 * clampedDt;
        } else if (p.kind === 'spark') {
          p.vx *= 0.94;
          p.vy *= 0.94;
        } else {
          p.vx *= 0.95;
          p.vy -= 16 * clampedDt;
        }
      }

      const frac = p.life / p.maxLife;
      const sz = p.size + (p.endSize - p.size) * frac;
      const alpha = p.alpha * (1 - frac);
      if (alpha <= 0.02 || sz <= 0.3) continue;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.kind === 'exhaust' || p.kind === 'dust') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, sz, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'spark') {
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillRect(-sz * 2.2, -sz * 0.45, sz * 4.4, sz * 0.9);
      } else if (p.kind === 'pebble') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, sz, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.translate(p.x, p.y);
        ctx.rotate(frac * 5 + p.vx * 0.02);
        ctx.fillRect(-sz * 0.8, -sz * 0.6, sz * 1.6, sz * 1.2);
      }
      ctx.restore();
    }

    // Subtle aerodynamic wind-trail ribbons around the car when moving fast or using Nitro
    if (!b.crashed && (b.speedKmh > 52 || b.nitroActive)) {
      const intensity = b.nitroActive
        ? 0.72
        : Math.min(0.55, (b.speedKmh - 52) / 95);
      const cos = Math.cos(b.angle);
      const sin = Math.sin(b.angle);
      const trailLen = 36 + intensity * 68;
      ctx.save();
      ctx.strokeStyle = b.nitroActive ? '#7DD3FC' : '#FFFFFF';
      ctx.lineCap = 'round';
      const anchorOffsets = [
        [-cfg.chassisWidth * 0.25, cfg.roofLocalY - 4],
        [-cfg.chassisWidth * 0.42, -cfg.chassisHeight * 0.48],
        [cfg.chassisWidth * 0.15, cfg.roofLocalY - 12],
      ];
      for (let i = 0; i < anchorOffsets.length; i++) {
        const [lx, ly] = anchorOffsets[i];
        const shimmer = 0.65 + 0.35 * Math.sin(time * 22 + i * 2.1);
        const sx = b.x + lx * cos - ly * sin;
        const sy = b.y + lx * sin + ly * cos;
        const len = trailLen * (0.75 + (i % 2) * 0.35) * shimmer;
        ctx.globalAlpha = intensity * (i === 0 ? 0.55 : 0.36);
        ctx.lineWidth = b.nitroActive ? 2.4 : 1.7;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - cos * len, sy - sin * len + Math.sin(time * 16 + i) * 2.5);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawScarfWorld(ctx: CanvasRenderingContext2D, cfg: VehicleConfig): void {
    if (!this.scarfInitialized || this.scarfNodes.length < 2) return;
    const scarfMain = cfg.id === 'monster' ? '#FACC15' : cfg.id === 'rally' ? '#F43F5E' : '#EF4444';
    const scarfHighlight = cfg.id === 'monster' ? '#FEF08A' : '#FCA5A5';

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Tapered dark outline + cloth body along scarf segments
    for (let i = 0; i < this.scarfNodes.length - 1; i++) {
      const a = this.scarfNodes[i];
      const b = this.scarfNodes[i + 1];
      const taper = 1 - (i / this.scarfNodes.length) * 0.42;

      ctx.strokeStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.lineWidth = 7.6 * taper;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.strokeStyle = scarfMain;
      ctx.lineWidth = 5.2 * taper;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.strokeStyle = scarfHighlight;
      ctx.lineWidth = 1.6 * taper;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - 1);
      ctx.lineTo(b.x, b.y - 1);
      ctx.stroke();
    }

    // Fluttering secondary tail tip for expressive Alto-style silhouette
    const last = this.scarfNodes[this.scarfNodes.length - 1];
    const prev = this.scarfNodes[this.scarfNodes.length - 2];
    const tx = last.x - prev.x;
    const ty = last.y - prev.y;
    ctx.strokeStyle = scarfMain;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y + 1.5);
    ctx.lineTo(last.x + tx * 0.45, last.y + ty * 0.45 + 3.5);
    ctx.stroke();

    ctx.restore();
  }

  public drawVehicle(
    ctx: CanvasRenderingContext2D,
    b: VehicleBody,
    cfg: VehicleConfig,
    equippedGadget: string,
    time: number,
    drawLiveScarf = false,
    skinId: VehicleSkinId = 'stock',
    squashX = 1,
    squashY = 1,
    rimHex = '#FFF7D6',
    driverMood: 'normal' | 'focused' | 'airborne' | 'nitro' | 'victory' = 'normal',
    impactFlash = 0,
    impactFlashColor = '#FACC15'
  ): void {
    const cos = Math.cos(b.angle);
    const sin = Math.sin(b.angle);
    // Consistent 2.5D far-side vehicle offset (rotated with chassis so flips & wheelies stay 3D-accurate!)
    const farOffLocalX = -8.5;
    const farOffLocalY = -9.5;
    const farWorldDX = farOffLocalX * cos - farOffLocalY * sin;
    const farWorldDY = farOffLocalX * sin + farOffLocalY * cos;

    // Coin Magnet pulse aura
    if (equippedGadget === 'magnet' && !b.crashed) {
      const pulse = (time * 1.4) % 1;
      ctx.save();
      ctx.strokeStyle = `rgba(251, 191, 36, ${(1 - pulse) * 0.42})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(b.x, b.y - 6, 48 + pulse * 82, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 0. 2.5D Far-Side (Background) Darkened Wheels + Transverse Axle Tubes
    this.drawFarWheel(ctx, b.rearWheel, cfg.id, farWorldDX, farWorldDY);
    this.drawFarWheel(ctx, b.frontWheel, cfg.id, farWorldDX, farWorldDY);

    // Darkened steel axle cross-bars linking far-side wheels to near-side hubs
    ctx.save();
    ctx.strokeStyle = '#0B0F17';
    ctx.lineWidth = cfg.id === 'monster' ? 7 : 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(b.rearWheel.worldX + farWorldDX, b.rearWheel.worldY + farWorldDY);
    ctx.lineTo(b.rearWheel.worldX, b.rearWheel.worldY);
    ctx.moveTo(b.frontWheel.worldX + farWorldDX, b.frontWheel.worldY + farWorldDY);
    ctx.lineTo(b.frontWheel.worldX, b.frontWheel.worldY);
    ctx.stroke();
    ctx.restore();

    // 1. Shining Metallic Coil-Over Suspension Struts & Wishbone Arms
    const drawStrut = (w: WheelState) => {
      const mountX = b.x + w.localMountX * cos - (w.localMountY - 8) * sin;
      const mountY = b.y + w.localMountX * sin + (w.localMountY - 8) * cos;
      const armRootX = b.x + w.localMountX * 0.24 * cos - (w.localMountY + 4) * sin;
      const armRootY = b.y + w.localMountX * 0.24 * sin + (w.localMountY + 4) * cos;

      // Reinforced lower trailing arm + steel highlight
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(armRootX, armRootY);
      ctx.lineTo(w.worldX, w.worldY);
      ctx.stroke();

      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(armRootX, armRootY - 1);
      ctx.lineTo(w.worldX, w.worldY - 1);
      ctx.stroke();

      const dx = w.worldX - mountX;
      const dy = w.worldY - mountY;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const px = -uy;
      const py = ux;

      // Upper hydraulic shock tube (dark steel)
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 6.4;
      ctx.beginPath();
      ctx.moveTo(mountX, mountY);
      ctx.lineTo(mountX + ux * len * 0.46, mountY + uy * len * 0.46);
      ctx.stroke();

      // External piggyback nitrogen reservoir cylinder alongside upper coilover shock
      const resOffsetX = px * 7.2;
      const resOffsetY = py * 7.2;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 6.2;
      ctx.beginPath();
      ctx.moveTo(mountX + ux * 4 + resOffsetX, mountY + uy * 4 + resOffsetY);
      ctx.lineTo(mountX + ux * len * 0.36 + resOffsetX, mountY + uy * len * 0.36 + resOffsetY);
      ctx.stroke();
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(mountX + ux * 4.5 + resOffsetX, mountY + uy * 4.5 + resOffsetY);
      ctx.lineTo(mountX + ux * len * 0.35 + resOffsetX, mountY + uy * len * 0.35 + resOffsetY);
      ctx.stroke();
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(mountX + ux * 5 + resOffsetX + px * 0.9, mountY + uy * 5 + resOffsetY + py * 0.9);
      ctx.lineTo(mountX + ux * len * 0.33 + resOffsetX + px * 0.9, mountY + uy * len * 0.33 + resOffsetY + py * 0.9);
      ctx.stroke();

      // Lower gleaming chrome damper piston shaft
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(mountX + ux * len * 0.4, mountY + uy * len * 0.4);
      ctx.lineTo(w.worldX, w.worldY);
      ctx.stroke();

      // Bright specular chrome streak on piston
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(mountX + ux * len * 0.44 + px, mountY + uy * len * 0.44 + py);
      ctx.lineTo(w.worldX + px, w.worldY + py);
      ctx.stroke();

      // Dynamic shining coil-over spring (outer shadow + vivid metallic coil + bright sheen)
      const coils = 5;
      const coilW = cfg.id === 'monster' ? 9 : 7.2;
      const traceCoil = () => {
        ctx.beginPath();
        ctx.moveTo(mountX + ux * 5, mountY + uy * 5);
        for (let i = 1; i <= coils * 2 - 1; i++) {
          const frac = (i / (coils * 2)) * 0.76 + 0.12;
          const side = i % 2 === 0 ? 1 : -1;
          ctx.lineTo(
            mountX + ux * len * frac + px * coilW * side,
            mountY + uy * len * frac + py * coilW * side
          );
        }
        ctx.lineTo(w.worldX - ux * 5, w.worldY - uy * 5);
      };

      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 4.6;
      traceCoil();
      ctx.stroke();

      ctx.strokeStyle = cfg.accentColor;
      ctx.lineWidth = 2.8;
      traceCoil();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
      ctx.lineWidth = 0.9;
      traceCoil();
      ctx.stroke();

      // Upper shock mount bolt collar
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mountX, mountY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#CBD5E1';
      ctx.beginPath();
      ctx.arc(mountX, mountY, 1.8, 0, Math.PI * 2);
      ctx.fill();
    };

    drawStrut(b.rearWheel);
    drawStrut(b.frontWheel);

    // 2. Trailing Driver Cloth Scarf (rendered in world space right behind driver)
    if (drawLiveScarf) {
      this.drawScarfWorld(ctx, cfg);
    }

    // 3. Chassis + Far-Side Roll-Cage + Expressive Anime Driver + Cel Rim Light + Squash & Stretch
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    if (Math.abs(squashX - 1) > 0.004 || Math.abs(squashY - 1) > 0.004) {
      ctx.scale(squashX, squashY);
    }

    if ((equippedGadget === 'glider' || cfg.id === 'peak_rocket') && b.gliderDeploy > 0.03) {
      this.drawGliderWings(ctx, cfg, b.gliderDeploy);
    }

    // Dynamic glowing exhaust flames shooting from tailpipe (orange throttle / electric blue Nitro burst)
    if (drawLiveScarf && !b.crashed && (b.nitroActive || b.throttleSmooth > 0.32)) {
      this.drawExhaustFlame(ctx, cfg, b.throttleSmooth, b.rpm, b.nitroActive, time);
    }

    // Animated spring-bouncing rubber mud-flaps mounted behind wheel arches
    this.drawMudFlaps(ctx, cfg, drawLiveScarf ? this.rearFlapAngle : 0.06, drawLiveScarf ? this.frontFlapAngle : 0.06);

    // 2.5D Darkened Far-Side Rear Roll-Cage / Cabin Frame behind driver so driver sits inside 3D volume
    this.drawFarRollCage(ctx, cfg);

    this.drawDriver(ctx, cfg, b.headBobAngle, b.throttleSmooth, b.crashed, driverMood, rimHex, time);
    this.drawChassisByType(ctx, cfg, equippedGadget === 'nitro', b.angle);
    if (skinId !== 'stock') {
      this.drawSkinDecal(ctx, cfg, skinId);
    }
    this.drawVehicleCelRimLight(ctx, cfg, rimHex, b.nitroActive, impactFlash, impactFlashColor);

    ctx.restore();

    // 4. Near-Side Rugged Deep-Tread Tires with Slotted Disc Brakes, Motion-Blur Arcs & Landing Squish
    const isHardBraking = b.throttleSmooth < -0.25 && b.speedKmh > 22 && !b.airborne;
    this.drawWheel(ctx, b.rearWheel, cfg.id, squashX, squashY, b.speedKmh, isHardBraking);
    this.drawWheel(ctx, b.frontWheel, cfg.id, squashX, squashY, b.speedKmh, isHardBraking);
  }

  /**
   * Anime Cel-Shading Rim Light + Crisp Top Highlight Slash + 2-Frame Impact Flash Accent
   */
  private drawVehicleCelRimLight(
    ctx: CanvasRenderingContext2D,
    cfg: VehicleConfig,
    rimHex: string,
    nitroActive: boolean,
    impactFlash: number,
    impactFlashColor: string
  ): void {
    const hw = cfg.chassisWidth * 0.48;
    const hh = cfg.chassisHeight * 0.46;
    const activeRim = nitroActive ? '#38BDF8' : impactFlash > 0.25 ? impactFlashColor : rimHex;

    ctx.save();
    // Crisp cel-shaded lower underbody shadow band (gives hand-inked 2-tone cartoon volume)
    ctx.fillStyle = 'rgba(7, 11, 20, 0.26)';
    ctx.beginPath();
    ctx.roundRect(-hw * 0.88, hh * 0.16, hw * 1.76, hh * 0.46, 3);
    ctx.fill();

    // Razor-sharp backlit anime Rim Light along the upper hood/fender silhouette
    ctx.strokeStyle = activeRim;
    ctx.globalAlpha = nitroActive ? 0.92 : Math.min(0.95, 0.62 + impactFlash * 0.35);
    ctx.lineWidth = nitroActive ? 2.6 : 1.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-hw * 0.78, -hh * 0.56);
    ctx.quadraticCurveTo(0, -hh * 0.82, hw * 0.84, -hh * 0.28);
    ctx.stroke();

    // Crisp diagonal anime gloss slash across side door panel
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.moveTo(-hw * 0.24, -hh * 0.32);
    ctx.lineTo(-hw * 0.04, -hh * 0.32);
    ctx.lineTo(-hw * 0.22, hh * 0.42);
    ctx.lineTo(-hw * 0.42, hh * 0.42);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.moveTo(hw * 0.04, -hh * 0.3);
    ctx.lineTo(hw * 0.13, -hh * 0.3);
    ctx.lineTo(-hw * 0.04, hh * 0.4);
    ctx.lineTo(-hw * 0.13, hh * 0.4);
    ctx.closePath();
    ctx.fill();

    // Crisp ink accent underline
    ctx.strokeStyle = '#070B12';
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.82, hh * 0.62);
    ctx.lineTo(hw * 0.84, hh * 0.58);
    ctx.stroke();
    ctx.restore();
  }

  private drawSkinDecal(
    ctx: CanvasRenderingContext2D,
    cfg: VehicleConfig,
    skinId: VehicleSkinId
  ): void {
    const skin = VEHICLE_SKINS[skinId];
    if (!skin || skin.stripeStyle === 'none') return;
    const accent = skin.accentColor ?? cfg.accentColor;
    const hw = cfg.chassisWidth * 0.42;
    const yMid = 1;

    ctx.save();
    if (skin.stripeStyle === 'racing_stripe') {
      // Twin dynamic slanted motorsport racing stripes
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.72, yMid + 4);
      ctx.lineTo(hw * 0.85, yMid - 4);
      ctx.lineTo(hw * 0.92, yMid + 1);
      ctx.lineTo(-hw * 0.65, yMid + 9);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(-hw * 0.55, yMid + 10, hw * 1.25, 2);
    } else if (skin.stripeStyle === 'cyber_bolt') {
      // Sharp neon lightning bolt along the chassis door
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-hw * 0.75, yMid + 6);
      ctx.lineTo(-hw * 0.12, yMid - 3);
      ctx.lineTo(hw * 0.08, yMid + 4);
      ctx.lineTo(hw * 0.78, yMid - 5);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else if (skin.stripeStyle === 'camo_band') {
      // Rugged tactical chevron camo patches
      ctx.fillStyle = 'rgba(28, 25, 23, 0.45)';
      ctx.beginPath();
      ctx.roundRect(-hw * 0.62, yMid - 3, hw * 0.44, 9, 3);
      ctx.roundRect(hw * 0.05, yMid + 1, hw * 0.48, 8, 3);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(-hw * 0.7, yMid + 9, hw * 1.35, 2.2);
    } else if (skin.stripeStyle === 'gold_trim') {
      // Royal gold wing emblem + champagne pinstripe
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.78, yMid + 3);
      ctx.lineTo(hw * 0.82, yMid + 3);
      ctx.stroke();
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.moveTo(0, yMid - 6);
      ctx.lineTo(9, yMid + 3);
      ctx.lineTo(0, yMid + 8);
      ctx.lineTo(-9, yMid + 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * 2.5D Far-Side (Background) darkened tire offset behind the vehicle chassis for genuine 4-wheel volume.
   */
  private drawFarWheel(
    ctx: CanvasRenderingContext2D,
    w: WheelState,
    vehicleId: VehicleId,
    offsetX: number,
    offsetY: number
  ): void {
    ctx.save();
    ctx.translate(w.worldX + offsetX, w.worldY + offsetY);
    ctx.scale(0.94, 0.94);

    const r = w.radius;
    const lugCount = vehicleId === 'monster' ? 14 : 11;
    const rimR = r * 0.54;

    ctx.rotate(w.spinAngle);

    // Shadowed far-side tread lugs
    ctx.fillStyle = '#070A0F';
    for (let i = 0; i < lugCount; i++) {
      const a = (i / lugCount) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.roundRect(r - 4.2, -3.6, 5.8, 7.2, 1.4);
      ctx.fill();
      ctx.restore();
    }

    // Darkened rubber carcass
    ctx.fillStyle = '#11161E';
    ctx.strokeStyle = '#05070A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Recessed shadowed inner rim
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(0, 0, rimR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, rimR * 0.78, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * 2.5D Darkened Far-Side Roll-Cage & Cabin Back-Frame rendered behind the driver for true cockpit depth.
   */
  private drawFarRollCage(ctx: CanvasRenderingContext2D, cfg: VehicleConfig): void {
    const dx = -7.5;
    const dy = -6.5;

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (cfg.id === 'buggy') {
      // Far-side darkened tubular steel roll-cage + cross-roof tie bars linking far & near cages
      ctx.strokeStyle = '#0B1018';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-36 + dx, -11 + dy);
      ctx.lineTo(-22 + dx, cfg.roofLocalY + dy);
      ctx.lineTo(13 + dx, cfg.roofLocalY + dy);
      ctx.lineTo(31 + dx, -8 + dy);
      ctx.moveTo(-6 + dx, cfg.roofLocalY + dy);
      ctx.lineTo(-14 + dx, -12 + dy);
      // Transverse 3D roof cross-bars connecting far cage to front cage
      ctx.moveTo(-22 + dx, cfg.roofLocalY + dy);
      ctx.lineTo(-22, cfg.roofLocalY);
      ctx.moveTo(13 + dx, cfg.roofLocalY + dy);
      ctx.lineTo(13, cfg.roofLocalY);
      ctx.stroke();

      ctx.strokeStyle = '#2A3444';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    } else if (cfg.id === 'rally') {
      // Far-side darkened rear wing endplate & roof edge extruded into depth
      const hw = cfg.chassisWidth * 0.5;
      ctx.fillStyle = '#1E3A8A';
      ctx.strokeStyle = '#0B111A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-hw + 4 + dx, -18 + dy);
      ctx.lineTo(-hw - 9 + dx, -33 + dy);
      ctx.lineTo(-hw + 9 + dx, -31 + dy);
      ctx.lineTo(-hw + 14 + dx, -18 + dy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Extruded 3D roof & rear deck thickness behind driver
      ctx.fillStyle = '#2563EB';
      ctx.beginPath();
      ctx.moveTo(-26, -16);
      ctx.lineTo(-26 + dx, -16 + dy);
      ctx.lineTo(-12 + dx, cfg.roofLocalY + dy);
      ctx.lineTo(14 + dx, cfg.roofLocalY + dy);
      ctx.lineTo(31 + dx, -13 + dy);
      ctx.lineTo(31, -13);
      ctx.lineTo(14, cfg.roofLocalY);
      ctx.lineTo(-12, cfg.roofLocalY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Monster truck far-side bed roll-bar + 3D cab roof overhang
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.moveTo(-36 + dx, -15 + dy);
      ctx.lineTo(-18 + dx, cfg.roofLocalY + 2 + dy);
      ctx.moveTo(-18 + dx, cfg.roofLocalY + 2 + dy);
      ctx.lineTo(-18, cfg.roofLocalY + 2);
      ctx.stroke();
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawExhaustFlame(
    ctx: CanvasRenderingContext2D,
    cfg: VehicleConfig,
    throttle: number,
    rpm: number,
    nitroActive: boolean,
    time: number
  ): void {
    const hw = cfg.chassisWidth * 0.5;
    const tipX = -hw - 8;
    const tipY = 5.7;
    const flicker = 0.82 + 0.28 * Math.sin(time * 58) + 0.14 * Math.cos(time * 91);
    const power = nitroActive ? 1.45 : Math.max(0, (throttle - 0.3) * 1.1 + rpm * 0.35);
    const len = (nitroActive ? 36 : 16) * power * flicker;
    const halfH = (nitroActive ? 8.5 : 4.6) * Math.min(1.25, 0.75 + power * 0.4);
    if (len < 3) return;

    ctx.save();
    ctx.translate(tipX, tipY);

    // Soft glowing tailpipe aura halo
    const glowR = nitroActive ? 28 : 16;
    const aura = ctx.createRadialGradient(-4, 0, 2, -6, 0, glowR);
    if (nitroActive) {
      aura.addColorStop(0, 'rgba(56, 189, 248, 0.78)');
      aura.addColorStop(0.55, 'rgba(14, 165, 233, 0.28)');
      aura.addColorStop(1, 'rgba(14, 165, 233, 0)');
    } else {
      aura.addColorStop(0, 'rgba(251, 146, 60, 0.65)');
      aura.addColorStop(0.55, 'rgba(234, 88, 12, 0.22)');
      aura.addColorStop(1, 'rgba(234, 88, 12, 0)');
    }
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(-6, 0, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Outer flame cone (electric blue for Nitro, fiery orange-red for gas throttle)
    ctx.fillStyle = nitroActive ? '#0EA5E9' : '#EA580C';
    ctx.beginPath();
    ctx.moveTo(1, -halfH * 0.65);
    ctx.quadraticCurveTo(-len * 0.55, -halfH * 1.15, -len, 0);
    ctx.quadraticCurveTo(-len * 0.55, halfH * 1.15, 1, halfH * 0.65);
    ctx.closePath();
    ctx.fill();

    // Mid flame plasma tongue
    ctx.fillStyle = nitroActive ? '#7DD3FC' : '#FACC15';
    ctx.beginPath();
    ctx.moveTo(1, -halfH * 0.42);
    ctx.quadraticCurveTo(-len * 0.38, -halfH * 0.72, -len * 0.7, 0);
    ctx.quadraticCurveTo(-len * 0.38, halfH * 0.72, 1, halfH * 0.42);
    ctx.closePath();
    ctx.fill();

    // Hot white inner jet core
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(1, -halfH * 0.22);
    ctx.lineTo(-len * 0.38, 0);
    ctx.lineTo(1, halfH * 0.22);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private drawMudFlaps(
    ctx: CanvasRenderingContext2D,
    cfg: VehicleConfig,
    rearSwing: number,
    frontSwing: number
  ): void {
    const drawFlap = (anchorX: number, anchorY: number, swing: number) => {
      ctx.save();
      ctx.translate(anchorX, anchorY);
      ctx.rotate(swing);
      ctx.fillStyle = '#181E27';
      ctx.strokeStyle = '#090D14';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-3.5, 0, 5.5, 13, 1.8);
      ctx.fill();
      ctx.stroke();
      // Subtle rally reflector stripe at bottom of mud-flap
      ctx.fillStyle = cfg.accentColor;
      ctx.fillRect(-2.4, 9.5, 3.2, 2);
      ctx.restore();
    };

    const hw = cfg.chassisWidth * 0.5;
    drawFlap(-hw + 3, 9, rearSwing);
    drawFlap(hw * 0.22, 10, frontSwing);
  }

  private drawGliderWings(
    ctx: CanvasRenderingContext2D,
    cfg: VehicleConfig,
    deploy: number
  ): void {
    const wingY = cfg.roofLocalY - 12 * deploy;
    const span = 34 + 36 * deploy;
    ctx.save();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-12, cfg.roofLocalY + 6);
    ctx.lineTo(-8, wingY);
    ctx.moveTo(10, cfg.roofLocalY + 6);
    ctx.lineTo(12, wingY);
    ctx.stroke();

    const wingGrad = ctx.createLinearGradient(-span, wingY - 10, span, wingY + 10);
    wingGrad.addColorStop(0, '#059669');
    wingGrad.addColorStop(0.5, '#34D399');
    wingGrad.addColorStop(1, '#10B981');
    ctx.fillStyle = wingGrad;
    ctx.strokeStyle = '#064E3B';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-span, wingY + 4);
    ctx.quadraticCurveTo(0, wingY - 12 * deploy, span * 0.8, wingY + 1);
    ctx.lineTo(span * 0.66, wingY + 8);
    ctx.quadraticCurveTo(0, wingY - 1, -span * 0.9, wingY + 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawDriver(
    ctx: CanvasRenderingContext2D,
    cfg: VehicleConfig,
    headBob: number,
    throttleSmooth: number,
    crashed: boolean,
    mood: 'normal' | 'focused' | 'airborne' | 'nitro' | 'victory' = 'normal',
    rimHex = '#FFF7D6',
    time = 0
  ): void {
    const hx = cfg.driverHeadLocalX;
    const hy = cfg.driverHeadLocalY;
    const moodLean =
      mood === 'nitro' ? 0.14 : mood === 'focused' ? 0.08 : mood === 'airborne' ? -0.1 : mood === 'victory' ? -0.06 : 0;
    const lean = crashed ? 0.28 : moodLean - throttleSmooth * 0.07 + headBob * 0.16;
    const scarfColor =
      cfg.id === 'monster' ? '#FACC15' : cfg.id === 'rally' ? '#F43F5E' : '#EF4444';

    // 1. Contoured Carbon-Fiber Racing Bucket Seat behind driver
    ctx.save();
    const seatGrad = ctx.createLinearGradient(hx - 17, hy - 8, hx - 3, hy + 28);
    seatGrad.addColorStop(0, '#334155');
    seatGrad.addColorStop(0.5, '#1E293B');
    seatGrad.addColorStop(1, '#090E16');
    ctx.fillStyle = seatGrad;
    ctx.strokeStyle = '#070B12';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hx - 14.5, hy - 9);
    ctx.quadraticCurveTo(hx - 8, hy - 10, hx - 7.5, hy - 3);
    ctx.lineTo(hx - 6.5, hy + 25);
    ctx.lineTo(hx - 14.5, hy + 25);
    ctx.quadraticCurveTo(hx - 17.5, hy + 8, hx - 14.5, hy - 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Seat bolster highlight + harness slot grommet
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.25)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(hx - 13.5, hy - 7);
    ctx.quadraticCurveTo(hx - 15.2, hy + 7, hx - 13.2, hy + 22);
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.roundRect(hx - 12.2, hy + 3.5, 4, 2.2, 1);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 2. Visible Angled Cockpit Steering Column & Racing Steering Wheel
    const wheelX = hx + 20.5;
    const wheelY = hy + 13.5;
    ctx.save();
    // Steering column shaft
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 3.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(wheelX + 8.5, wheelY + 5.5);
    ctx.lineTo(wheelX - 1.5, wheelY - 0.5);
    ctx.stroke();
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(wheelX + 7.5, wheelY + 4.4);
    ctx.lineTo(wheelX - 0.5, wheelY - 0.4);
    ctx.stroke();

    // Tilted sport steering wheel rim (side-3/4 oval view)
    ctx.translate(wheelX, wheelY);
    ctx.rotate(-0.52);
    ctx.strokeStyle = '#090D14';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.2, 8.6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.2, 8.6, 0, -Math.PI * 0.7, Math.PI * 0.35);
    ctx.stroke();
    // Top amber center-marker strip on racing steering wheel
    ctx.strokeStyle = cfg.accentColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-0.5, -8.5);
    ctx.lineTo(1.2, -8.3);
    ctx.stroke();
    ctx.restore();

    // 3. Sculpted Driver Torso, 4-Point Harness & Articulated Arm/Glove
    ctx.save();
    ctx.translate(hx, hy + 22);
    ctx.rotate(lean);
    ctx.translate(-hx, -(hy + 22));

    // Tailored fireproof racing suit jacket
    const suitGrad = ctx.createLinearGradient(hx - 10, hy + 7, hx + 10, hy + 26);
    suitGrad.addColorStop(0, '#475569');
    suitGrad.addColorStop(0.45, '#1E293B');
    suitGrad.addColorStop(1, '#0B111B');
    ctx.fillStyle = suitGrad;
    ctx.strokeStyle = '#070B12';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hx - 9.5, hy + 9.5);
    ctx.quadraticCurveTo(hx - 7.5, hy + 6.2, hx + 1.5, hy + 6.5);
    ctx.quadraticCurveTo(hx + 9, hy + 7, hx + 9.5, hy + 13);
    ctx.lineTo(hx + 8, hy + 27);
    ctx.lineTo(hx - 10, hy + 27);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle chest accent stripe matching vehicle livery
    ctx.fillStyle = cfg.primaryColor;
    ctx.beginPath();
    ctx.moveTo(hx - 1, hy + 9.5);
    ctx.lineTo(hx + 7.5, hy + 11);
    ctx.lineTo(hx + 6.8, hy + 15);
    ctx.lineTo(hx - 1.5, hy + 13.5);
    ctx.closePath();
    ctx.fill();

    // 4-point safety racing harness strap + brushed metallic chest latch
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx - 6.5, hy + 8.5);
    ctx.lineTo(hx + 2.5, hy + 23.5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(hx - 6.2, hy + 8.5);
    ctx.lineTo(hx + 2.2, hy + 22.8);
    ctx.stroke();
    // Chrome harness buckle
    ctx.fillStyle = '#CBD5E1';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(hx - 0.5, hy + 18.5, 4.4, 3.2, 0.8);
    ctx.fill();
    ctx.stroke();

    // Padded neck-brace & wind scarf collar wrap
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(hx - 8.5, hy + 5.5, 16, 4.2, 2);
    ctx.fill();
    ctx.fillStyle = scarfColor;
    ctx.beginPath();
    ctx.roundRect(hx - 9.2, hy + 7.2, 15.5, 4.2, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(hx - 7.5, hy + 7.8, 11, 1.1);

    // Far-side supporting arm subtly visible reaching forward
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx + 5, hy + 12);
    ctx.lineTo(hx + 13.5, hy + 14.5);
    ctx.lineTo(wheelX - 0.5, wheelY - 3.2);
    ctx.stroke();

    // Articulated near-side arm (raises skyward in anime fist-pump during Victory!)
    const shoulderX = hx - 0.5;
    const shoulderY = hy + 12.2;
    const cheerWave = mood === 'victory' ? Math.sin(time * 12) * 3 : 0;
    const elbowX = mood === 'victory' ? hx + 6.5 : hx + 9.2;
    const elbowY = mood === 'victory' ? hy + 4.5 + cheerWave * 0.4 : hy + 18.2;
    const handX = mood === 'victory' ? hx + 9.5 + cheerWave * 0.6 : wheelX - 1.2;
    const handY = mood === 'victory' ? hy - 9.5 + cheerWave : wheelY + 1.2;

    // Arm outline
    ctx.strokeStyle = '#070B12';
    ctx.lineWidth = 6.8;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(elbowX, elbowY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Arm racing sleeve fill
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(elbowX, elbowY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Sleeve specular top rim
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(shoulderX + 0.5, shoulderY - 1.3);
    ctx.lineTo(elbowX, elbowY - 1.4);
    ctx.lineTo(handX - 1, handY - 1.2);
    ctx.stroke();

    // Padded shoulder armor cap
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#090D14';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(shoulderX, shoulderY - 0.5, 4.4, 3.6, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Detailed padded racing glove gripping wheel or cheering fist
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#070B12';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(handX + 0.8, handY, 3.9, 3.1, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Glove knuckle guard accent
    ctx.fillStyle = cfg.accentColor;
    ctx.beginPath();
    ctx.roundRect(handX - 0.4, handY - 2.3, 3.2, 1.7, 0.8);
    ctx.fill();

    // 4. High-Precision Full-Face Off-Road / Rally Helmet with Cel Rim Light
    ctx.save();
    ctx.translate(hx + 0.5, hy - 0.8);
    ctx.rotate(crashed ? 0.55 : headBob + (mood === 'airborne' ? -0.1 : 0));
    ctx.scale(1.08, 1.08);

    // Extended aerodynamic sun-peak visor brim jutting forward
    const peakGrad = ctx.createLinearGradient(-2, -13, 18, -8);
    peakGrad.addColorStop(0, cfg.primaryColor);
    peakGrad.addColorStop(0.6, '#EA580C');
    peakGrad.addColorStop(1, '#1E293B');
    ctx.fillStyle = peakGrad;
    ctx.strokeStyle = '#090D14';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-2, -10.8);
    ctx.quadraticCurveTo(8, -14.2, 17.5, -9.2);
    ctx.lineTo(15.2, -6.8);
    ctx.quadraticCurveTo(7.5, -9.2, 0, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sculpted aerodynamic full-face helmet shell (teardrop crown + extended chin guard)
    const helmGrad = ctx.createRadialGradient(-4, -5.5, 1.5, 1, 0, 14.5);
    helmGrad.addColorStop(0, '#FFFFFF');
    helmGrad.addColorStop(0.42, '#F1F5F9');
    helmGrad.addColorStop(0.78, '#CBD5E1');
    helmGrad.addColorStop(1, '#64748B');
    ctx.fillStyle = helmGrad;
    ctx.strokeStyle = '#090D14';
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(-11.2, 2.5);
    ctx.bezierCurveTo(-13.2, -6.5, -6.8, -12.6, 2.2, -11.8);
    ctx.bezierCurveTo(9.2, -11.2, 12.6, -6.6, 12.6, -1.5);
    ctx.lineTo(15.2, 4.4);
    ctx.quadraticCurveTo(14.5, 8.8, 9.2, 9.6);
    ctx.lineTo(-4.8, 9.6);
    ctx.quadraticCurveTo(-10.6, 8.6, -11.2, 2.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Vehicle-matched bold racing livery graphic swoop across helmet crown & rear
    ctx.save();
    ctx.clip();
    ctx.fillStyle = cfg.primaryColor;
    ctx.beginPath();
    ctx.moveTo(-14, -4);
    ctx.quadraticCurveTo(-3, -12.5, 9, -8.5);
    ctx.lineTo(4, -3.2);
    ctx.quadraticCurveTo(-5, -5.5, -13, 2.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = cfg.accentColor;
    ctx.beginPath();
    ctx.moveTo(-12, 2.5);
    ctx.lineTo(-1, -1.5);
    ctx.lineTo(-2.8, 2.4);
    ctx.lineTo(-11.5, 6.2);
    ctx.closePath();
    ctx.fill();

    // Glossy sunlit crown specular highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.beginPath();
    ctx.ellipse(-2.5, -7.6, 5.2, 2.1, -0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Crisp Anime Cel Rim Light arc along helmet top edge
    ctx.strokeStyle = mood === 'nitro' ? '#38BDF8' : rimHex;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-0.5, -1.5, 11.2, -2.55, -0.65);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Recessed goggle / tinted shield port
    const visorGrad = ctx.createLinearGradient(1, -6.5, 12.8, 2.5);
    visorGrad.addColorStop(0, '#0F172A');
    visorGrad.addColorStop(0.45, mood === 'nitro' ? '#0C4A6E' : '#1E3A5F');
    visorGrad.addColorStop(0.75, '#0C1626');
    visorGrad.addColorStop(1, '#020617');
    ctx.fillStyle = visorGrad;
    ctx.strokeStyle = '#090D14';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(1.2, -5.8);
    ctx.quadraticCurveTo(8, -7, 12.4, -4.6);
    ctx.lineTo(13.2, 1.2);
    ctx.quadraticCurveTo(7.2, 2.8, 1.4, 1.5);
    ctx.quadraticCurveTo(-0.2, -2, 1.2, -5.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Expressive Anime Eyes & Brow behind tinted visor (reacts to speed, jumps, nitro, victory & crash!)
    ctx.save();
    if (crashed) {
      // Dizzy anime X eye on crash
      ctx.strokeStyle = '#FCA5A5';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(6.6, -3.5);
      ctx.lineTo(9.8, -0.5);
      ctx.moveTo(9.8, -3.5);
      ctx.lineTo(6.6, -0.5);
      ctx.stroke();
    } else if (mood === 'victory') {
      // Happy curved anime victory eye (^)
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 1.7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(8.2, -1.1, 2.3, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    } else if (mood === 'airborne') {
      // Wide thrilled anime eye with bright catchlight during big air & flips
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(8.2, -2.0, 2.2, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(8.8, -2.1, 1.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(8.3, -2.7, 0.55, 0, Math.PI * 2);
      ctx.fill();
    } else if (mood === 'nitro' || mood === 'focused') {
      // Intense narrowed anime racer eyes + glowing cyan/gold determination spark!
      ctx.fillStyle = mood === 'nitro' ? '#38BDF8' : '#FDE047';
      ctx.beginPath();
      ctx.moveTo(5.6, -3.2);
      ctx.lineTo(10.8, -2.4);
      ctx.lineTo(10.2, -0.9);
      ctx.lineTo(6.0, -1.2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(9.2, -1.9, 0.85, 0, Math.PI * 2);
      ctx.fill();
      // Sharp determined anime brow line
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(5.4, -3.7);
      ctx.lineTo(10.8, -2.8);
      ctx.stroke();
    } else {
      // Confident crisp anime eye behind visor
      ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.beginPath();
      ctx.ellipse(8.1, -2.0, 2.1, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(8.8, -2.0, 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(8.3, -2.4, 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Crisp dual angled sky/sunset reflections across curved goggles
    ctx.fillStyle = 'rgba(255, 250, 230, 0.55)';
    ctx.beginPath();
    ctx.moveTo(2.2, -4.8);
    ctx.lineTo(6.0, -5.2);
    ctx.lineTo(4.4, -1.6);
    ctx.lineTo(1.7, -1.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(125, 211, 252, 0.35)';
    ctx.beginPath();
    ctx.moveTo(10.2, -4.6);
    ctx.lineTo(11.6, -4.2);
    ctx.lineTo(11.0, 0.2);
    ctx.lineTo(9.6, 0.3);
    ctx.closePath();
    ctx.fill();

    // Chin-guard recessed dark intake mesh vent grille
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(8.5, 4);
    ctx.lineTo(13.8, 4.3);
    ctx.lineTo(12.6, 7.6);
    ctx.lineTo(8, 7.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(10.2, 4.1);
    ctx.lineTo(9.6, 7.3);
    ctx.moveTo(12, 4.2);
    ctx.lineTo(11.3, 7.4);
    ctx.stroke();

    // Metallic visor hinge pivot bolt + goggle strap anchor
    ctx.fillStyle = '#94A3B8';
    ctx.strokeStyle = '#090D14';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(-1.8, -1.8, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(-1.8, -1.8, 0.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  private drawChassisByType(
    ctx: CanvasRenderingContext2D,
    cfg: VehicleConfig,
    hasNitro: boolean,
    pitchAngle = 0
  ): void {
    const hw = cfg.chassisWidth * 0.5;
    const hh = cfg.chassisHeight * 0.5;
    // Pitch-reactive specular highlight shift & directional rim illumination
    const pitchShift = Math.sin(pitchAngle) * 14;
    const rimIntensity = Math.max(0.24, Math.min(0.62, 0.42 + Math.cos(pitchAngle - 0.18) * 0.18));
    const bevelDX = -6.5;
    const bevelDY = -5.5;

    // Detailed metallic exhaust pipe + dark muffler rim
    const exGrad = ctx.createLinearGradient(0, 0, 0, 10);
    exGrad.addColorStop(0, '#94A3B8');
    exGrad.addColorStop(0.5, '#475569');
    exGrad.addColorStop(1, '#1E293B');
    ctx.fillStyle = exGrad;
    ctx.strokeStyle = '#0B0F14';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-hw - 8, 2, 16, 7.5, 2.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#090D14';
    ctx.fillRect(-hw - 8, 3.5, 3, 4.5);

    // Optional pressurized metallic Nitro canister on rear deck
    if (hasNitro) {
      const nosGrad = ctx.createLinearGradient(0, -hh - 10, 0, -hh);
      nosGrad.addColorStop(0, '#38BDF8');
      nosGrad.addColorStop(0.5, '#0284C7');
      nosGrad.addColorStop(1, '#075985');
      ctx.fillStyle = nosGrad;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-hw + 4, -hh - 9.5, 21, 9.5, 4.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillRect(-hw + 7, -hh - 7.5, 13, 2.2);
    }

    if (cfg.id === 'buggy') {
      // 2.5D Extruded Upper Hood / Engine-Deck Perspective Plane (visible 3D thickness!)
      ctx.fillStyle = '#FDBA74';
      ctx.strokeStyle = '#11151B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-hw + 6, -13);
      ctx.lineTo(-hw + 6 + bevelDX, -13 + bevelDY);
      ctx.lineTo(-10 + bevelDX, -15 + bevelDY);
      ctx.lineTo(14 + bevelDX, -10.5 + bevelDY);
      ctx.lineTo(hw - 4 + bevelDX, -4.5 + bevelDY);
      ctx.lineTo(hw - 4, -4.5);
      ctx.lineTo(14, -10.5);
      ctx.lineTo(-10, -15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Heavy lower aluminum skid plate + darkened undercarriage bevel
      ctx.fillStyle = '#1E2630';
      ctx.strokeStyle = '#090D14';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-hw + 2, 3, cfg.chassisWidth - 4, 12, 5);
      ctx.fill();
      ctx.stroke();

      // Glossy metallic desert-orange body gradient (angled slightly with vehicle pitch)
      const bodyGrad = ctx.createLinearGradient(pitchShift * 0.5, -16, -pitchShift * 0.5, 14);
      bodyGrad.addColorStop(0, '#FB923C');
      bodyGrad.addColorStop(0.35, cfg.primaryColor);
      bodyGrad.addColorStop(0.82, '#C2410C');
      bodyGrad.addColorStop(1, '#7C2D12');

      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = '#11151B';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-hw, 6);
      ctx.lineTo(-hw + 6, -13);
      ctx.lineTo(-10, -15);
      ctx.lineTo(14, -10.5);
      ctx.lineTo(hw - 4, -4.5);
      ctx.lineTo(hw, 8);
      ctx.lineTo(hw - 12, 13.5);
      ctx.lineTo(-hw + 10, 13.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Pitch-reactive glossy metallic top sheen highlight + gliding specular glints
      ctx.fillStyle = `rgba(255, 255, 255, ${rimIntensity.toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(-hw + 9, -10);
      ctx.lineTo(-10, -12.5);
      ctx.lineTo(hw - 9, -3.5);
      ctx.lineTo(hw - 12, -0.5);
      ctx.lineTo(-hw + 8, -5.5);
      ctx.closePath();
      ctx.fill();

      // Sliding pitch-reactive hot specular reflection band
      ctx.save();
      ctx.fillStyle = `rgba(255, 252, 235, ${(rimIntensity * 0.62).toFixed(2)})`;
      const glX = Math.max(-hw + 16, Math.min(hw - 18, pitchShift));
      ctx.beginPath();
      ctx.moveTo(glX - 10, -10.5);
      ctx.lineTo(glX + 6, -9);
      ctx.lineTo(glX - 2, 4.5);
      ctx.lineTo(glX - 16, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Crisp upper metallic bevel rim-light catching sunlight
      ctx.strokeStyle = `rgba(255, 245, 225, ${(rimIntensity * 0.9).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-hw + 7, -11.5);
      ctx.lineTo(-10, -13.6);
      ctx.lineTo(14, -9.2);
      ctx.lineTo(hw - 5, -3.5);
      ctx.stroke();

      // Racing amber accent stripe
      ctx.fillStyle = cfg.accentColor;
      ctx.beginPath();
      ctx.moveTo(-hw + 11, -1.5);
      ctx.lineTo(hw - 9, 1.5);
      ctx.lineTo(hw - 13, 6.2);
      ctx.lineTo(-hw + 9, 4.2);
      ctx.closePath();
      ctx.fill();

      // Bevelled lower shadow crease along rocker panel
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-hw + 10, 10.2);
      ctx.lineTo(hw - 12, 10.2);
      ctx.stroke();

      // Flared matte-charcoal fender arches over wheel wells + lower mud specks
      ctx.strokeStyle = '#141B24';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-hw + 18, 12.5, 16, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(hw - 19, 12.5, 16, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();

      ctx.fillStyle = 'rgba(92, 61, 34, 0.42)';
      for (const [mx, my, mr] of [
        [-hw + 14, 9.5, 1.9],
        [-hw + 22, 11.2, 1.3],
        [-hw + 32, 10.6, 1.5],
        [hw - 26, 10.8, 1.6],
        [hw - 16, 9.8, 1.4],
      ]) {
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, Math.PI * 2);
        ctx.fill();
      }

      // Clean tubular steel roll-cage (open driver window — rear truss stays behind the seat!)
      const traceCage = () => {
        ctx.beginPath();
        ctx.moveTo(-37, -11);
        ctx.lineTo(-24, cfg.roofLocalY);
        ctx.lineTo(14, cfg.roofLocalY);
        ctx.lineTo(31, -8);
        // Rear B-pillar & structural truss behind the racing bucket seat
        ctx.moveTo(-24, cfg.roofLocalY);
        ctx.lineTo(-22, -13);
        ctx.moveTo(-24, cfg.roofLocalY + 5);
        ctx.lineTo(-34, -11);
      };
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#090D14';
      ctx.lineWidth = 6.2;
      traceCage();
      ctx.stroke();

      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 3.2;
      traceCage();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = 1;
      traceCage();
      ctx.stroke();

      // Roll-cage corner weld bolts
      ctx.fillStyle = '#E2E8F0';
      for (const [bx, by] of [
        [-24, cfg.roofLocalY],
        [14, cfg.roofLocalY],
        [-37, -11],
        [31, -8],
      ]) {
        ctx.beginPath();
        ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rugged tubular steel front bullbar / brush guard & skid bumper (cover-art signature!)
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const traceBullbar = () => {
        ctx.beginPath();
        ctx.moveTo(hw - 6, 12.5);
        ctx.lineTo(hw + 7.5, 10.5);
        ctx.lineTo(hw + 9.5, -2.5);
        ctx.lineTo(hw - 1.5, -5.8);
        ctx.moveTo(hw + 1.5, 4.5);
        ctx.lineTo(hw + 8.6, 3.8);
      };
      ctx.strokeStyle = '#090D14';
      ctx.lineWidth = 5.4;
      traceBullbar();
      ctx.stroke();
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 2.8;
      traceBullbar();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.48)';
      ctx.lineWidth = 0.9;
      traceBullbar();
      ctx.stroke();
      ctx.restore();

      // Dual-optic rally headlamp with warm radial glow + 4-point star lens flare
      const lampX = hw - 2.2;
      const lampY = -0.8;
      const haloGrad = ctx.createRadialGradient(lampX + 2, lampY, 1, lampX + 2, lampY, 18);
      haloGrad.addColorStop(0, 'rgba(254, 249, 195, 0.78)');
      haloGrad.addColorStop(0.45, 'rgba(253, 224, 71, 0.28)');
      haloGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(lampX + 2, lampY, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFBEB';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(lampX, lampY, 4.2, 5.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Crisp 4-point star flare glint
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(lampX + 1.5, lampY - 9);
      ctx.lineTo(lampX + 2.6, lampY - 1.4);
      ctx.lineTo(lampX + 10.5, lampY);
      ctx.lineTo(lampX + 2.6, lampY + 1.4);
      ctx.lineTo(lampX + 1.5, lampY + 9);
      ctx.lineTo(lampX + 0.4, lampY + 1.4);
      ctx.lineTo(lampX - 5.5, lampY);
      ctx.lineTo(lampX + 0.4, lampY - 1.4);
      ctx.closePath();
      ctx.fill();
    } else if (cfg.id === 'rally') {
      // Aggressive rear rally wing + 3D upper spoiler blade
      ctx.fillStyle = cfg.accentColor;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-hw + 4, -18);
      ctx.lineTo(-hw - 9, -33);
      ctx.lineTo(-hw + 9, -31);
      ctx.lineTo(-hw + 14, -18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 2.5D Extruded hood top bevel plane
      ctx.fillStyle = '#93C5FD';
      ctx.strokeStyle = '#0B111A';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(31, -13);
      ctx.lineTo(31 + bevelDX, -13 + bevelDY);
      ctx.lineTo(hw - 2 + bevelDX, -6 + bevelDY);
      ctx.lineTo(hw - 2, -6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glossy metallic cobalt coupe gradient
      const bodyGrad = ctx.createLinearGradient(pitchShift * 0.4, cfg.roofLocalY, -pitchShift * 0.4, 12);
      bodyGrad.addColorStop(0, '#60A5FA');
      bodyGrad.addColorStop(0.45, cfg.primaryColor);
      bodyGrad.addColorStop(1, '#1E3A8A');

      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = '#0B111A';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-hw, 8);
      ctx.lineTo(-hw + 4, -13);
      ctx.lineTo(-26, -16);
      ctx.lineTo(-12, cfg.roofLocalY);
      ctx.lineTo(14, cfg.roofLocalY);
      ctx.lineTo(31, -13);
      ctx.lineTo(hw - 2, -6);
      ctx.lineTo(hw, 9);
      ctx.lineTo(-hw + 6, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // White motorsport livery stripe
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(-hw + 8, -3, cfg.chassisWidth - 16, 7);

      // Pitch-reactive glossy hood/roof specular sheen
      ctx.fillStyle = `rgba(255,255,255,${(rimIntensity * 0.78).toFixed(2)})`;
      ctx.fillRect(-10 + pitchShift * 0.18, cfg.roofLocalY + 1.5, 22, 3);
      ctx.fillRect(32 + pitchShift * 0.2, -10.5, 22, 3);

      // Tinted cabin glass + pitch-shifting diagonal reflection
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.beginPath();
      ctx.moveTo(-20, -14);
      ctx.lineTo(-10, cfg.roofLocalY + 4);
      ctx.lineTo(12, cfg.roofLocalY + 4);
      ctx.lineTo(24, -13);
      ctx.closePath();
      ctx.fill();
      const glassShift = Math.max(-5, Math.min(5, pitchShift * 0.3));
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.moveTo(4 + glassShift, cfg.roofLocalY + 5);
      ctx.lineTo(11 + glassShift, cfg.roofLocalY + 5);
      ctx.lineTo(20 + glassShift * 0.5, -13);
      ctx.lineTo(13 + glassShift * 0.5, -13);
      ctx.closePath();
      ctx.fill();

      // Racing number roundel
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 1, 8.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.font = '800 11px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('07', 0, 1.5);

      // Headlight
      ctx.fillStyle = '#FEF9C3';
      ctx.fillRect(hw - 5.5, -4, 5.5, 7);
    } else if (cfg.id === 'monster') {
      // 2.5D Extruded Monster Truck Roof, Bed Rim & Hood Top Perspective Planes
      ctx.fillStyle = '#FCA5A5';
      ctx.strokeStyle = '#120808';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-14, cfg.roofLocalY);
      ctx.lineTo(-14 + bevelDX, cfg.roofLocalY + bevelDY);
      ctx.lineTo(16 + bevelDX, cfg.roofLocalY + bevelDY);
      ctx.lineTo(26 + bevelDX, -15 + bevelDY);
      ctx.lineTo(hw - 3 + bevelDX, -13 + bevelDY);
      ctx.lineTo(hw - 3, -13);
      ctx.lineTo(26, -15);
      ctx.lineTo(16, cfg.roofLocalY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Rear truck bed interior depth lip
      ctx.fillStyle = '#450A0A';
      ctx.beginPath();
      ctx.moveTo(-hw + 2, -16);
      ctx.lineTo(-hw + 2 + bevelDX, -16 + bevelDY);
      ctx.lineTo(-18 + bevelDX, -16 + bevelDY);
      ctx.lineTo(-18, -16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Monster Truck lifted steel subframe
      ctx.fillStyle = '#181E26';
      ctx.strokeStyle = '#090D14';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-hw + 6, 6, cfg.chassisWidth - 12, 13, 4);
      ctx.fill();
      ctx.stroke();

      // Metallic crimson pickup body gradient
      const bodyGrad = ctx.createLinearGradient(pitchShift * 0.4, cfg.roofLocalY, -pitchShift * 0.4, 10);
      bodyGrad.addColorStop(0, '#F87171');
      bodyGrad.addColorStop(0.4, cfg.primaryColor);
      bodyGrad.addColorStop(1, '#7F1D1D');

      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = '#120808';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-hw, 8);
      ctx.lineTo(-hw + 2, -16);
      ctx.lineTo(-18, -16);
      ctx.lineTo(-14, cfg.roofLocalY);
      ctx.lineTo(16, cfg.roofLocalY);
      ctx.lineTo(26, -15);
      ctx.lineTo(hw - 3, -13);
      ctx.lineTo(hw, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Pitch-reactive specular metallic sheen strips
      ctx.fillStyle = `rgba(255,255,255,${(rimIntensity * 0.72).toFixed(2)})`;
      ctx.fillRect(-hw + 5 + pitchShift * 0.15, -14, 42, 3.2);
      ctx.fillRect(28 + pitchShift * 0.15, -12, 28, 3.2);

      // Gold lightning racing stripe
      ctx.fillStyle = cfg.accentColor;
      ctx.beginPath();
      ctx.moveTo(-hw + 8, -4.5);
      ctx.lineTo(hw - 8, -4.5);
      ctx.lineTo(hw - 12, 2);
      ctx.lineTo(-hw + 6, 2);
      ctx.closePath();
      ctx.fill();

      // Bolted chrome bed roll-bar + overhead spotlight pod
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 6.2;
      ctx.beginPath();
      ctx.moveTo(-36, -15);
      ctx.lineTo(-18, cfg.roofLocalY + 2);
      ctx.stroke();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-36, -15);
      ctx.lineTo(-18, cfg.roofLocalY + 2);
      ctx.stroke();

      // Cab window + pitch-reactive glare
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.beginPath();
      ctx.moveTo(-10, -16);
      ctx.lineTo(-10, cfg.roofLocalY + 5);
      ctx.lineTo(13, cfg.roofLocalY + 5);
      ctx.lineTo(21, -16);
      ctx.closePath();
      ctx.fill();
      const glM = Math.max(-4, Math.min(4, pitchShift * 0.25));
      ctx.fillStyle = 'rgba(255,255,255,0.26)';
      ctx.beginPath();
      ctx.moveTo(3 + glM, cfg.roofLocalY + 6);
      ctx.lineTo(10 + glM, cfg.roofLocalY + 6);
      ctx.lineTo(17 + glM * 0.5, -16);
      ctx.lineTo(11 + glM * 0.5, -16);
      ctx.closePath();
      ctx.fill();

      // Heavy chrome bullbar & glowing headlight
      ctx.fillStyle = '#CBD5E1';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.6;
      ctx.fillRect(hw - 2, -10, 6.5, 19);
      ctx.strokeRect(hw - 2, -10, 6.5, 19);
      ctx.fillStyle = '#FEF9C3';
      ctx.fillRect(hw - 5.5, -10, 4.5, 8);
    } else if (cfg.id === 'cyber_gt') {
      // Sleek wedge cyberpunk hypercar with neon cyan/pink trim & split rear wing
      const bodyGrad = ctx.createLinearGradient(0, cfg.roofLocalY, 0, 12);
      bodyGrad.addColorStop(0, cfg.primaryColor);
      bodyGrad.addColorStop(0.55, '#0F172A');
      bodyGrad.addColorStop(1, '#020617');
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = '#090D14';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-hw, 8);
      ctx.lineTo(-hw + 4, -12);
      ctx.lineTo(-22, -14);
      ctx.lineTo(-6, cfg.roofLocalY);
      ctx.lineTo(18, cfg.roofLocalY + 2);
      ctx.lineTo(hw - 6, -6);
      ctx.lineTo(hw + 4, 5);
      ctx.lineTo(hw - 2, 11);
      ctx.lineTo(-hw + 2, 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing neon side blade & diffuser strip
      ctx.strokeStyle = cfg.accentColor;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-hw + 6, 4);
      ctx.lineTo(hw - 8, 2);
      ctx.stroke();

      // Tinted angular visor glass
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(-2, cfg.roofLocalY + 3);
      ctx.lineTo(16, cfg.roofLocalY + 5);
      ctx.lineTo(28, -8);
      ctx.lineTo(0, -10);
      ctx.closePath();
      ctx.fill();

      // Low-slung twin-blade aero rear spoiler
      ctx.fillStyle = cfg.secondaryColor;
      ctx.strokeStyle = cfg.accentColor;
      ctx.lineWidth = 1.6;
      ctx.fillRect(-hw - 4, -22, 18, 4.5);
      ctx.strokeRect(-hw - 4, -22, 18, 4.5);
      ctx.fillRect(-hw + 5, -18, 4, 8);

      // Sharp laser LED headlight & crimson cyber tail bar
      ctx.fillStyle = '#E0F2FE';
      ctx.fillRect(hw - 8, -4, 9, 4.5);
      ctx.fillStyle = '#F43F5E';
      ctx.fillRect(-hw - 1, -8, 4.5, 6);
    } else if (cfg.id === 'titan_6x6') {
      // Heavy armored 6x6 expedition juggernaut with beveled steel plates & roof floodlights
      const armorGrad = ctx.createLinearGradient(0, cfg.roofLocalY, 0, 14);
      armorGrad.addColorStop(0, cfg.primaryColor);
      armorGrad.addColorStop(0.65, '#1E293B');
      armorGrad.addColorStop(1, '#0B1120');
      ctx.fillStyle = armorGrad;
      ctx.strokeStyle = '#070B12';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-hw, 10);
      ctx.lineTo(-hw + 2, -20);
      ctx.lineTo(-22, -20);
      ctx.lineTo(-14, cfg.roofLocalY);
      ctx.lineTo(24, cfg.roofLocalY);
      ctx.lineTo(36, -15);
      ctx.lineTo(hw - 3, -12);
      ctx.lineTo(hw + 3, 2);
      ctx.lineTo(hw - 2, 12);
      ctx.lineTo(-hw + 2, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Reinforced orange hazard armor trim & riveted side plate
      ctx.fillStyle = cfg.accentColor;
      ctx.fillRect(-hw + 8, -6, hw * 1.8, 5);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-hw + 6, -24, 34, 6); // heavy cargo rack
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(24, cfg.roofLocalY - 3, 3.8, 0, Math.PI * 2);
      ctx.fill();

      // Armored sloped windshield
      ctx.fillStyle = '#7DD3FC';
      ctx.strokeStyle = '#070B12';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(8, cfg.roofLocalY + 4);
      ctx.lineTo(22, cfg.roofLocalY + 4);
      ctx.lineTo(31, -13);
      ctx.lineTo(10, -13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Heavy front ramming bullbar & armored LED headlamps
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#070B12';
      ctx.lineWidth = 2;
      ctx.fillRect(hw - 1, -11, 7, 21);
      ctx.strokeRect(hw - 1, -11, 7, 21);
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(hw - 6, -9, 5, 7);
    } else if (cfg.id === 'desert_beast') {
      // Matte obsidian & molten gold Trophy-Truck PRO livery over the lifted frame
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-hw, 8);
      ctx.lineTo(-hw + 3, -17);
      ctx.lineTo(-18, -17);
      ctx.lineTo(-12, cfg.roofLocalY);
      ctx.lineTo(18, cfg.roofLocalY);
      ctx.lineTo(28, -15);
      ctx.lineTo(hw - 2, -12);
      ctx.lineTo(hw + 1, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Molten gold racing armor stripes & hood scoop
      const goldGrad = ctx.createLinearGradient(-hw, -12, hw, 6);
      goldGrad.addColorStop(0, '#F59E0B');
      goldGrad.addColorStop(0.5, '#FDE047');
      goldGrad.addColorStop(1, '#D97706');
      ctx.fillStyle = goldGrad;
      ctx.beginPath();
      ctx.moveTo(-hw + 8, -7);
      ctx.lineTo(hw - 10, -7);
      ctx.lineTo(hw - 14, 1.5);
      ctx.lineTo(-hw + 5, 1.5);
      ctx.closePath();
      ctx.fill();

      // Roof LED spotlight bar
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(6, cfg.roofLocalY - 5, 14, 5, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FEF9C3';
      ctx.fillRect(17, cfg.roofLocalY - 4, 3, 3);

      // Gold tinted armored cab glass
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.beginPath();
      ctx.moveTo(-9, -17);
      ctx.lineTo(-9, cfg.roofLocalY + 5);
      ctx.lineTo(14, cfg.roofLocalY + 5);
      ctx.lineTo(22, -16);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // PRO gold badge on door
      ctx.fillStyle = '#FDE047';
      ctx.font = '900 9px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PRO', 4, -2.5);

      // Twin gold-trimmed LED headlights
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(hw - 5.5, -10, 5, 8);
    } else if (cfg.id === 'peak_rocket') {
      // Sleek carbon-cyan hyper-aero wedge chassis
      const rocketGrad = ctx.createLinearGradient(0, cfg.roofLocalY, 0, 12);
      rocketGrad.addColorStop(0, '#1E293B');
      rocketGrad.addColorStop(0.5, '#0F172A');
      rocketGrad.addColorStop(1, '#020617');

      ctx.fillStyle = rocketGrad;
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-hw, 8);
      ctx.lineTo(-hw + 4, -14);
      ctx.lineTo(-22, -18);
      ctx.lineTo(-6, cfg.roofLocalY);
      ctx.lineTo(18, cfg.roofLocalY + 2);
      ctx.lineTo(36, -11);
      ctx.lineTo(hw + 2, -2);
      ctx.lineTo(hw, 9);
      ctx.lineTo(-hw + 6, 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tall rear aerodynamic tail fin + cyan neon edge
      ctx.fillStyle = '#0284C7';
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-hw + 6, -14);
      ctx.lineTo(-hw - 10, -34);
      ctx.lineTo(-hw + 12, -28);
      ctx.lineTo(-hw + 18, -15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Twin rear turbine afterburner cones
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 1.4;
      ctx.fillRect(-hw - 7, -9, 8, 6);
      ctx.fillRect(-hw - 7, -1, 8, 6);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(-hw - 8, -8, 2.5, 4);
      ctx.fillRect(-hw - 8, 0, 2.5, 4);

      // Glowing cyan aero stripe
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(-hw + 12, -3);
      ctx.lineTo(hw - 10, -1);
      ctx.lineTo(hw - 14, 3);
      ctx.lineTo(-hw + 10, 2);
      ctx.closePath();
      ctx.fill();

      // Panoramic tinted fighter-jet canopy
      const canopyGrad = ctx.createLinearGradient(-12, cfg.roofLocalY, 26, -10);
      canopyGrad.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
      canopyGrad.addColorStop(0.5, 'rgba(15, 23, 42, 0.88)');
      canopyGrad.addColorStop(1, 'rgba(125, 211, 252, 0.45)');
      ctx.fillStyle = canopyGrad;
      ctx.beginPath();
      ctx.moveTo(-16, -14);
      ctx.lineTo(-5, cfg.roofLocalY + 4);
      ctx.lineTo(15, cfg.roofLocalY + 5);
      ctx.lineTo(28, -11);
      ctx.closePath();
      ctx.fill();

      // Laser LED front blade headlight
      ctx.fillStyle = '#E0F2FE';
      ctx.fillRect(hw - 6, -3, 6.5, 4.5);
    }
  }

  private drawWheel(
    ctx: CanvasRenderingContext2D,
    w: WheelState,
    vehicleId: VehicleId,
    squashX = 1,
    squashY = 1,
    speedKmh = 0,
    isHardBraking = false
  ): void {
    ctx.save();
    ctx.translate(w.worldX, w.worldY);
    if (w.grounded && (Math.abs(squashX - 1) > 0.008 || Math.abs(squashY - 1) > 0.008)) {
      const tx = 1 + (squashX - 1) * 0.55;
      const ty = 1 + (squashY - 1) * 0.65;
      ctx.translate(0, w.radius * (1 - ty));
      ctx.scale(tx, ty);
    }

    const r = w.radius;
    const lugCount = vehicleId === 'monster' ? 15 : 13;
    const rimR = r * 0.56;

    // Rotating deep-knobby tire treads + sidewall + beadlock dish rim
    ctx.save();
    ctx.rotate(w.spinAngle);

    // Chunky sculpted off-road knobby tread blocks with sunlit top bevel
    for (let i = 0; i < lugCount; i++) {
      const a = (i / lugCount) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = '#0B0F15';
      ctx.beginPath();
      ctx.roundRect(r - 4.8, -4.1, 7.2, 8.2, 1.8);
      ctx.fill();
      // Subtle top rubber bevel edge so individual knobs read clearly
      ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.fillRect(r - 1.4, -3.1, 2.6, 2.2);
      ctx.restore();
    }

    // Thick rubber tire carcass with sculpted sidewall gradient
    const tireGrad = ctx.createRadialGradient(-r * 0.22, -r * 0.22, rimR * 0.9, 0, 0, r);
    tireGrad.addColorStop(0, '#333D4B');
    tireGrad.addColorStop(0.55, '#1D242E');
    tireGrad.addColorStop(0.85, '#12171E');
    tireGrad.addColorStop(1, '#090C11');
    ctx.fillStyle = tireGrad;
    ctx.strokeStyle = '#070A0E';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Raised molded rubber sidewall tread rib
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.67, 0, Math.PI * 2);
    ctx.stroke();

    // Dark recessed wheel well behind dish spokes
    ctx.fillStyle = '#0B1220';
    ctx.beginPath();
    ctx.arc(0, 0, rimR, 0, Math.PI * 2);
    ctx.fill();

    // Slotted ventilated steel disc brake rotor (glows molten orange under hard braking!)
    ctx.fillStyle = isHardBraking ? '#F97316' : '#94A3B8';
    ctx.beginPath();
    ctx.arc(0, 0, rimR * 0.74, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isHardBraking ? '#FEF08A' : '#475569';
    ctx.lineWidth = isHardBraking ? 1.8 : 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, rimR * 0.56, 0, Math.PI * 2);
    ctx.stroke();

    // Brushed alloy deep-dish rim ring + 6-spoke heavy off-road star
    const rimGrad = ctx.createLinearGradient(-rimR, -rimR, rimR, rimR);
    if (vehicleId === 'desert_beast') {
      rimGrad.addColorStop(0, '#FEF08A');
      rimGrad.addColorStop(0.5, '#F59E0B');
      rimGrad.addColorStop(1, '#92400E');
    } else if (vehicleId === 'peak_rocket') {
      rimGrad.addColorStop(0, '#E0F2FE');
      rimGrad.addColorStop(0.5, '#38BDF8');
      rimGrad.addColorStop(1, '#0369A1');
    } else {
      rimGrad.addColorStop(0, '#F8FAFC');
      rimGrad.addColorStop(0.5, vehicleId === 'rally' ? '#E2E8F0' : '#CBD5E1');
      rimGrad.addColorStop(1, '#64748B');
    }
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = vehicleId === 'monster' || vehicleId === 'desert_beast' ? 4.4 : 3.4;
    ctx.beginPath();
    ctx.arc(0, 0, rimR - 1.2, 0, Math.PI * 2);
    ctx.stroke();

    // 6 sculpted metallic spokes
    const spokeCount = vehicleId === 'rally' || vehicleId === 'peak_rocket' ? 5 : 6;
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = vehicleId === 'monster' || vehicleId === 'desert_beast' ? 4.2 : 3.2;
    ctx.lineCap = 'round';
    for (let s = 0; s < spokeCount; s++) {
      const a = (s / spokeCount) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (rimR - 1.8), Math.sin(a) * (rimR - 1.8));
      ctx.stroke();
    }

    // Peripheral beadlock bolts around outer alloy ring
    ctx.fillStyle = '#334155';
    const beadCount = 12;
    for (let b = 0; b < beadCount; b++) {
      const ba = (b / beadCount) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(ba) * (rimR - 1.2), Math.sin(ba) * (rimR - 1.2), 1.05, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center metallic hub cap + 5 lug nuts
    ctx.fillStyle =
      vehicleId === 'desert_beast'
        ? '#FDE047'
        : vehicleId === 'peak_rocket'
          ? '#38BDF8'
          : vehicleId === 'monster'
            ? '#FACC15'
            : vehicleId === 'buggy'
              ? '#EA580C'
              : '#2563EB';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, rimR * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#E2E8F0';
    for (let n = 0; n < 5; n++) {
      const na = (n / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(na) * rimR * 0.21, Math.sin(na) * rimR * 0.21, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // High-speed anime rotational motion-blur speed arcs inside the spinning rim
    if (speedKmh > 68) {
      const blurAlpha = Math.min(0.46, ((speedKmh - 68) / 110) * 0.46);
      ctx.strokeStyle = `rgba(224, 242, 254, ${blurAlpha.toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      for (let a = 0; a < 3; a++) {
        const start = (a * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(0, 0, rimR * 0.72, start, start + 0.85);
        ctx.stroke();
      }
    }

    ctx.restore();

    // Non-rotating red racing brake caliper inside the rim
    ctx.fillStyle = isHardBraking ? '#FEF08A' : '#DC2626';
    ctx.strokeStyle = '#450A0A';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, rimR * 0.72, -0.58, 0.35);
    ctx.arc(0, 0, rimR * 0.48, 0.35, -0.58, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Warm sunlit upper rubber & alloy rim specular glint
    ctx.strokeStyle = 'rgba(255, 248, 225, 0.34)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.87, -Math.PI * 0.78, -Math.PI * 0.22);
    ctx.stroke();

    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      if (!p.active) continue;
      const frac = p.life / p.maxLife;
      const sz = p.size + (p.endSize - p.size) * frac;
      if (sz <= 0.2) continue;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
      ctx.fillStyle = p.color;

      if (p.kind === 'coin') {
        // 4-point golden anime sparkle star burst with crisp ink contour
        ctx.translate(p.x, p.y);
        ctx.rotate(frac * 2.4);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, -sz * 1.55);
        ctx.lineTo(sz * 0.38, -sz * 0.38);
        ctx.lineTo(sz * 1.55, 0);
        ctx.lineTo(sz * 0.38, sz * 0.38);
        ctx.lineTo(0, sz * 1.55);
        ctx.lineTo(-sz * 0.38, sz * 0.38);
        ctx.lineTo(-sz * 1.55, 0);
        ctx.lineTo(-sz * 0.38, -sz * 0.38);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'dirt') {
        // Chunky ink-outlined anime mud/sand/snow clods sprayed from tires
        ctx.translate(p.x, p.y);
        ctx.rotate(p.vx * 0.02 + frac * 4.5);
        ctx.strokeStyle = 'rgba(9, 13, 20, 0.65)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-sz * 0.9, -sz * 0.4);
        ctx.lineTo(sz * 0.3, -sz * 0.8);
        ctx.lineTo(sz * 0.95, sz * 0.15);
        ctx.lineTo(sz * 0.1, sz * 0.75);
        ctx.lineTo(-sz * 0.8, sz * 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'spark') {
        // Sharp velocity-aligned anime impact spark needles with bright white core
        const ang = Math.atan2(p.vy, p.vx);
        const speedLen = Math.min(24, Math.max(sz * 2.2, Math.hypot(p.vx, p.vy) * 0.055));
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(speedLen * 0.65, 0);
        ctx.lineTo(-speedLen * 0.45, sz * 0.42);
        ctx.lineTo(-speedLen * 0.85, 0);
        ctx.lineTo(-speedLen * 0.45, -sz * 0.42);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(speedLen * 0.1, 0, speedLen * 0.28, Math.max(0.8, sz * 0.18), 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'nitro') {
        // Stylized anime velocity-streaked flame teardrops
        const ang = Math.atan2(p.vy, p.vx);
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.ellipse(0, 0, sz * 1.45, sz * 0.68, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.ellipse(sz * 0.22, 0, sz * 0.65, sz * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'confetti') {
        // Spinning colorful celebratory confetti ribbons
        ctx.translate(p.x, p.y);
        ctx.rotate(frac * 9 + p.vx * 0.03);
        const flipScaleY = 0.35 + Math.abs(Math.cos(frac * 12 + p.x * 0.05)) * 0.65;
        ctx.scale(1, flipScaleY);
        ctx.fillRect(-sz * 0.9, -sz * 0.45, sz * 1.8, sz * 0.9);
      } else if (p.kind === 'smoke') {
        // Seamless hand-inked anime billowing dust/exhaust cloud (dark ink silhouette behind lobes)
        const baseFill = p.color;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, sz + 1.3, 0, Math.PI * 2);
        ctx.arc(p.x - sz * 0.48, p.y - sz * 0.18, sz * 0.68 + 1.2, 0, Math.PI * 2);
        ctx.arc(p.x + sz * 0.44, p.y - sz * 0.12, sz * 0.58 + 1.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = baseFill;
        ctx.beginPath();
        ctx.arc(p.x, p.y, sz, 0, Math.PI * 2);
        ctx.arc(p.x - sz * 0.48, p.y - sz * 0.18, sz * 0.68, 0, Math.PI * 2);
        ctx.arc(p.x + sz * 0.44, p.y - sz * 0.12, sz * 0.58, 0, Math.PI * 2);
        ctx.fill();

        // Top sunlit cel highlight crescent inside the puff
        ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.beginPath();
        ctx.arc(p.x - sz * 0.18, p.y - sz * 0.3, sz * 0.42, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'water') {
        // Glossy anime river splash droplets aligned to velocity
        const ang = Math.atan2(p.vy, p.vx);
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.strokeStyle = 'rgba(12, 74, 110, 0.55)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(0, 0, sz * 1.35, sz * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.beginPath();
        ctx.ellipse(sz * 0.25, -sz * 0.16, sz * 0.42, sz * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'gem') {
        // Crystalline diamond shard particle with ink outline
        ctx.translate(p.x, p.y);
        ctx.rotate(frac * 5.2);
        ctx.strokeStyle = 'rgba(8, 51, 68, 0.7)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, -sz * 1.45);
        ctx.lineTo(sz * 0.9, 0);
        ctx.lineTo(0, sz * 1.45);
        ctx.lineTo(-sz * 0.9, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, sz, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawPopups(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    for (let i = 0; i < sim.popups.length; i++) {
      const pop = sim.popups[i];
      const frac = pop.life / pop.maxLife;
      const alpha = frac < 0.72 ? 1 : 1 - (frac - 0.72) / 0.28;
      const popScale = pop.scale * (frac < 0.14 ? 0.75 + (frac / 0.14) * 0.32 : 1.0);

      ctx.save();
      ctx.translate(pop.x, pop.y);
      ctx.scale(popScale, popScale);
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = '800 22px "Cairo", "Barlow Condensed", sans-serif';
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = 'rgba(10, 14, 20, 0.88)';
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);

      if (pop.subtext) {
        ctx.font = '700 13px "Cairo", sans-serif';
        ctx.lineWidth = 3;
        ctx.strokeText(pop.subtext, 0, 20);
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(pop.subtext, 0, 20);
      }

      ctx.restore();
    }
  }

  private drawWeatherOverlay(
    ctx: CanvasRenderingContext2D,
    biome: BiomeConfig,
    activeWeather: BiomeConfig['weatherType'],
    width: number,
    height: number,
    carVx: number,
    dt: number,
    time: number,
    quality: 'low' | 'medium' | 'high' = 'high'
  ): void {
    const clampedDt = Math.min(dt, 0.05);
    const step = quality === 'medium' ? 2 : 1;
    ctx.save();

    if (activeWeather === 'rain') {
      ctx.strokeStyle =
        biome.id === 'tokyo' ? 'rgba(125, 211, 252, 0.48)' : 'rgba(205, 232, 240, 0.38)';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      for (let i = 0; i < this.weather.length; i += step) {
        const w = this.weather[i];
        w.x += (w.vx * 2.2 - carVx * 0.00055) * clampedDt;
        w.y += (w.vy * 4.2 + 0.55) * clampedDt;
        if (w.x < -0.05) w.x += 1.1;
        if (w.x > 1.05) w.x -= 1.1;
        if (w.y > 1.05) w.y -= 1.1;

        const px = w.x * width;
        const py = w.y * height;
        ctx.moveTo(px, py);
        ctx.lineTo(px - 7, py + 22);
      }
      ctx.stroke();
    } else if (activeWeather === 'clear') {
      // Living anime clear-sky biome atmosphere (Tokyo sakura petals, Dubai bokeh, green leaves, Mars dust)
      const clearStep = quality === 'medium' ? 3 : 2;
      for (let i = 0; i < this.weather.length; i += clearStep) {
        const w = this.weather[i];
        w.x += (w.vx * 0.55 - carVx * 0.00022 - 0.015) * clampedDt;
        w.y += (0.028 + Math.sin(time * 1.8 + w.phase) * 0.016) * clampedDt;
        if (w.x < -0.06) w.x += 1.12;
        if (w.x > 1.06) w.x -= 1.12;
        if (w.y > 1.05) w.y -= 1.1;
        if (w.y < -0.05) w.y += 1.1;

        const px = w.x * width;
        const py = w.y * height;

        if (biome.id === 'tokyo') {
          // Drifting glowing pink cherry blossom sakura petals
          ctx.save();
          ctx.globalAlpha = Math.min(0.85, w.alpha + 0.25);
          ctx.translate(px, py);
          ctx.rotate(time * 2.6 + w.phase);
          ctx.fillStyle = i % 2 === 0 ? '#F9A8D4' : '#FBCFE8';
          ctx.beginPath();
          ctx.ellipse(0, 0, w.size * 1.35, w.size * 0.7, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (biome.id === 'dubai') {
          // Shimmering warm gold evening city bokeh sparkles
          const twinkle = 0.5 + 0.5 * Math.sin(time * 3.8 + w.phase);
          ctx.globalAlpha = w.alpha * 0.72 * twinkle;
          ctx.fillStyle = i % 3 === 0 ? '#38BDF8' : '#FDE68A';
          ctx.beginPath();
          ctx.arc(px, py, Math.max(1.4, w.size * 0.85), 0, Math.PI * 2);
          ctx.fill();
        } else if (biome.id === 'volcano') {
          // Floating fiery volcanic ash & glowing embers
          ctx.globalAlpha = w.alpha * 0.65;
          ctx.fillStyle = i % 2 === 0 ? '#FDBA74' : '#FB923C';
          ctx.beginPath();
          ctx.arc(px, py, Math.max(1.2, w.size * 0.72), 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Sunlit floating mountain leaves & golden pollen sparkles (Highlands / Kurdistan)
          if (i % 3 === 0) {
            ctx.save();
            ctx.globalAlpha = w.alpha * 0.7;
            ctx.translate(px, py);
            ctx.rotate(time * 2.1 + w.phase);
            ctx.fillStyle = '#86EFAC';
            ctx.beginPath();
            ctx.ellipse(0, 0, w.size * 1.25, w.size * 0.55, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else {
            ctx.globalAlpha = w.alpha * 0.52;
            ctx.fillStyle = '#FEF9C3';
            ctx.beginPath();
            ctx.arc(px, py, Math.max(1.1, w.size * 0.65), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    } else if (activeWeather === 'snow') {
      ctx.fillStyle = '#F8FCFF';
      for (let i = 0; i < this.weather.length; i += step) {
        const w = this.weather[i];
        w.x += (Math.sin(time * 1.5 + w.phase) * 0.032 - carVx * 0.00028) * clampedDt;
        w.y += (0.09 + w.vy * 0.55) * clampedDt;
        if (w.x < -0.06) w.x += 1.12;
        if (w.x > 1.06) w.x -= 1.12;
        if (w.y > 1.05) w.y -= 1.1;

        const px = w.x * width;
        const py = w.y * height;
        const r = Math.min(3.8, Math.max(1.4, w.size * 0.52));
        ctx.globalAlpha = Math.min(0.85, w.alpha + 0.25);
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (activeWeather === 'dust') {
      const isDesert = biome.id === 'desert' || biome.id === 'baghdad';
      for (let i = 0; i < this.weather.length; i += step) {
        const w = this.weather[i];
        const isVolcano = biome.id === 'volcano';
        const isWarmDust = isDesert || biome.id === 'cairo' || biome.id === 'baghdad';
        const speedMult = w.kind === 'streak' ? (isWarmDust ? 2.5 : 1.8) : isWarmDust ? 0.72 : 0.42;
        w.x += (w.vx * speedMult - carVx * 0.00024 - (isWarmDust ? 0.03 : 0)) * clampedDt;
        if (isVolcano) {
          // Rising volcanic embers floating upward through hot air
          w.y -= (0.11 + w.size * 0.015) * clampedDt;
          w.x += Math.sin(time * 2.6 + w.phase) * 0.025 * clampedDt;
        } else {
          w.y +=
            Math.sin(time * 1.4 + w.phase) * 0.02 * clampedDt +
            (w.kind === 'leaf' && !isWarmDust ? 0.025 * clampedDt : 0);
        }
        if (w.x < -0.08) w.x += 1.16;
        if (w.x > 1.08) w.x -= 1.16;
        if (w.y < -0.05) w.y += 1.1;
        if (w.y > 1.05) w.y -= 1.1;

        const px = w.x * width;
        const py = w.y * height;

        if (isVolcano) {
          const flicker = 0.55 + 0.45 * Math.sin(time * 9 + w.phase);
          ctx.globalAlpha = w.alpha * flicker;
          ctx.fillStyle = i % 3 === 0 ? '#FEF08A' : i % 2 === 0 ? '#FB923C' : '#EF4444';
          ctx.beginPath();
          ctx.arc(px, py, Math.max(1.2, w.size * 0.72), 0, Math.PI * 2);
          ctx.fill();
        } else if (w.kind === 'streak') {
          ctx.globalAlpha = w.alpha * (isWarmDust ? 0.85 : 1);
          ctx.strokeStyle = isWarmDust ? '#FDE68A' : '#FFFFFF';
          ctx.lineWidth = isWarmDust ? 1.5 : 1.2;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + w.size * (isWarmDust ? 1.3 : 1), py + 2);
          ctx.stroke();
        } else if (w.kind === 'leaf' && !isWarmDust) {
          ctx.globalAlpha = w.alpha * 0.72;
          ctx.fillStyle = '#A7F3D0';
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(time * 2.2 + w.phase);
          ctx.beginPath();
          ctx.ellipse(0, 0, w.size * 1.4, w.size * 0.65, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          ctx.globalAlpha = w.alpha * (isWarmDust ? 0.68 : 0.52);
          ctx.fillStyle = isWarmDust ? '#FCD34D' : '#FEF3C7';
          ctx.beginPath();
          ctx.arc(px, py, w.size * 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.restore();
  }

  /**
   * Dynamic screen-edge wind streaks + subtle Nitro/High-Speed radial vignette.
   */
  private drawSpeedLinesOverlay(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    speedKmh: number,
    nitroActive: boolean,
    time: number
  ): void {
    const strength = nitroActive ? 1 : Math.min(0.75, (speedKmh - 52) / 95);
    if (strength <= 0.05) return;

    ctx.save();

    // Subtle radial speed/nitro peripheral vignette for arcade rush feel
    if (nitroActive || speedKmh > 68) {
      const vigAlpha = nitroActive ? 0.24 : Math.min(0.14, ((speedKmh - 68) / 85) * 0.14);
      const cx = width * 0.5;
      const cy = height * 0.5;
      const outerR = Math.hypot(cx, cy);
      const vig = ctx.createRadialGradient(cx, cy, outerR * 0.54, cx, cy, outerR);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(
        1,
        nitroActive
          ? `rgba(14, 165, 233, ${vigAlpha.toFixed(3)})`
          : `rgba(8, 15, 28, ${vigAlpha.toFixed(3)})`
      );
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.lineCap = 'round';
    const lineCount = nitroActive ? 20 : 10;

    for (let i = 0; i < lineCount; i++) {
      const seed = hash2D(i, 503);
      const isTopBand = i % 2 === 0;
      const bandY = isTopBand
        ? (0.04 + seed * 0.24) * height
        : (0.72 + seed * 0.24) * height;
      const scroll = ((seed * 1.7 + time * (nitroActive ? 3.4 : 2.1)) % 1.35) - 0.18;
      const xStart = (1 - scroll) * width;
      const len = (58 + seed * 120) * (0.65 + strength * 0.65);

      ctx.globalAlpha = strength * (nitroActive ? 0.36 : 0.2) * (0.6 + 0.4 * Math.sin(time * 18 + i));
      ctx.strokeStyle = nitroActive && i % 3 === 0 ? '#7DD3FC' : '#FFFFFF';
      ctx.lineWidth = nitroActive ? 2.3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(xStart, bandY);
      ctx.lineTo(xStart + len, bandY);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Fast-moving (~1.32x camera parallax) softly blurred dark foreground silhouette layer
   * passing strictly along the bottom edge of the screen for dramatic 2.5D speed & depth
   * without blocking the road or HUD pedals.
   */
  private drawForegroundParallax(
    ctx: CanvasRenderingContext2D,
    biome: BiomeConfig,
    width: number,
    height: number,
    camX: number,
    time: number
  ): void {
    const parallax = 1.32;
    const scroll = camX * parallax;
    const spacing = 220;
    const startIdx = Math.floor((scroll - 160) / spacing);
    const count = Math.ceil((width + 320) / spacing);

    const silBase =
      biome.id === 'desert' || biome.id === 'cairo'
        ? '#1C0E08'
        : biome.id === 'volcano'
          ? '#14080B'
          : biome.id === 'tokyo'
            ? '#080C1C'
            : biome.id === 'forest'
              ? '#081211'
              : biome.id === 'snow'
                ? '#0C1622'
                : '#0C1410';

    ctx.save();
    // Subtle dark feathered ground vignette along the bottom 28px to anchor the foreground plane
    const edgeGrad = ctx.createLinearGradient(0, height - 34, 0, height);
    edgeGrad.addColorStop(0, 'rgba(8, 12, 16, 0)');
    edgeGrad.addColorStop(1, 'rgba(8, 12, 16, 0.42)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, height - 34, width, 34);

    // Render each silhouette with 2 soft outer feathered halo passes + dark core for optical DoF blur
    // without triggering costly GPU ctx.filter passes
    const drawSoftSilhouette = (traceFn: (pad: number) => void) => {
      ctx.fillStyle = silBase;
      ctx.globalAlpha = 0.14;
      traceFn(7);
      ctx.fill();

      ctx.globalAlpha = 0.24;
      traceFn(3.5);
      ctx.fill();

      ctx.globalAlpha = 0.62;
      traceFn(0);
      ctx.fill();
    };

    for (let i = 0; i < count; i++) {
      const idx = startIdx + i;
      const roll = hash2D(idx, 701);
      // Keep sparse (~55% occupancy) so the bottom stays airy and never crowds the HUD
      if (roll < 0.44) continue;

      const worldX = idx * spacing + hash2D(idx, 709) * (spacing * 0.7);
      const sx = worldX - scroll;
      const scale = 0.78 + hash2D(idx, 719) * 0.52;
      const kindRoll = hash2D(idx, 733);
      const sway = Math.sin(time * 2.4 + idx * 1.1) * 3.5;

      if (kindRoll < 0.42) {
        // Sweeping dark foreground grass tuft silhouettes
        const h = (32 + hash2D(idx, 743) * 26) * scale;
        drawSoftSilhouette((pad) => {
          ctx.beginPath();
          ctx.moveTo(sx - 24 * scale - pad, height + 6);
          ctx.quadraticCurveTo(sx - 18 * scale + sway * 0.4, height - h * 0.55, sx - 28 * scale + sway, height - h * 0.78 - pad * 0.5);
          ctx.quadraticCurveTo(sx - 8 * scale, height - h * 0.3, sx - 4 * scale, height + 2);
          ctx.quadraticCurveTo(sx + sway * 0.5, height - h * 0.68, sx + 4 * scale + sway * 1.1, height - h - pad * 0.6);
          ctx.quadraticCurveTo(sx + 10 * scale, height - h * 0.35, sx + 12 * scale, height + 2);
          ctx.quadraticCurveTo(sx + 20 * scale + sway * 0.6, height - h * 0.5, sx + 28 * scale + sway, height - h * 0.7 - pad * 0.4);
          ctx.lineTo(sx + 26 * scale + pad, height + 6);
          ctx.closePath();
        });
      } else if (kindRoll < 0.68) {
        // Low angular foreground boulder silhouette
        const rw = (36 + hash2D(idx, 751) * 26) * scale;
        const rh = (22 + hash2D(idx, 757) * 16) * scale;
        drawSoftSilhouette((pad) => {
          ctx.beginPath();
          ctx.moveTo(sx - rw - pad, height + 6);
          ctx.lineTo(sx - rw * 0.65 - pad * 0.5, height - rh * 0.78 - pad * 0.5);
          ctx.lineTo(sx - rw * 0.1, height - rh - pad * 0.6);
          ctx.lineTo(sx + rw * 0.58 + pad * 0.5, height - rh * 0.68 - pad * 0.4);
          ctx.lineTo(sx + rw + pad, height + 6);
          ctx.closePath();
        });
      } else if (kindRoll < 0.86) {
        // Soft bush tip canopy peeking up along the very bottom frame
        const r = (24 + hash2D(idx, 761) * 16) * scale;
        drawSoftSilhouette((pad) => {
          ctx.beginPath();
          ctx.arc(sx - r * 0.85, height - r * 0.25, r * 0.72 + pad, 0, Math.PI * 2);
          ctx.arc(sx, height - r * 0.52, r * 0.9 + pad, 0, Math.PI * 2);
          ctx.arc(sx + r * 0.85, height - r * 0.22, r * 0.68 + pad, 0, Math.PI * 2);
        });
      } else {
        // Occasional dark weathered wooden fence post top zipping past in foreground
        const ph = (44 + hash2D(idx, 769) * 18) * scale;
        const pw = 11 * scale;
        const tilt = (hash2D(idx, 773) - 0.5) * 6;
        drawSoftSilhouette((pad) => {
          ctx.beginPath();
          ctx.moveTo(sx - pw * 0.5 - pad * 0.6, height + 6);
          ctx.lineTo(sx - pw * 0.45 + tilt - pad * 0.6, height - ph - pad * 0.5);
          ctx.lineTo(sx + pw * 0.45 + tilt + pad * 0.6, height - ph - 3 - pad * 0.5);
          ctx.lineTo(sx + pw * 0.5 + pad * 0.6, height + 6);
          ctx.closePath();
        });
      }
    }

    ctx.restore();
  }
}

/**
 * Helper to draw a static side-profile mini vehicle preview inside the Garage modal
 */
export function renderVehiclePreviewCanvas(
  canvas: HTMLCanvasElement,
  vehicleId: VehicleId,
  equippedGadget: string,
  skinId: VehicleSkinId = 'stock'
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || 260;
  const h = canvas.clientHeight || 120;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const cfg = applyVehicleSkin(VEHICLES[vehicleId], skinId);
  const sim = new GameSimulation(
    'highlands',
    vehicleId,
    { engine: 1, suspension: 1, tires: 1, fuel: 1, awd: 1 },
    equippedGadget as 'nitro' | 'magnet' | 'glider',
    { nitro: 1, magnet: 1, glider: 1 },
    undefined,
    0,
    'stages',
    skinId
  );
  const fitScale = Math.min(w / 172, h / 86);
  const sizeMul =
    vehicleId === 'monster' || vehicleId === 'desert_beast' || vehicleId === 'titan_6x6'
      ? 0.86
      : 0.95;
  const scale = fitScale * sizeMul;
  ctx.translate(w * 0.5, h * 0.65);
  ctx.scale(scale, scale);

  // Garage floor shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 32, 72, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  const b = sim.body;
  const ox = b.x;
  const oy = b.y + 18;
  b.x = 0;
  b.y = -18;
  b.rearWheel.worldX -= ox;
  b.rearWheel.worldY -= oy;
  b.frontWheel.worldX -= ox;
  b.frontWheel.worldY -= oy;
  b.gliderDeploy = equippedGadget === 'glider' ? 0.85 : 0;

  const renderer = new GameRenderer();
  renderer.drawVehicle(ctx, b, cfg, equippedGadget, 0.5, false, skinId);

  ctx.restore();
}
