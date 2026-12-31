import {
  computeCockpitHorizonY,
  computeCockpitSuspensionImpulse,
  computeCoinCockpitLaneOffset,
  computeSteeringWheelPose,
  projectForwardSample,
} from './cockpitProjection';
import { GameSimulation } from './physics';
import { BIOMES } from './progression';
import { PIXELS_PER_METER, VEHICLE_START_X } from './terrain';
import type { BiomeConfig, RenderOptions, VehicleConfig, WeatherKind } from './types';

interface DepthWeatherParticle {
  /** Normalized radial angle around screen center */
  angle: number;
  /** Depth 0.08 (far) .. 1.0 (near windshield) */
  z: number;
  /** Horizontal normalized position for rain/dust streaks */
  x: number;
  /** Vertical normalized position */
  y: number;
  speed: number;
  size: number;
  phase: number;
}

interface RoadSlice {
  dz: number;
  worldX: number;
  worldY: number;
  screenY: number;
  scale: number;
  roadHalfW: number;
  isBridge: boolean;
  bandParity: number;
  postIndex: number;
}

interface StageGrade {
  fogHex: string;
  fogStrength: number;
  gradeTint: string;
  vignetteAlpha: number;
  headlightStrength: number;
  reflectiveRoad: boolean;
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
  return `rgb(${Math.round(r1 + (r2 - r1) * clampT)}, ${Math.round(g1 + (g2 - g1) * clampT)}, ${Math.round(b1 + (b2 - b1) * clampT)})`;
}

function getStageGrade(biome: BiomeConfig): StageGrade {
  switch (biome.id) {
    case 'snow':
      return {
        fogHex: '#D8ECFC',
        fogStrength: 0.86,
        gradeTint: 'rgba(147, 197, 253, 0.09)',
        vignetteAlpha: 0.34,
        headlightStrength: 0.52,
        reflectiveRoad: true,
      };
    case 'desert':
      return {
        fogHex: '#F4BC84',
        fogStrength: 0.78,
        gradeTint: 'rgba(251, 146, 60, 0.08)',
        vignetteAlpha: 0.28,
        headlightStrength: 0.24,
        reflectiveRoad: false,
      };
    case 'baghdad':
      return {
        fogHex: '#EC9E68',
        fogStrength: 0.82,
        gradeTint: 'rgba(245, 158, 11, 0.1)',
        vignetteAlpha: 0.34,
        headlightStrength: 0.42,
        reflectiveRoad: false,
      };
    case 'dubai':
      return {
        fogHex: '#2E2859',
        fogStrength: 0.84,
        gradeTint: 'rgba(56, 189, 248, 0.08)',
        vignetteAlpha: 0.42,
        headlightStrength: 0.76,
        reflectiveRoad: true,
      };
    case 'forest':
      return {
        fogHex: '#638088',
        fogStrength: 0.86,
        gradeTint: 'rgba(20, 83, 95, 0.11)',
        vignetteAlpha: 0.38,
        headlightStrength: 0.64,
        reflectiveRoad: true,
      };
    case 'kurdistan':
      return {
        fogHex: '#C2DFF0',
        fogStrength: 0.74,
        gradeTint: 'rgba(56, 189, 248, 0.05)',
        vignetteAlpha: 0.26,
        headlightStrength: 0.22,
        reflectiveRoad: false,
      };
    case 'cairo':
      return {
        fogHex: '#EAB676',
        fogStrength: 0.78,
        gradeTint: 'rgba(245, 158, 11, 0.09)',
        vignetteAlpha: 0.3,
        headlightStrength: 0.32,
        reflectiveRoad: false,
      };
    case 'volcano':
      return {
        fogHex: '#9E3318',
        fogStrength: 0.86,
        gradeTint: 'rgba(249, 115, 22, 0.12)',
        vignetteAlpha: 0.44,
        headlightStrength: 0.82,
        reflectiveRoad: false,
      };
    case 'tokyo':
      return {
        fogHex: '#3B235A',
        fogStrength: 0.85,
        gradeTint: 'rgba(244, 63, 94, 0.09)',
        vignetteAlpha: 0.44,
        headlightStrength: 0.86,
        reflectiveRoad: true,
      };
    default:
      return {
        fogHex: '#C7E2F4',
        fogStrength: 0.72,
        gradeTint: 'rgba(254, 240, 138, 0.05)',
        vignetteAlpha: 0.25,
        headlightStrength: 0.22,
        reflectiveRoad: false,
      };
  }
}

export class CockpitRenderer {
  private weatherParticles: DepthWeatherParticle[] = [];
  private carbonPattern: CanvasPattern | null = null;
  private leatherPattern: CanvasPattern | null = null;
  private roadGrainPattern: CanvasPattern | null = null;
  private smoothPitch = 0;
  private smoothWheelRot = 0;
  private smoothBounceY = 0;
  private smoothCabinRoll = 0;
  private wiperPhase = 0;

  constructor() {
    for (let i = 0; i < 64; i++) {
      const golden = (i * 0.61803398875) % 1;
      this.weatherParticles.push({
        angle: (i / 64) * Math.PI * 2 + golden * 0.45,
        z: 0.08 + ((i * 0.371) % 0.92),
        x: (i * 0.2713 + 0.07) % 1,
        y: (i * 0.4197 + 0.05) % 1,
        speed: 0.26 + (i % 6) * 0.085,
        size: 1.5 + (i % 4) * 0.95,
        phase: i * 1.37,
      });
    }
  }

  private ensureProceduralTextures(ctx: CanvasRenderingContext2D): void {
    if (this.carbonPattern && this.leatherPattern && this.roadGrainPattern) return;
    if (typeof document === 'undefined') return;

    // 1. Woven diagonal Carbon-Fiber pattern (24x24)
    if (!this.carbonPattern) {
      const c = document.createElement('canvas');
      c.width = 24;
      c.height = 24;
      const g = c.getContext('2d');
      if (g) {
        g.fillStyle = '#0E141D';
        g.fillRect(0, 0, 24, 24);
        for (let y = 0; y < 24; y += 6) {
          for (let x = 0; x < 24; x += 12) {
            const shift = ((y / 6) % 2) * 6;
            const px = (x + shift) % 24;
            const grad = g.createLinearGradient(px, y, px + 6, y + 6);
            grad.addColorStop(0, 'rgba(255,255,255,0.08)');
            grad.addColorStop(0.5, 'rgba(148,163,184,0.03)');
            grad.addColorStop(1, 'rgba(0,0,0,0.34)');
            g.fillStyle = grad;
            g.fillRect(px, y, 6, 5);
            g.fillStyle = 'rgba(0,0,0,0.28)';
            g.fillRect((px + 6) % 24, y, 6, 5);
          }
        }
        this.carbonPattern = ctx.createPattern(c, 'repeat');
      }
    }

    // 2. Pebbled Automotive Leather Grain pattern (32x32)
    if (!this.leatherPattern) {
      const c = document.createElement('canvas');
      c.width = 32;
      c.height = 32;
      const g = c.getContext('2d');
      if (g) {
        g.fillStyle = '#17202C';
        g.fillRect(0, 0, 32, 32);
        let seed = 4219;
        const rand = () => {
          seed = (seed * 16807) % 2147483647;
          return (seed - 1) / 2147483646;
        };
        for (let i = 0; i < 120; i++) {
          const rx = rand() * 32;
          const ry = rand() * 32;
          const rad = 0.7 + rand() * 1.3;
          g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.038)' : 'rgba(0,0,0,0.22)';
          g.beginPath();
          g.arc(rx, ry, rad, 0, Math.PI * 2);
          g.fill();
        }
        this.leatherPattern = ctx.createPattern(c, 'repeat');
      }
    }

    // 3. Road Surface Asphalt / Gravel / Snow Noise Grain pattern (64x64)
    if (!this.roadGrainPattern) {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const g = c.getContext('2d');
      if (g) {
        g.clearRect(0, 0, 64, 64);
        let seed = 9187;
        const rand = () => {
          seed = (seed * 16807) % 2147483647;
          return (seed - 1) / 2147483646;
        };
        for (let i = 0; i < 260; i++) {
          const rx = rand() * 64;
          const ry = rand() * 64;
          const w = 1 + rand() * 2.2;
          const h = 1 + rand() * 1.4;
          g.fillStyle =
            i % 3 === 0 ? 'rgba(255,255,255,0.075)' : 'rgba(10,15,24,0.13)';
          g.fillRect(rx, ry, w, h);
        }
        this.roadGrainPattern = ctx.createPattern(c, 'repeat');
      }
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    width: number,
    height: number,
    dt: number,
    options?: RenderOptions
  ): void {
    const isMobileCanvas = width <= 960 || height <= 540;
    const highQuality = !isMobileCanvas && options?.graphicsQuality !== 'low';
    if (highQuality) {
      this.ensureProceduralTextures(ctx);
    }

    const biome = BIOMES[sim.terrain.biomeId];
    const grade = getStageGrade(biome);
    const activeWeather = sim.activeWeather;
    const vehicle = sim.vehicleConfig;
    const body = sim.body;
    const t = sim.elapsedTime;
    const isPortrait = height > width * 1.05;

    const clampedDt = Math.min(dt, 0.05);
    const pitchBlend = dt > 0 ? 1 - Math.exp(-clampedDt * 13) : 1;
    const normAngle = Math.atan2(Math.sin(body.angle), Math.cos(body.angle));
    this.smoothPitch += (normAngle - this.smoothPitch) * pitchBlend;

    const wheelPose = computeSteeringWheelPose({
      carPitchAngle: this.smoothPitch,
      angularVel: body.omega,
      speedKmh: body.speedKmh,
      throttle: body.throttleSmooth,
      braking: !body.airborne && body.throttleSmooth < 0.05 && body.vx > 20,
      nitroActive: body.nitroActive,
      airborne: body.airborne,
      rearSuspensionExt: body.rearWheel.extension,
      frontSuspensionExt: body.frontWheel.extension,
      elapsedTime: t,
    });

    const suspImpulse = computeCockpitSuspensionImpulse({
      rearExtension: body.rearWheel.extension,
      frontExtension: body.frontWheel.extension,
      restExtension: vehicle.restSuspension,
      vy: body.vy,
      airborne: body.airborne,
    });

    const blend = dt > 0 ? 1 - Math.exp(-clampedDt * 15) : 1;
    const combinedTargetBounce = wheelPose.bounceY * 0.55 + suspImpulse.targetBounceY * 0.72;
    this.smoothWheelRot += (wheelPose.rotationRad - this.smoothWheelRot) * blend;
    this.smoothBounceY += (combinedTargetBounce - this.smoothBounceY) * blend;
    this.smoothCabinRoll += (suspImpulse.targetRollRad - this.smoothCabinRoll) * blend;

    if (dt > 0 && activeWeather === 'rain') {
      this.wiperPhase += clampedDt * 3.2;
    }

    const shakeEnabled = options?.screenShake !== false;
    const shakeMag = shakeEnabled ? Math.min(1, sim.trauma * sim.trauma) : 0;
    const shakeX = shakeMag > 0.002 ? Math.sin(t * 73) * shakeMag * 12 : 0;
    const shakeY = shakeMag > 0.002 ? Math.cos(t * 61) * shakeMag * 10 : 0;
    const microVibX = shakeEnabled ? wheelPose.shakeX * 0.5 : 0;

    const centerX = width * 0.5 + shakeX + microVibX;
    const horizonY =
      computeCockpitHorizonY(height, this.smoothPitch, this.smoothBounceY * 0.48) + shakeY;
    const focalLength = isPortrait ? width * 0.72 : Math.min(width * 0.54, height * 0.8);
    const eyeWorldY = body.y - 46;

    ctx.save();

    // 1. Atmospheric Sky, Sun Corona, Volumetric God-Rays, Painterly Clouds & Layered Mountains / Skylines
    this.drawSkyAndAtmosphere(ctx, biome, grade, width, height, horizonY, body.x, t, highQuality);

    // 2. Rich Layered Pseudo-3D Road (adaptive slice count: 22 on mobile for rock-solid 60 FPS)
    const sliceCount = isMobileCanvas ? 22 : options?.graphicsQuality === 'low' ? 20 : 32;
    const slices = this.buildRoadSlices(sim, eyeWorldY, focalLength, width, horizonY, sliceCount);
    this.drawPseudo3DRoad(
      ctx,
      biome,
      grade,
      slices,
      width,
      height,
      centerX,
      horizonY,
      body.x,
      highQuality
    );

    // 3. Forward Volumetric Headlight Beams projecting onto road & cutting through mist
    this.drawHeadlightBeams(
      ctx,
      biome,
      grade,
      width,
      height,
      centerX,
      horizonY,
      this.smoothBounceY,
      body.nitroActive
    );

    // 4. Perspective Scenery, 3D Spinning Weaving Coins with Sparkle Bloom, Gems, Pulsing Fuel Cans & Glowing Gates
    this.drawProjectedWorldObjects(
      ctx,
      sim,
      biome,
      grade,
      eyeWorldY,
      focalLength,
      width,
      height,
      centerX,
      horizonY,
      t,
      highQuality
    );

    // 5. Depth-Scaled Windshield Weather (Approaching Snowflakes / Velocity Rain / Sunlit Dust), Glass Glare & Wiper
    this.drawWindshieldGlassAndWeather(
      ctx,
      biome,
      grade,
      activeWeather,
      width,
      height,
      centerX,
      horizonY,
      body.speedKmh,
      this.smoothPitch,
      clampedDt,
      t,
      highQuality
    );

    // 6. High-Speed & Nitro Radial Motion Streaks
    if (!body.crashed && (body.speedKmh > 52 || body.nitroActive)) {
      this.drawSpeedStreaks(ctx, width, height, centerX, horizonY, body.speedKmh, body.nitroActive, t);
    }

    // 7. Cohesive Stage Color Grading & Subtle Atmospheric Wash over the Windshield View
    this.drawStageColorGrading(ctx, grade, width, height);

    // 8. Sculpted Sloping Car Hood / Bonnet with Dynamic Ambient Sky Reflections
    ctx.save();
    ctx.translate(centerX, height * 0.85);
    ctx.rotate(this.smoothCabinRoll);
    ctx.translate(-centerX, -height * 0.85);

    this.drawSculptedHood(
      ctx,
      biome,
      vehicle,
      width,
      height,
      centerX,
      this.smoothBounceY,
      this.smoothPitch,
      isPortrait
    );

    // 9. Detailed Windshield Framing (Angled A-Pillars, Top Header & Rear-View Mirror with Live Sky Reflection)
    this.drawWindshieldFrameAndMirror(
      ctx,
      biome,
      width,
      height,
      centerX,
      this.smoothBounceY,
      this.smoothPitch,
      isPortrait
    );

    // 10. Contoured Pebbled-Leather & Carbon-Fiber Dashboard + Illuminated Emissive-Bloom Instrument Cluster
    this.drawDetailedDashboard(
      ctx,
      sim,
      biome,
      vehicle,
      width,
      height,
      centerX,
      this.smoothBounceY,
      this.smoothPitch,
      isPortrait,
      t
    );

    // 11. Thick Contoured Leather Racing Steering Wheel + Realistic Stylized Gloved Driver Hands (9 & 3 o'clock)
    this.drawSteeringWheelAndHands(
      ctx,
      vehicle,
      width,
      height,
      centerX,
      this.smoothWheelRot,
      this.smoothBounceY,
      wheelPose.gripTension,
      body.nitroActive,
      isPortrait
    );

    ctx.restore();

    // 12. Shield Glow / Crash Feedback Vignette
    if (sim.shieldTimer > 0 && !body.crashed) {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.48)';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, width - 10, height - 10);
    }
    if (body.crashed) {
      ctx.fillStyle = 'rgba(130, 18, 18, 0.3)';
      ctx.fillRect(0, 0, width, height);
    }

    ctx.restore();
  }

  private drawSkyAndAtmosphere(
    ctx: CanvasRenderingContext2D,
    biome: BiomeConfig,
    grade: StageGrade,
    width: number,
    height: number,
    horizonY: number,
    worldX: number,
    time: number,
    highQuality: boolean
  ): void {
    const skyBottom = Math.max(height * 0.74, horizonY + 110);
    const skyGrad = ctx.createLinearGradient(0, 0, 0, skyBottom);
    skyGrad.addColorStop(0, biome.skyTop);
    skyGrad.addColorStop(0.55, biome.skyMid);
    skyGrad.addColorStop(1, biome.skyHorizon);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    const sunX = width * biome.sunXRatio;
    const sunY = Math.min(horizonY - 36, height * biome.sunYRatio + (horizonY - height * 0.42) * 0.25);
    const isWarm =
      biome.id === 'desert' || biome.id === 'baghdad' || biome.id === 'dubai' || biome.id === 'highlands';

    // Radiant Atmospheric Sun Corona
    const coronaR = Math.max(width, height) * 0.34;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, coronaR);
    sunGlow.addColorStop(0, biome.sunColor);
    sunGlow.addColorStop(0.14, biome.sunGlow);
    sunGlow.addColorStop(0.42, isWarm ? 'rgba(253, 186, 116, 0.14)' : 'rgba(186, 230, 253, 0.12)');
    sunGlow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, width, skyBottom);

    // Volumetric Diagonal Sunbeams / God-Rays
    if (highQuality && biome.id !== 'forest') {
      ctx.save();
      const rayLen = Math.hypot(width, height) * 0.95;
      for (let i = 0; i < 6; i++) {
        const drift = Math.sin(time * 0.24 + i * 1.4) * 0.032;
        const angle = 1.55 + i * 0.2 + drift;
        const spread = 0.032 + (i % 2) * 0.02;
        const alpha =
          (biome.id === 'desert' || biome.id === 'baghdad' ? 0.1 : biome.id === 'snow' ? 0.06 : 0.08) *
          (0.75 + 0.25 * Math.sin(time * 0.55 + i));
        const endX = sunX + Math.cos(angle) * rayLen;
        const endY = sunY + Math.sin(angle) * rayLen;
        const rayGrad = ctx.createLinearGradient(sunX, sunY, endX, endY);
        rayGrad.addColorStop(
          0,
          isWarm
            ? `rgba(255, 248, 212, ${(alpha * 1.5).toFixed(3)})`
            : `rgba(232, 246, 255, ${(alpha * 1.35).toFixed(3)})`
        );
        rayGrad.addColorStop(
          0.55,
          isWarm
            ? `rgba(253, 204, 132, ${(alpha * 0.45).toFixed(3)})`
            : `rgba(191, 219, 254, ${(alpha * 0.4).toFixed(3)})`
        );
        rayGrad.addColorStop(1, 'rgba(255, 240, 200, 0)');
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(sunX, sunY);
        ctx.lineTo(sunX + Math.cos(angle - spread) * rayLen, sunY + Math.sin(angle - spread) * rayLen);
        ctx.lineTo(sunX + Math.cos(angle + spread) * rayLen, sunY + Math.sin(angle + spread) * rayLen);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Sun / Moon disc
    ctx.fillStyle = biome.sunColor;
    ctx.globalAlpha = biome.id === 'forest' ? 0.52 : 0.95;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Multi-pass painterly clouds (cool shadow underside + sculpted body + warm sunlit rim)
    const cloudShadow =
      biome.id === 'desert' || biome.id === 'baghdad'
        ? 'rgba(154, 82, 68, 0.34)'
        : biome.id === 'dubai'
          ? 'rgba(42, 36, 78, 0.4)'
          : 'rgba(130, 162, 194, 0.35)';
    const cloudBody =
      biome.id === 'desert' || biome.id === 'baghdad'
        ? 'rgba(253, 218, 174, 0.48)'
        : biome.id === 'forest'
          ? 'rgba(176, 204, 212, 0.28)'
          : biome.id === 'dubai'
            ? 'rgba(92, 82, 138, 0.35)'
            : 'rgba(244, 250, 255, 0.55)';
    const cloudRim =
      biome.id === 'desert' || biome.id === 'baghdad'
        ? 'rgba(255, 248, 220, 0.65)'
        : 'rgba(255, 255, 255, 0.68)';

    for (let i = 0; i < 6; i++) {
      const cx =
        (((i * 290 + time * (7 + (i % 3) * 2.6) - worldX * 0.014) % (width + 280)) +
          (width + 280)) %
          (width + 280) -
        140;
      const cy = Math.max(42, horizonY - 122 - (i % 3) * 42);
      const s = 0.85 + (i % 3) * 0.26;

      ctx.fillStyle = cloudShadow;
      ctx.beginPath();
      ctx.ellipse(cx + 22 * s, cy + 7 * s, 46 * s, 14 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = cloudBody;
      ctx.beginPath();
      ctx.arc(cx, cy, 22 * s, 0, Math.PI * 2);
      ctx.arc(cx + 22 * s, cy - 9 * s, 28 * s, 0, Math.PI * 2);
      ctx.arc(cx + 48 * s, cy, 21 * s, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = cloudRim;
      ctx.beginPath();
      ctx.arc(cx + 22 * s, cy - 15 * s, 16 * s, 0, Math.PI * 2);
      ctx.arc(cx + 4 * s, cy - 7 * s, 11 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant Layered Mountain Ridges with Snow Caps & Atmospheric Perspective
    if (biome.id !== 'dubai') {
      // Far mountain layer
      const farPeakCol = mixHex(biome.farMountain, grade.fogHex, 0.34);
      ctx.fillStyle = farPeakCol;
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 90);
      const step = 44;
      const peaks: Array<{ x: number; y: number }> = [];
      for (let sx = 0; sx <= width + step; sx += step) {
        const amp = biome.id === 'kurdistan' || biome.id === 'snow' ? 78 : 50;
        const h1 = Math.sin(sx * 0.0058 + worldX * 0.00016) * amp;
        const h2 = Math.cos(sx * 0.0135 - worldX * 0.0001) * (amp * 0.44);
        const py = horizonY - 16 - Math.max(0, h1 + h2 + 28);
        ctx.lineTo(sx, py);
        peaks.push({ x: sx, y: py });
      }
      ctx.lineTo(width, horizonY + 90);
      ctx.closePath();
      ctx.fill();

      // Sculpted sunlit alpine snow ridges (natural snow-draped peaks instead of tiny triangles)
      if (biome.id === 'highlands' || biome.id === 'kurdistan' || biome.id === 'snow') {
        const snowCol = mixHex('#F8FAFC', grade.fogHex, 0.22);
        const snowShadow = mixHex('#CBD5E1', grade.fogHex, 0.35);
        for (let i = 1; i < peaks.length - 1; i++) {
          const prev = peaks[i - 1];
          const cur = peaks[i];
          const next = peaks[i + 1];
          if (cur.y <= prev.y && cur.y < next.y && cur.y < horizonY - 44) {
            const dropH = biome.id === 'snow' ? 46 : 30;
            const spanW = biome.id === 'snow' ? 56 : 38;
            ctx.fillStyle = snowCol;
            ctx.beginPath();
            ctx.moveTo(cur.x, cur.y);
            ctx.lineTo(cur.x + spanW, cur.y + dropH);
            ctx.lineTo(cur.x + spanW * 0.42, cur.y + dropH * 0.72);
            ctx.lineTo(cur.x + spanW * 0.1, cur.y + dropH * 0.96);
            ctx.lineTo(cur.x - spanW * 0.28, cur.y + dropH * 0.68);
            ctx.lineTo(cur.x - spanW * 0.85, cur.y + dropH * 0.92);
            ctx.closePath();
            ctx.fill();
            // Cool shadow facet on left slope
            ctx.fillStyle = snowShadow;
            ctx.beginPath();
            ctx.moveTo(cur.x, cur.y);
            ctx.lineTo(cur.x - spanW * 0.28, cur.y + dropH * 0.68);
            ctx.lineTo(cur.x - spanW * 0.85, cur.y + dropH * 0.92);
            ctx.closePath();
            ctx.fill();
          }
        }
      }

      // Mid-distance forested / dune ridge
      ctx.fillStyle = mixHex(biome.midMountain, grade.fogHex, 0.42);
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 80);
      for (let sx = 0; sx <= width + 36; sx += 36) {
        const ridge =
          Math.sin(sx * 0.009 - worldX * 0.00032 + 1.4) * 24 +
          Math.cos(sx * 0.02 + worldX * 0.00022) * 12;
        ctx.lineTo(sx, horizonY - 6 - Math.max(0, ridge + 14));
      }
      ctx.lineTo(width, horizonY + 80);
      ctx.closePath();
      ctx.fill();
    }

    // Baghdad Iconic Sunset Domes, Minarets & Golden Crescents
    if (biome.id === 'baghdad') {
      const baseH = horizonY + 4;
      const offsets = [-280, -130, 125, 290];
      for (const ox of offsets) {
        const bx = width * 0.5 + ox;
        ctx.fillStyle = mixHex('#4B222A', grade.fogHex, 0.28);
        ctx.fillRect(bx - 42, baseH - 76, 9, 80);
        ctx.beginPath();
        ctx.moveTo(bx - 24, baseH + 4);
        ctx.quadraticCurveTo(bx + 12, baseH - 74, bx + 48, baseH + 4);
        ctx.closePath();
        ctx.fill();
        // Golden sunset dome crown highlight
        ctx.fillStyle = 'rgba(251, 191, 36, 0.65)';
        ctx.beginPath();
        ctx.arc(bx - 37.5, baseH - 79, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Dubai Iconic Twilight Skyline + Glowing Burj Khalifa Spire
    if (biome.id === 'dubai') {
      const baseH = horizonY + 6;
      const cx = width * 0.52;
      const sideTowers = [
        { dx: -320, w: 42, h: 118 },
        { dx: -255, w: 48, h: 154 },
        { dx: -175, w: 42, h: 122 },
        { dx: -115, w: 34, h: 96 },
        { dx: 105, w: 44, h: 138 },
        { dx: 175, w: 54, h: 168 },
        { dx: 255, w: 40, h: 116 },
      ];
      for (const tw of sideTowers) {
        ctx.fillStyle = '#181E3E';
        ctx.fillRect(cx + tw.dx, baseH - tw.h, tw.w, tw.h + 14);
        ctx.fillStyle = 'rgba(125, 211, 252, 0.36)';
        for (let wy = baseH - tw.h + 12; wy < baseH - 10; wy += 13) {
          ctx.fillRect(cx + tw.dx + 6, wy, tw.w - 12, 2.5);
        }
        // Rooftop aviation light
        ctx.fillStyle = 'rgba(248, 113, 113, 0.75)';
        ctx.beginPath();
        ctx.arc(cx + tw.dx + tw.w * 0.5, baseH - tw.h - 2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      // Burj Khalifa spire with neon accent + pulsing red beacon
      ctx.fillStyle = '#131934';
      ctx.beginPath();
      ctx.moveTo(cx - 28, baseH + 10);
      ctx.lineTo(cx - 14, baseH - 118);
      ctx.lineTo(cx - 4, baseH - 214);
      ctx.lineTo(cx, baseH - 246);
      ctx.lineTo(cx + 4, baseH - 214);
      ctx.lineTo(cx + 14, baseH - 118);
      ctx.lineTo(cx + 28, baseH + 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, baseH - 246);
      ctx.lineTo(cx + 14, baseH - 118);
      ctx.stroke();
      const beaconAlpha = 0.45 + 0.55 * Math.sin(time * 4.2);
      ctx.fillStyle = `rgba(248, 113, 113, ${beaconAlpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(cx, baseH - 248, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Layered Volumetric Horizon Fog Veil blending sky seamlessly into distant road
    const fogGrad = ctx.createLinearGradient(0, horizonY - 72, 0, horizonY + 58);
    fogGrad.addColorStop(0, 'rgba(255,255,255,0)');
    fogGrad.addColorStop(0.52, grade.fogHex);
    fogGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = Math.min(0.68, biome.fogAlpha + 0.24);
    ctx.fillStyle = fogGrad;
    ctx.fillRect(0, horizonY - 72, width, 130);
    ctx.globalAlpha = 1;
  }

  private buildRoadSlices(
    sim: GameSimulation,
    eyeWorldY: number,
    focalLength: number,
    width: number,
    horizonY: number,
    sliceCount = 26
  ): RoadSlice[] {
    const slices: RoadSlice[] = [];
    const COUNT = Math.max(12, sliceCount);
    const minDz = 20;
    const maxDz = 1440;

    for (let i = 0; i <= COUNT; i++) {
      const t = i / COUNT;
      const dz = minDz * Math.pow(maxDz / minDz, t);
      const worldX = sim.body.x + dz;
      const worldY = sim.terrain.getSurfaceHeight(worldX);
      const relY = worldY - eyeWorldY;
      const proj = projectForwardSample(dz, relY, 0, focalLength, width, horizonY);
      const isBridge = sim.terrain.getBridgeAt(worldX) !== null;
      const bandParity = Math.abs(Math.floor(worldX / 66) % 2);
      const postIndex = Math.floor(worldX / 155);

      slices.push({
        dz,
        worldX,
        worldY,
        screenY: proj.screenY,
        scale: proj.scale,
        roadHalfW: proj.roadHalfWidth * 0.36,
        isBridge,
        bandParity,
        postIndex,
      });
    }
    return slices;
  }

  private drawPseudo3DRoad(
    ctx: CanvasRenderingContext2D,
    biome: BiomeConfig,
    grade: StageGrade,
    slices: RoadSlice[],
    width: number,
    height: number,
    centerX: number,
    horizonY: number,
    carWorldX: number,
    highQuality: boolean
  ): void {
    // Ground base gradient beneath horizon
    const groundGrad = ctx.createLinearGradient(0, horizonY, 0, height);
    groundGrad.addColorStop(0, mixHex(biome.grassShadow, grade.fogHex, 0.55));
    groundGrad.addColorStop(0.45, biome.grassTop);
    groundGrad.addColorStop(1, biome.dirtMid);
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, Math.max(0, horizonY - 4), width, height - Math.max(0, horizonY - 4));

    const roadBaseDark =
      biome.id === 'dubai' || biome.id === 'tokyo'
        ? biome.id === 'tokyo'
          ? '#14192C'
          : '#1C2536'
        : biome.id === 'volcano'
          ? '#241D21'
          : biome.id === 'snow'
            ? '#647C98'
            : biome.id === 'baghdad' || biome.id === 'desert' || biome.id === 'cairo'
              ? '#523624'
              : biome.id === 'forest'
                ? '#2B3636'
                : '#3E3026';
    const roadBaseLight =
      biome.id === 'dubai' || biome.id === 'tokyo'
        ? biome.id === 'tokyo'
          ? '#1E2742'
          : '#263348'
        : biome.id === 'volcano'
          ? '#342A30'
          : biome.id === 'snow'
            ? '#7B95B2'
            : biome.id === 'baghdad' || biome.id === 'desert' || biome.id === 'cairo'
              ? '#64432C'
              : biome.id === 'forest'
                ? '#364343'
                : '#4E3D30';

    const bankCrestColor =
      biome.id === 'snow'
        ? '#F1F8FF'
        : biome.id === 'desert' || biome.id === 'baghdad' || biome.id === 'cairo'
          ? '#E5B275'
          : biome.grassHighlight;
    const bankSlopeColor =
      biome.id === 'snow'
        ? '#9DB7D4'
        : biome.id === 'desert' || biome.id === 'baghdad' || biome.id === 'cairo'
          ? '#8A5634'
          : biome.dirtTop;

    const shoulderA = biome.id === 'snow' ? '#E2F1FF' : '#F8FAFC';
    const shoulderB =
      biome.id === 'tokyo'
        ? '#F43F5E'
        : biome.id === 'volcano'
          ? '#F97316'
          : biome.id === 'dubai'
            ? '#0EA5E9'
            : biome.id === 'baghdad' || biome.id === 'desert' || biome.id === 'cairo'
              ? '#D97706'
              : biome.id === 'snow'
                ? '#EF4444'
                : '#DC2626';

    let highestVisibleY = height + 40;
    let lastPostIndex = -999999;

    for (let i = slices.length - 1; i >= 1; i--) {
      const far = slices[i];
      const near = slices[i - 1];
      if (near.screenY < far.screenY - 2 && far.screenY > highestVisibleY) continue;

      const fogT = Math.min(grade.fogStrength, Math.pow(far.dz / 1440, 0.78) * grade.fogStrength);
      const parity = near.bandParity;

      // 1. Wide Terrain Ground Apron — subtle natural shading strictly outside road so road deck is NEVER overdrawn!
      const grassAlt = mixHex(biome.grassTop, biome.grassShadow, 0.16);
      const terrainCol = mixHex(parity === 0 ? biome.grassTop : grassAlt, grade.fogHex, fogT);
      const bankHNear = Math.min(46, near.roadHalfW * 0.19);
      const bankHFar = Math.min(46, far.roadHalfW * 0.19);

      // Left & right countryside aprons (drawn strictly at near.screenY..far.screenY outside the embankments)
      ctx.fillStyle = terrainCol;
      ctx.beginPath();
      ctx.moveTo(0, near.screenY);
      ctx.lineTo(centerX - near.roadHalfW * 1.12, near.screenY);
      ctx.lineTo(centerX - far.roadHalfW * 1.12, far.screenY);
      ctx.lineTo(0, far.screenY);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(centerX + near.roadHalfW * 1.12, near.screenY);
      ctx.lineTo(width, near.screenY);
      ctx.lineTo(width, far.screenY);
      ctx.lineTo(centerX + far.roadHalfW * 1.12, far.screenY);
      ctx.closePath();
      ctx.fill();

      // 2. Sculpted Raised Side Banks (Snowdrifts / Rocky Ridges / Sand Dunes) cleanly flanking shoulders
      const crestCol = mixHex(bankCrestColor, grade.fogHex, fogT);
      const slopeCol = mixHex(bankSlopeColor, grade.fogHex, fogT);

      for (const side of [-1, 1] as const) {
        // Outer sunlit ridge crest
        ctx.fillStyle = crestCol;
        ctx.beginPath();
        ctx.moveTo(centerX + side * near.roadHalfW * 2.55, near.screenY);
        ctx.lineTo(centerX + side * near.roadHalfW * 1.48, near.screenY - bankHNear);
        ctx.lineTo(centerX + side * far.roadHalfW * 1.48, far.screenY - bankHFar);
        ctx.lineTo(centerX + side * far.roadHalfW * 2.55, far.screenY);
        ctx.closePath();
        ctx.fill();

        // Inner shadowed embankment face dropping cleanly to road shoulder
        ctx.fillStyle = slopeCol;
        ctx.beginPath();
        ctx.moveTo(centerX + side * near.roadHalfW * 1.48, near.screenY - bankHNear);
        ctx.lineTo(centerX + side * near.roadHalfW * 1.13, near.screenY);
        ctx.lineTo(centerX + side * far.roadHalfW * 1.13, far.screenY);
        ctx.lineTo(centerX + side * far.roadHalfW * 1.48, far.screenY - bankHFar);
        ctx.closePath();
        ctx.fill();
      }

      // 3. Textured Curb / Shoulder Strips
      const shCol = mixHex(parity === 0 ? shoulderA : shoulderB, grade.fogHex, fogT);
      ctx.fillStyle = shCol;
      ctx.beginPath();
      ctx.moveTo(centerX - near.roadHalfW * 1.13, near.screenY);
      ctx.lineTo(centerX + near.roadHalfW * 1.13, near.screenY);
      ctx.lineTo(centerX + far.roadHalfW * 1.13, far.screenY);
      ctx.lineTo(centerX - far.roadHalfW * 1.13, far.screenY);
      ctx.closePath();
      ctx.fill();

      // 4. Main Road Deck (with Bridge Plank / Stone / Highway variations)
      const deckColor = near.isBridge
        ? mixHex(
            biome.bridgeStyle === 'highway'
              ? parity === 0
                ? '#334155'
                : '#475569'
              : biome.bridgeStyle === 'stone'
                ? parity === 0
                  ? '#78716C'
                  : '#8C8279'
                : parity === 0
                  ? '#824E25'
                  : '#6A3E1C',
            grade.fogHex,
            fogT
          )
        : mixHex(parity === 0 ? roadBaseLight : roadBaseDark, grade.fogHex, fogT);

      ctx.fillStyle = deckColor;
      ctx.beginPath();
      ctx.moveTo(centerX - near.roadHalfW, near.screenY);
      ctx.lineTo(centerX + near.roadHalfW, near.screenY);
      ctx.lineTo(centerX + far.roadHalfW, far.screenY);
      ctx.lineTo(centerX - far.roadHalfW, far.screenY);
      ctx.closePath();
      ctx.fill();

      // 5. Twin Dark Tire-Track Ruts along road surface (gives immediate PBR surface realism!)
      const rutAlpha = Math.max(0.03, (1 - fogT) * (biome.id === 'snow' ? 0.24 : 0.2));
      ctx.fillStyle = `rgba(10, 15, 22, ${rutAlpha.toFixed(2)})`;
      for (const side of [-1, 1] as const) {
        const innerNear = centerX + side * near.roadHalfW * 0.26;
        const outerNear = centerX + side * near.roadHalfW * 0.56;
        const innerFar = centerX + side * far.roadHalfW * 0.26;
        const outerFar = centerX + side * far.roadHalfW * 0.56;
        ctx.beginPath();
        ctx.moveTo(innerNear, near.screenY);
        ctx.lineTo(outerNear, near.screenY);
        ctx.lineTo(outerFar, far.screenY);
        ctx.lineTo(innerFar, far.screenY);
        ctx.closePath();
        ctx.fill();
      }

      // 6. Ambient Sky / Wet-Ice Specular Road Sheen (Snow, Rainy Forest, Dubai Twilight)
      if (grade.reflectiveRoad && fogT < 0.65) {
        const sheenAlpha = Math.max(0.02, (1 - fogT) * (biome.id === 'snow' ? 0.16 : 0.12));
        ctx.fillStyle =
          biome.id === 'dubai'
            ? `rgba(56, 189, 248, ${sheenAlpha.toFixed(2)})`
            : `rgba(224, 242, 254, ${sheenAlpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(centerX - near.roadHalfW * 0.22, near.screenY);
        ctx.lineTo(centerX + near.roadHalfW * 0.22, near.screenY);
        ctx.lineTo(centerX + far.roadHalfW * 0.22, far.screenY);
        ctx.lineTo(centerX - far.roadHalfW * 0.22, far.screenY);
        ctx.closePath();
        ctx.fill();
      }

      // 7. Crisp Painted Road Edge Lines & Center Lane Dashes
      const lineAlpha = Math.max(0.06, (1 - fogT) * 0.78);
      ctx.fillStyle = `rgba(248, 250, 252, ${lineAlpha.toFixed(2)})`;
      const edgeW = Math.max(1.2, near.roadHalfW * 0.032);
      const farEdgeW = Math.max(0.5, far.roadHalfW * 0.032);
      for (const side of [-1, 1] as const) {
        const nX = centerX + side * near.roadHalfW * 0.91;
        const fX = centerX + side * far.roadHalfW * 0.91;
        ctx.beginPath();
        ctx.moveTo(nX - side * edgeW, near.screenY);
        ctx.lineTo(nX, near.screenY);
        ctx.lineTo(fX, far.screenY);
        ctx.lineTo(fX - side * farEdgeW, far.screenY);
        ctx.closePath();
        ctx.fill();
      }

      if (parity === 0) {
        const dashW = Math.max(1.4, near.roadHalfW * 0.036);
        const farDashW = Math.max(0.6, far.roadHalfW * 0.036);
        ctx.fillStyle =
          biome.id === 'dubai'
            ? `rgba(250, 204, 21, ${(lineAlpha * 0.95).toFixed(2)})`
            : `rgba(254, 243, 199, ${(lineAlpha * 0.58).toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(centerX - dashW, near.screenY);
        ctx.lineTo(centerX + dashW, near.screenY);
        ctx.lineTo(centerX + farDashW, far.screenY);
        ctx.lineTo(centerX - farDashW, far.screenY);
        ctx.closePath();
        ctx.fill();
      }

      // 8. Perspective Guard Posts / Reflective Snow Markers along shoulders
      if (!near.isBridge && near.postIndex !== lastPostIndex && fogT < 0.72) {
        lastPostIndex = near.postIndex;
        const postH = Math.max(5, near.roadHalfW * 0.16);
        const postW = Math.max(1.8, near.roadHalfW * 0.028);
        const postAlpha = Math.max(0.22, 1 - fogT);
        ctx.save();
        ctx.globalAlpha = postAlpha;
        for (const side of [-1, 1] as const) {
          const px = centerX + side * near.roadHalfW * 1.18;
          const py = near.screenY;
          ctx.fillStyle =
            biome.id === 'snow'
              ? '#F97316'
              : biome.id === 'dubai'
                ? '#334155'
                : biome.id === 'baghdad'
                  ? '#B45309'
                  : '#E2E8F0';
          ctx.fillRect(px - postW * 0.5, py - postH, postW, postH);
          // Reflective safety stripe / glowing marker top
          const reflCol =
            biome.id === 'dubai'
              ? '#38BDF8'
              : biome.id === 'snow'
                ? '#FEF08A'
                : side < 0
                  ? '#F59E0B'
                  : '#EF4444';
          ctx.fillStyle = reflCol;
          ctx.fillRect(px - postW * 0.65, py - postH * 0.88, postW * 1.3, Math.max(2, postH * 0.22));
        }
        ctx.restore();
      }

      // 9. Bridge Guardrails
      if (near.isBridge) {
        const railH = Math.max(4, near.roadHalfW * 0.17);
        const farRailH = Math.max(2, far.roadHalfW * 0.17);
        ctx.strokeStyle = biome.bridgeStyle === 'highway' ? '#94A3B8' : '#4A2C16';
        ctx.lineWidth = Math.max(1.5, near.scale * 4.8);
        ctx.beginPath();
        ctx.moveTo(centerX - near.roadHalfW * 1.06, near.screenY - railH);
        ctx.lineTo(centerX - far.roadHalfW * 1.06, far.screenY - farRailH);
        ctx.moveTo(centerX + near.roadHalfW * 1.06, near.screenY - railH);
        ctx.lineTo(centerX + far.roadHalfW * 1.06, far.screenY - farRailH);
        ctx.stroke();
      }

      if (far.screenY < highestVisibleY) {
        highestVisibleY = far.screenY;
      }
    }

    // 10. Single-pass Procedural Road Grain Texture Overlay (fast mobile-safe PBR surface texture)
    if (highQuality && this.roadGrainPattern && slices.length >= 2) {
      const near = slices[0];
      const mid = slices[Math.min(24, slices.length - 1)];
      if (near.screenY > mid.screenY + 8) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(centerX - near.roadHalfW * 1.12, near.screenY);
        ctx.lineTo(centerX + near.roadHalfW * 1.12, near.screenY);
        ctx.lineTo(centerX + mid.roadHalfW * 1.12, mid.screenY);
        ctx.lineTo(centerX - mid.roadHalfW * 1.12, mid.screenY);
        ctx.closePath();
        ctx.clip();
        ctx.globalAlpha = 0.34;
        ctx.translate(0, (carWorldX * 0.48) % 64);
        ctx.fillStyle = this.roadGrainPattern;
        ctx.fillRect(
          centerX - near.roadHalfW * 1.15,
          mid.screenY - 64,
          near.roadHalfW * 2.3,
          near.screenY - mid.screenY + 128
        );
        ctx.restore();
      }
    }
  }

  private drawHeadlightBeams(
    ctx: CanvasRenderingContext2D,
    biome: BiomeConfig,
    grade: StageGrade,
    width: number,
    height: number,
    centerX: number,
    horizonY: number,
    bounceY: number,
    nitroActive: boolean
  ): void {
    const strength = grade.headlightStrength + (nitroActive ? 0.16 : 0);
    if (strength <= 0.05) return;

    const hoodBaseY = height * 0.68 + bounceY * 0.4;
    const targetY = Math.max(horizonY + 18, height * 0.46);
    const beamColor = nitroActive
      ? '186, 230, 253'
      : biome.id === 'snow' || biome.id === 'dubai'
        ? '224, 242, 254'
        : '254, 243, 199';

    ctx.save();
    // Soft elliptical road illumination pools (source-over for zero Android WebView blend stalls)
    for (const side of [-1, 1] as const) {
      const poolX = centerX + side * width * 0.09;
      const poolY = (hoodBaseY + targetY) * 0.54;
      const rx = Math.max(24, width * 0.2);
      const ry = Math.max(48, (hoodBaseY - targetY) * 0.78);
      ctx.fillStyle = `rgba(${beamColor}, ${(strength * 0.14).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(poolX, poolY, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(${beamColor}, ${(strength * 0.12).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(poolX, poolY, rx * 0.52, ry * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawProjectedWorldObjects(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    biome: BiomeConfig,
    grade: StageGrade,
    eyeWorldY: number,
    focalLength: number,
    width: number,
    height: number,
    centerX: number,
    horizonY: number,
    time: number,
    highQuality: boolean
  ): void {
    interface SpriteItem {
      dz: number;
      draw: () => void;
    }
    const items: SpriteItem[] = [];
    const maxDist = 1180;
    const minDist = 26;
    const carX = sim.body.x;

    // 1. Multi-Layered Roadside Perspective Scenery
    for (let i = 0; i < sim.terrain.props.length; i++) {
      const p = sim.terrain.props[i];
      const dz = p.x - carX;
      if (dz < minDist || dz > maxDist) continue;
      const groundY = sim.terrain.getSurfaceHeight(p.x);
      const proj = projectForwardSample(dz, groundY - eyeWorldY, 0, focalLength, width, horizonY);
      if (!proj.visible || proj.screenY > height * 0.94) continue;

      const side = p.seed > 0.5 ? 1 : -1;
      const roadHW = proj.roadHalfWidth * 0.36;
      const sx = centerX + side * roadHW * (1.46 + (p.seed % 0.6));
      const sy = proj.screenY - Math.min(24, roadHW * 0.1);
      const sc = proj.scale * p.scale;
      if (sc < 0.055) continue;

      const fogT = Math.min(0.75, Math.pow(dz / maxDist, 0.85) * 0.78);

      items.push({
        dz,
        draw: () => {
          ctx.save();
          ctx.translate(sx, sy);
          ctx.globalAlpha = Math.max(0.24, 1 - fogT * 0.72);

          // Soft grounded contact shadow (only for taller vertical landmarks so no floating ellipses appear)
          if (p.type !== 'rock' && sc > 0.14) {
            ctx.fillStyle = 'rgba(8, 12, 20, 0.22)';
            ctx.beginPath();
            ctx.ellipse(0, 1.5 * sc, 20 * sc, 4.5 * sc, 0, 0, Math.PI * 2);
            ctx.fill();
          }

          if (p.type === 'palm') {
            const h = 118 * sc;
            ctx.strokeStyle = mixHex('#5C3A21', grade.fogHex, fogT);
            ctx.lineWidth = Math.max(2, 9.5 * sc);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(side * 12 * sc, -h * 0.55, side * 18 * sc, -h);
            ctx.stroke();
            const tx = side * 18 * sc;
            const ty = -h;
            ctx.strokeStyle = mixHex('#2E7D32', grade.fogHex, fogT * 0.8);
            ctx.lineWidth = Math.max(1.6, 5.8 * sc);
            for (let f = 0; f < 6; f++) {
              const ang = -2.75 + f * 0.55;
              ctx.beginPath();
              ctx.moveTo(tx, ty);
              ctx.quadraticCurveTo(
                tx + Math.cos(ang) * 28 * sc,
                ty + Math.sin(ang) * 14 * sc - 10 * sc,
                tx + Math.cos(ang) * 46 * sc,
                ty + Math.sin(ang) * 28 * sc + 12 * sc
              );
              ctx.stroke();
            }
          } else if (p.type === 'lamp') {
            const h = 132 * sc;
            ctx.strokeStyle = '#64748B';
            ctx.lineWidth = Math.max(1.8, 5.8 * sc);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(0, -h * 0.88);
            ctx.quadraticCurveTo(0, -h, -side * 28 * sc, -h);
            ctx.stroke();
            const lx = -side * 28 * sc;
            const ly = -h;
            // Fast emissive streetlamp bloom halo (no per-object gradient allocation)
            const outerR = Math.max(4, 34 * sc);
            ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
            ctx.beginPath();
            ctx.arc(lx, ly + 4 * sc, outerR, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(254, 249, 195, 0.56)';
            ctx.beginPath();
            ctx.arc(lx, ly + 4 * sc, outerR * 0.45, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FEF9C3';
            ctx.fillRect(lx - 8 * sc, ly - 3 * sc, 16 * sc, 6 * sc);
          } else if (p.type === 'arch') {
            const w = 72 * sc;
            const h = 92 * sc;
            ctx.fillStyle = mixHex('#A66E44', grade.fogHex, fogT);
            ctx.fillRect(-w * 0.5, -h, w * 0.26, h);
            ctx.fillRect(w * 0.24, -h, w * 0.26, h);
            ctx.fillRect(-w * 0.55, -h, w * 1.1, h * 0.28);
            ctx.fillStyle = mixHex('#E0A952', grade.fogHex, fogT * 0.8);
            ctx.fillRect(-w * 0.58, -h - 6 * sc, w * 1.16, 7 * sc);
          } else if (p.type === 'cactus') {
            ctx.strokeStyle = mixHex('#2F6F42', grade.fogHex, fogT);
            ctx.lineWidth = Math.max(2, 11 * sc);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(0, -64 * sc);
            ctx.moveTo(0, -34 * sc);
            ctx.lineTo(-18 * sc, -34 * sc);
            ctx.lineTo(-18 * sc, -52 * sc);
            ctx.moveTo(0, -42 * sc);
            ctx.lineTo(17 * sc, -42 * sc);
            ctx.lineTo(17 * sc, -56 * sc);
            ctx.stroke();
          } else if (p.type === 'pine') {
            // 3-tier painterly pine tree with sunlit edge + snow dust on Snow biome
            ctx.fillStyle = mixHex('#4B2E1E', grade.fogHex, fogT);
            ctx.fillRect(-5 * sc, -24 * sc, 10 * sc, 26 * sc);

            const tiers = [
              { yBase: -20, yTop: -62, halfW: 36 },
              { yBase: -46, yTop: -90, halfW: 29 },
              { yBase: -72, yTop: -116, halfW: 21 },
            ];
            const darkCol = mixHex(biome.treeNear, grade.fogHex, fogT);
            const litCol = mixHex(biome.grassHighlight, grade.fogHex, fogT * 0.85);
            for (const tier of tiers) {
              // Full shadowed tier
              ctx.fillStyle = darkCol;
              ctx.beginPath();
              ctx.moveTo(0, tier.yTop * sc);
              ctx.lineTo(-tier.halfW * sc, tier.yBase * sc);
              ctx.lineTo(tier.halfW * sc, tier.yBase * sc);
              ctx.closePath();
              ctx.fill();
              // Sunlit right face
              ctx.fillStyle = biome.id === 'snow' ? mixHex('#E0F2FE', grade.fogHex, fogT * 0.5) : litCol;
              ctx.globalAlpha = Math.max(0.18, (1 - fogT * 0.7) * 0.42);
              ctx.beginPath();
              ctx.moveTo(0, tier.yTop * sc);
              ctx.lineTo(tier.halfW * 0.85 * sc, tier.yBase * sc);
              ctx.lineTo(0, tier.yBase * sc);
              ctx.closePath();
              ctx.fill();
              ctx.globalAlpha = Math.max(0.24, 1 - fogT * 0.72);
            }
          } else if (p.type === 'rock') {
            // Multi-faceted boulder with sunlit top facet
            ctx.fillStyle = mixHex(biome.rockColor, grade.fogHex, fogT);
            ctx.beginPath();
            ctx.moveTo(-26 * sc, 0);
            ctx.lineTo(-18 * sc, -20 * sc);
            ctx.lineTo(4 * sc, -24 * sc);
            ctx.lineTo(24 * sc, -12 * sc);
            ctx.lineTo(27 * sc, 0);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.18)';
            ctx.beginPath();
            ctx.moveTo(-18 * sc, -20 * sc);
            ctx.lineTo(4 * sc, -24 * sc);
            ctx.lineTo(8 * sc, -11 * sc);
            ctx.lineTo(-10 * sc, -10 * sc);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        },
      });
    }

    // 2. Coins — Smooth Distance Perspective + Gentle Lateral S-Curve Weave (NO stacked wall!) + 3D Spin & Sparkle Bloom
    for (let i = 0; i < sim.terrain.coins.length; i++) {
      const c = sim.terrain.coins[i];
      if (c.collected) continue;
      const dz = c.x - carX;
      if (dz < minDist || dz > maxDist * 0.78) continue;
      const proj = projectForwardSample(dz, c.y - eyeWorldY, 0, focalLength, width, horizonY);
      if (!proj.visible || proj.screenY > height * 0.84) continue;

      const roadHW = proj.roadHalfWidth * 0.36;
      const laneOffsetX = computeCoinCockpitLaneOffset(c.id, c.phase, roadHW);
      const sx = centerX + laneOffsetX;
      const r = Math.max(2.6, Math.min(18.5, 12.8 * proj.scale));
      const nearFade = dz < 68 ? Math.max(0, (dz - minDist) / (68 - minDist)) : 1;
      const distAlpha =
        nearFade * Math.max(0.18, Math.min(1, 1 - Math.pow(dz / (maxDist * 0.78), 1.35)));
      const groundY = sim.terrain.getSurfaceHeight(c.x);
      const gProj = projectForwardSample(dz, groundY - eyeWorldY, 0, focalLength, width, horizonY);

      items.push({
        dz,
        draw: () => {
          const angle = time * 4.2 + c.phase;
          const cosA = Math.cos(angle);
          const spinWidth = Math.max(0.18, Math.abs(cosA));
          const bob = Math.sin(time * 3.8 + c.phase) * Math.min(5, r * 0.22);
          const cy = proj.screenY + bob;

          ctx.save();
          ctx.globalAlpha = distAlpha;

          // Subtle ground shadow beneath floating coin
          if (gProj.visible && gProj.screenY > cy) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
            ctx.beginPath();
            ctx.ellipse(sx, gProj.screenY, r * 0.82, Math.max(1.5, r * 0.22), 0, 0, Math.PI * 2);
            ctx.fill();
          }

          // Fast emissive golden halo (zero per-coin CanvasGradient allocation)
          if (r >= 5) {
            ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
            ctx.beginPath();
            ctx.arc(sx, cy, r * 1.55, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.translate(sx, cy);

          // 3D Coin metallic thickness edge (visible as coin turns)
          const edgeThickness = Math.max(1.4, r * 0.28) * (1 - spinWidth * 0.65);
          ctx.fillStyle = '#92400E';
          ctx.beginPath();
          ctx.ellipse(
            cosA >= 0 ? edgeThickness : -edgeThickness,
            0,
            r * spinWidth,
            r,
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();

          // Coin front metallic face
          ctx.fillStyle = '#FACC15';
          ctx.strokeStyle = '#78350F';
          ctx.lineWidth = Math.max(1, r * 0.1);
          ctx.beginPath();
          ctx.ellipse(0, 0, r * spinWidth, r, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Inner recessed ring & hot specular glint
          if (r >= 5.5) {
            ctx.strokeStyle = 'rgba(255, 251, 235, 0.72)';
            ctx.lineWidth = Math.max(0.8, r * 0.08);
            ctx.beginPath();
            ctx.ellipse(0, 0, r * spinWidth * 0.7, r * 0.7, 0, 0, Math.PI * 2);
            ctx.stroke();

            // Crisp 4-point sparkle star on coin rim
            const tw = 0.5 + 0.5 * Math.sin(time * 7.5 + c.phase * 2);
            if (tw > 0.65) {
              const sp = r * 0.48 * tw;
              ctx.fillStyle = '#FFFFFF';
              ctx.beginPath();
              ctx.moveTo(r * spinWidth * 0.35, -r * 0.45 - sp);
              ctx.lineTo(r * spinWidth * 0.35 + sp * 0.25, -r * 0.45 - sp * 0.25);
              ctx.lineTo(r * spinWidth * 0.35 + sp, -r * 0.45);
              ctx.lineTo(r * spinWidth * 0.35 + sp * 0.25, -r * 0.45 + sp * 0.25);
              ctx.lineTo(r * spinWidth * 0.35, -r * 0.45 + sp);
              ctx.lineTo(r * spinWidth * 0.35 - sp * 0.25, -r * 0.45 + sp * 0.25);
              ctx.lineTo(r * spinWidth * 0.35 - sp, -r * 0.45);
              ctx.lineTo(r * spinWidth * 0.35 - sp * 0.25, -r * 0.45 - sp * 0.25);
              ctx.closePath();
              ctx.fill();
            }
          }

          ctx.restore();
        },
      });
    }

    // 3. Rare Gems with Cyan Emissive Halo
    for (let i = 0; i < sim.terrain.gems.length; i++) {
      const g = sim.terrain.gems[i];
      if (g.collected) continue;
      const dz = g.x - carX;
      if (dz < minDist || dz > maxDist) continue;
      const proj = projectForwardSample(dz, g.baseY - eyeWorldY, 0, focalLength, width, horizonY);
      if (!proj.visible) continue;
      const r = Math.max(6, Math.min(34, 24 * proj.scale));
      const sx = centerX + Math.sin(g.phase) * proj.roadHalfWidth * 0.1;

      items.push({
        dz,
        draw: () => {
          const bob = Math.sin(time * 4.2 + g.phase) * 5;
          const cy = proj.screenY + bob;
          ctx.save();
          ctx.translate(sx, cy);

          // Fast emissive cyan double halo
          ctx.fillStyle = 'rgba(6, 182, 212, 0.22)';
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(103, 232, 249, 0.32)';
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#06B6D4';
          ctx.strokeStyle = '#ECFEFF';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, -r);
          ctx.lineTo(r * 0.82, 0);
          ctx.lineTo(0, r);
          ctx.lineTo(-r * 0.82, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#A5F3FC';
          ctx.beginPath();
          ctx.moveTo(0, -r * 0.82);
          ctx.lineTo(r * 0.42, -r * 0.08);
          ctx.lineTo(0, r * 0.22);
          ctx.lineTo(-r * 0.42, -r * 0.08);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        },
      });
    }

    // 4. Pulsing Emissive Red Fuel Cans
    for (let i = 0; i < sim.terrain.fuelCans.length; i++) {
      const f = sim.terrain.fuelCans[i];
      if (f.collected) continue;
      const dz = f.x - carX;
      if (dz < minDist || dz > maxDist) continue;
      const proj = projectForwardSample(dz, f.y - eyeWorldY, 0, focalLength, width, horizonY);
      if (!proj.visible) continue;
      const sz = Math.max(8, Math.min(40, 28 * proj.scale));

      items.push({
        dz,
        draw: () => {
          const pulse = 0.7 + 0.3 * Math.sin(time * 6 + f.bobPhase);
          ctx.save();
          ctx.translate(centerX, proj.screenY + Math.sin(time * 3.5 + f.bobPhase) * 3);

          // Fast pulsing red beacon halo
          ctx.fillStyle = `rgba(239, 68, 68, ${(0.24 * pulse).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(0, 0, sz * 1.7 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(248, 113, 113, ${(0.32 * pulse).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(0, 0, sz * 1.15 * pulse, 0, Math.PI * 2);
          ctx.fill();

          // Canister spout & handle
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = Math.max(2, sz * 0.12);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sz * 0.26, -sz * 0.62);
          ctx.lineTo(sz * 0.56, -sz * 0.92);
          ctx.stroke();

          ctx.fillStyle = '#EF4444';
          ctx.strokeStyle = '#450A0A';
          ctx.lineWidth = Math.max(1.5, sz * 0.08);
          ctx.beginPath();
          ctx.roundRect(-sz * 0.56, -sz * 0.65, sz * 1.12, sz * 1.26, sz * 0.16);
          ctx.fill();
          ctx.stroke();

          // Specular rim & yellow hazard stripe
          ctx.fillStyle = 'rgba(255,255,255,0.34)';
          ctx.fillRect(-sz * 0.42, -sz * 0.5, sz * 0.16, sz * 0.94);
          ctx.fillStyle = '#FACC15';
          ctx.fillRect(-sz * 0.46, -sz * 0.08, sz * 0.92, sz * 0.3);
          ctx.restore();
        },
      });
    }

    // 4b. Glowing Neon Boost Ramps across the 3D cockpit highway
    for (let i = 0; i < sim.terrain.boostRamps.length; i++) {
      const ramp = sim.terrain.boostRamps[i];
      const dz = ramp.x - carX;
      if (dz < minDist || dz > maxDist) continue;
      const proj = projectForwardSample(dz, ramp.y - eyeWorldY, 0, focalLength, width, horizonY);
      if (!proj.visible) continue;

      items.push({
        dz,
        draw: () => {
          const halfW = proj.roadHalfWidth * 0.34;
          const padH = Math.max(4, 16 * proj.scale);
          const pulse = 0.65 + 0.35 * Math.sin(time * 9 + ramp.id);
          ctx.save();
          // Metallic launch pad trapezoid hugging road plane
          ctx.fillStyle = '#0F172A';
          ctx.strokeStyle = '#22D3EE';
          ctx.lineWidth = Math.max(1.5, 2.8 * proj.scale);
          ctx.beginPath();
          ctx.moveTo(centerX - halfW, proj.screenY);
          ctx.lineTo(centerX + halfW, proj.screenY);
          ctx.lineTo(centerX + halfW * 0.84, proj.screenY - padH);
          ctx.lineTo(centerX - halfW * 0.84, proj.screenY - padH);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Glowing center cyan chevron arrows
          ctx.strokeStyle = `rgba(103, 232, 249, ${pulse.toFixed(2)})`;
          ctx.lineWidth = Math.max(1.5, 3 * proj.scale);
          ctx.beginPath();
          ctx.moveTo(centerX - halfW * 0.34, proj.screenY - padH * 0.25);
          ctx.lineTo(centerX, proj.screenY - padH * 0.8);
          ctx.lineTo(centerX + halfW * 0.34, proj.screenY - padH * 0.25);
          ctx.stroke();
          ctx.restore();
        },
      });
    }

    // 4c. Breakable Crates & Nitro Barrels on the 3D cockpit road
    for (let i = 0; i < sim.terrain.crates.length; i++) {
      const crate = sim.terrain.crates[i];
      if (crate.broken) continue;
      const dz = crate.x - carX;
      if (dz < minDist || dz > maxDist) continue;
      const laneOff = ((crate.id % 3) - 1) * 0.22;
      const proj = projectForwardSample(dz, crate.y - eyeWorldY, laneOff, focalLength, width, horizonY);
      if (!proj.visible) continue;

      items.push({
        dz,
        draw: () => {
          const sz = Math.max(6, 26 * proj.scale);
          const x = centerX + proj.roadHalfWidth * laneOff;
          const y = proj.screenY - sz * 0.5;
          ctx.save();
          ctx.translate(x, y);
          // Ground shadow
          ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
          ctx.beginPath();
          ctx.ellipse(0, sz * 0.52, sz * 0.65, sz * 0.16, 0, 0, Math.PI * 2);
          ctx.fill();

          if (crate.kind === 'barrel') {
            ctx.fillStyle = '#DC2626';
            ctx.strokeStyle = '#090D14';
            ctx.lineWidth = Math.max(1.2, sz * 0.08);
            ctx.beginPath();
            ctx.roundRect(-sz * 0.42, -sz * 0.52, sz * 0.84, sz * 1.04, sz * 0.16);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#FACC15';
            ctx.fillRect(-sz * 0.38, -sz * 0.14, sz * 0.76, sz * 0.28);
          } else {
            const isSupply = crate.kind === 'supply';
            ctx.fillStyle = isSupply ? '#D97706' : '#92400E';
            ctx.strokeStyle = '#090D14';
            ctx.lineWidth = Math.max(1.2, sz * 0.08);
            ctx.beginPath();
            ctx.roundRect(-sz * 0.48, -sz * 0.48, sz * 0.96, sz * 0.96, sz * 0.1);
            ctx.fill();
            ctx.stroke();
            ctx.strokeStyle = isSupply ? '#FEF08A' : '#78350F';
            ctx.lineWidth = Math.max(1.2, sz * 0.09);
            ctx.beginPath();
            ctx.moveTo(-sz * 0.34, -sz * 0.34);
            ctx.lineTo(sz * 0.34, sz * 0.34);
            ctx.moveTo(sz * 0.34, -sz * 0.34);
            ctx.lineTo(-sz * 0.34, sz * 0.34);
            ctx.stroke();
          }
          ctx.restore();
        },
      });
    }

    // 4d. 3D Holographic Ghost Racer racing ahead on the 3D Cockpit highway!
    const ghostPose = sim.getGhostPose();
    if (ghostPose) {
      const dz = ghostPose.x - carX;
      if (dz >= minDist && dz <= maxDist * 1.05) {
        const proj = projectForwardSample(dz, ghostPose.y - eyeWorldY, 0, focalLength, width, horizonY);
        if (proj.visible) {
          items.push({
            dz,
            draw: () => {
              const wCar = Math.max(20, 92 * proj.scale);
              const hCar = Math.max(12, 46 * proj.scale);
              const gx = centerX;
              const gy = proj.screenY;
              const pulse = 0.45 + 0.14 * Math.sin(time * 7);

              ctx.save();
              ctx.translate(gx, gy);

              // Holographic ground ring shadow
              ctx.fillStyle = `rgba(34, 211, 238, ${(0.28 * pulse).toFixed(2)})`;
              ctx.beginPath();
              ctx.ellipse(0, 2, wCar * 0.62, hCar * 0.18, 0, 0, Math.PI * 2);
              ctx.fill();

              // Rear-view 3D translucent car body + twin wheels + cabin canopy
              ctx.fillStyle = `rgba(56, 189, 248, ${(0.34 * pulse).toFixed(2)})`;
              ctx.strokeStyle = `rgba(125, 211, 252, ${(0.88 * pulse).toFixed(2)})`;
              ctx.lineWidth = Math.max(1.2, 2.2 * proj.scale);

              // Left & right rear tires
              const tw = wCar * 0.22;
              const th = hCar * 0.42;
              ctx.fillRect(-wCar * 0.5, -th, tw, th);
              ctx.strokeRect(-wCar * 0.5, -th, tw, th);
              ctx.fillRect(wCar * 0.5 - tw, -th, tw, th);
              ctx.strokeRect(wCar * 0.5 - tw, -th, tw, th);

              // Lower rear chassis
              ctx.beginPath();
              ctx.roundRect(-wCar * 0.46, -hCar * 0.68, wCar * 0.92, hCar * 0.44, 4 * proj.scale);
              ctx.fill();
              ctx.stroke();

              // Upper tapered cabin
              ctx.beginPath();
              ctx.moveTo(-wCar * 0.34, -hCar * 0.68);
              ctx.lineTo(-wCar * 0.24, -hCar * 1.06);
              ctx.lineTo(wCar * 0.24, -hCar * 1.06);
              ctx.lineTo(wCar * 0.34, -hCar * 0.68);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();

              // Glowing cyan hologram tail lamps
              ctx.fillStyle = '#E0F2FE';
              ctx.fillRect(-wCar * 0.38, -hCar * 0.54, wCar * 0.16, hCar * 0.12);
              ctx.fillRect(wCar * 0.22, -hCar * 0.54, wCar * 0.16, hCar * 0.12);

              // Crisp Arabic tag above 3D ghost when reasonably close
              if (proj.scale > 0.28) {
                ctx.fillStyle = 'rgba(8, 24, 38, 0.72)';
                ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
                ctx.lineWidth = 1;
                const tagW = Math.max(46, 72 * proj.scale);
                const tagH = Math.max(13, 18 * proj.scale);
                ctx.beginPath();
                ctx.roundRect(-tagW * 0.5, -hCar * 1.25 - tagH, tagW, tagH, 4);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = '#BAE6FD';
                ctx.font = `900 ${Math.max(8, Math.round(11 * proj.scale))}px Cairo, sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('شبحك', 0, -hCar * 1.25 - tagH * 0.5);
              }
              ctx.restore();
            },
          });
        }
      }
    }

    // 5. Glowing Emissive Time-Attack Checkpoint Gates
    for (let i = 0; i < sim.terrain.checkpoints.length; i++) {
      const cp = sim.terrain.checkpoints[i];
      const dz = cp.x - carX;
      if (dz < minDist || dz > maxDist * 1.1) continue;
      const groundY = sim.terrain.getSurfaceHeight(cp.x);
      const proj = projectForwardSample(dz, groundY - eyeWorldY, 0, focalLength, width, horizonY);
      if (!proj.visible) continue;

      items.push({
        dz,
        draw: () => {
          const rw = proj.roadHalfWidth * 0.36 * 1.16;
          const archH = Math.max(26, rw * 0.95);
          const col = cp.passed ? '#22C55E' : '#38BDF8';
          const glowRgb = cp.passed ? '34, 197, 94' : '56, 189, 248';
          ctx.save();
          // Outer emissive bloom stroke
          ctx.strokeStyle = `rgba(${glowRgb}, 0.32)`;
          ctx.lineWidth = Math.max(8, 22 * proj.scale);
          ctx.beginPath();
          ctx.moveTo(centerX - rw, proj.screenY);
          ctx.lineTo(centerX - rw, proj.screenY - archH);
          ctx.lineTo(centerX + rw, proj.screenY - archH);
          ctx.lineTo(centerX + rw, proj.screenY);
          ctx.stroke();

          // Crisp core neon gantry
          ctx.strokeStyle = col;
          ctx.lineWidth = Math.max(3, 9 * proj.scale);
          ctx.stroke();

          // Overhead digital banner
          ctx.fillStyle = '#090F18';
          ctx.strokeStyle = col;
          ctx.lineWidth = Math.max(1.5, 2.5 * proj.scale);
          ctx.beginPath();
          ctx.roundRect(
            centerX - rw * 0.56,
            proj.screenY - archH - 15 * proj.scale,
            rw * 1.12,
            30 * proj.scale,
            6 * proj.scale
          );
          ctx.fill();
          ctx.stroke();
          if (proj.scale > 0.32) {
            ctx.fillStyle = '#F8FAFC';
            ctx.font = `900 ${Math.round(18 * proj.scale)}px "JetBrains Mono", monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`+${cp.bonusSeconds}s`, centerX, proj.screenY - archH);
          }
          ctx.restore();
        },
      });
    }

    // 6. Stage Finish Archway with Warm Gold Bloom
    if (sim.terrain.hasFinishLine) {
      const dz = sim.terrain.finishX - carX;
      if (dz >= minDist && dz <= maxDist * 1.15) {
        const groundY = sim.terrain.getSurfaceHeight(sim.terrain.finishX);
        const proj = projectForwardSample(dz, groundY - eyeWorldY, 0, focalLength, width, horizonY);
        if (proj.visible) {
          items.push({
            dz,
            draw: () => {
              const rw = proj.roadHalfWidth * 0.36 * 1.18;
              const archH = Math.max(30, rw * 0.96);
              ctx.save();
              const finishGlow = ctx.createRadialGradient(
                centerX,
                proj.screenY - archH * 0.7,
                rw * 0.2,
                centerX,
                proj.screenY - archH * 0.7,
                rw * 1.5
              );
              finishGlow.addColorStop(0, 'rgba(251, 191, 36, 0.32)');
              finishGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
              ctx.fillStyle = finishGlow;
              ctx.fillRect(centerX - rw * 1.6, proj.screenY - archH * 1.6, rw * 3.2, archH * 2);

              ctx.fillStyle = '#E2E8F0';
              ctx.fillRect(centerX - rw - 6 * proj.scale, proj.screenY - archH, 12 * proj.scale, archH);
              ctx.fillRect(centerX + rw - 6 * proj.scale, proj.screenY - archH, 12 * proj.scale, archH);
              const cols = 10;
              const cellW = (rw * 2) / cols;
              const bandH = Math.max(8, 22 * proj.scale);
              for (let c = 0; c < cols; c++) {
                ctx.fillStyle = c % 2 === 0 ? '#FFFFFF' : '#0F172A';
                ctx.fillRect(centerX - rw + c * cellW, proj.screenY - archH, cellW, bandH);
                ctx.fillStyle = c % 2 === 1 ? '#FFFFFF' : '#0F172A';
                ctx.fillRect(centerX - rw + c * cellW, proj.screenY - archH + bandH, cellW, bandH);
              }
              ctx.restore();
            },
          });
        }
      }
    }

    items.sort((a, b) => b.dz - a.dz);
    for (let i = 0; i < items.length; i++) {
      items[i].draw();
    }
  }

  private drawWindshieldGlassAndWeather(
    ctx: CanvasRenderingContext2D,
    biome: BiomeConfig,
    grade: StageGrade,
    weather: WeatherKind,
    width: number,
    height: number,
    centerX: number,
    horizonY: number,
    speedKmh: number,
    pitch: number,
    clampedDt: number,
    time: number,
    highQuality: boolean
  ): void {
    const speedFactor = Math.min(1.6, speedKmh / 65);

    // 1. Dynamic Depth-Scaled Weather Effects reacting to vehicle speed
    if (weather === 'snow') {
      ctx.save();
      const vanishX = centerX;
      const vanishY = Math.min(height * 0.56, Math.max(height * 0.24, horizonY));
      const count = highQuality ? this.weatherParticles.length : 32;
      for (let i = 0; i < count; i++) {
        const p = this.weatherParticles[i];
        p.z += (0.28 + speedFactor * 0.52 + p.speed * 0.25) * clampedDt;
        if (p.z > 1.05) {
          p.z = 0.08 + ((p.phase * 0.13) % 0.16);
        }
        const radiusDist = Math.pow(p.z, 1.55) * Math.max(width, height) * 0.62;
        const driftAngle = p.angle + Math.sin(time * 1.4 + p.phase) * 0.14;
        const px = vanishX + Math.cos(driftAngle) * radiusDist;
        const py = vanishY + Math.sin(driftAngle) * radiusDist * 0.72 + p.z * 32;
        const sz = (0.7 + p.z * 3.1) * (p.size * 0.45);
        const alpha = Math.min(0.88, p.z * 0.92);

        if (speedFactor > 0.45 && p.z > 0.45) {
          // Fast-approaching radial snow streak
          ctx.strokeStyle = `rgba(240, 249, 255, ${(alpha * 0.78).toFixed(2)})`;
          ctx.lineWidth = Math.max(1.2, sz * 0.75);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(
            px - Math.cos(driftAngle) * (8 + speedFactor * 14 * p.z),
            py - Math.sin(driftAngle) * (6 + speedFactor * 10 * p.z)
          );
          ctx.stroke();
        } else {
          ctx.fillStyle = `rgba(248, 252, 255, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(px, py, sz, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    } else if (weather === 'rain') {
      ctx.save();
      ctx.strokeStyle = 'rgba(205, 236, 252, 0.56)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const count = highQuality ? this.weatherParticles.length : 36;
      for (let i = 0; i < count; i++) {
        const p = this.weatherParticles[i];
        p.y = (p.y + (p.speed * 0.95 + speedFactor * 0.48) * clampedDt) % 0.76;
        const px = p.x * width;
        const py = p.y * height;
        const dx = (px - centerX) * 0.035 * (0.4 + speedFactor);
        const dy = 14 + p.size * 4 + speedFactor * 10;
        ctx.moveTo(px, py);
        ctx.lineTo(px + dx - 3, py + dy);
      }
      ctx.stroke();

      // Subtle glossy rain droplets clinging to glass sides
      ctx.fillStyle = 'rgba(224, 242, 254, 0.36)';
      for (let i = 0; i < 14; i++) {
        const p = this.weatherParticles[i * 3];
        const rx = (i % 2 === 0 ? 0.08 + (p.x * 0.22) : 0.7 + (p.x * 0.22)) * width;
        const ry = (0.14 + ((p.y + time * 0.03) % 0.52)) * height;
        ctx.beginPath();
        ctx.ellipse(rx, ry, 2.2, 3.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Smooth dual-blade animated windshield wipers
      const sweep = Math.sin(this.wiperPhase) * 0.5 + 0.5;
      const wiperAng = -Math.PI * 0.88 + sweep * Math.PI * 0.62;
      const wLen = Math.min(width, height) * 0.4;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.lineWidth = 4.6;
      for (const anchorRatio of [0.34, 0.68]) {
        const wx = width * anchorRatio;
        const wy = height * 0.72;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + Math.cos(wiperAng) * wLen, wy + Math.sin(wiperAng) * wLen);
        ctx.stroke();
      }
      ctx.restore();
    } else if (weather === 'dust') {
      ctx.save();
      const tint =
        biome.id === 'desert' || biome.id === 'baghdad'
          ? 'rgba(253, 212, 128, 0.34)'
          : 'rgba(255, 248, 224, 0.22)';
      ctx.fillStyle = tint;
      const count = highQuality ? 44 : 24;
      for (let i = 0; i < count; i++) {
        const p = this.weatherParticles[i];
        p.x = (p.x - (0.055 + speedFactor * 0.12) * clampedDt + 1) % 1;
        const px = p.x * width;
        const py = (p.y * 0.68 + Math.sin(time * 1.6 + p.phase) * 0.02) * height;
        ctx.beginPath();
        ctx.arc(px, py, p.size * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Soft Translucent Diagonal Windshield Glass Glare & Reflections (spans full height cleanly—zero horizontal cutoff!)
    ctx.save();
    const glareShift = Math.sin(pitch) * 48;
    const glareGrad = ctx.createLinearGradient(
      width * 0.06 + glareShift,
      0,
      width * 0.66 + glareShift,
      height * 0.78
    );
    glareGrad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
    glareGrad.addColorStop(0.24, 'rgba(255, 255, 255, 0.015)');
    glareGrad.addColorStop(0.38, 'rgba(255, 255, 255, 0.065)');
    glareGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
    glareGrad.addColorStop(0.76, 'rgba(224, 242, 254, 0.035)');
    glareGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glareGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle crisp corner glass sheen ribbon extending cleanly behind dashboard cowl
    ctx.fillStyle = grade.reflectiveRoad ? 'rgba(224, 242, 254, 0.048)' : 'rgba(255, 252, 240, 0.04)';
    ctx.beginPath();
    ctx.moveTo(width * 0.14 + glareShift, 0);
    ctx.lineTo(width * 0.24 + glareShift, 0);
    ctx.lineTo(width * 0.07 + glareShift, height * 0.76);
    ctx.lineTo(width * 0.01 + glareShift, height * 0.76);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawSpeedStreaks(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    centerX: number,
    horizonY: number,
    speedKmh: number,
    nitroActive: boolean,
    time: number
  ): void {
    const intensity = nitroActive ? 0.64 : Math.min(0.42, (speedKmh - 50) / 135);
    ctx.save();
    ctx.strokeStyle = nitroActive
      ? `rgba(125, 211, 252, ${intensity.toFixed(2)})`
      : `rgba(255, 255, 255, ${(intensity * 0.72).toFixed(2)})`;
    ctx.lineWidth = nitroActive ? 2.4 : 1.5;
    ctx.lineCap = 'round';
    const cy = Math.min(height * 0.48, Math.max(height * 0.3, horizonY));
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + Math.sin(time * 7.5 + i) * 0.07;
      const r0 = Math.min(width, height) * 0.36;
      const r1 = Math.max(width, height) * 0.66;
      ctx.beginPath();
      ctx.moveTo(centerX + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      ctx.lineTo(centerX + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawStageColorGrading(
    ctx: CanvasRenderingContext2D,
    grade: StageGrade,
    width: number,
    height: number
  ): void {
    ctx.save();
    // Subtle atmospheric stage color wash unifying sky, road & glass
    ctx.fillStyle = grade.gradeTint;
    ctx.fillRect(0, 0, width, height * 0.72);

    // Cinematic radial edge vignette around windshield perimeter
    const vig = ctx.createRadialGradient(
      width * 0.5,
      height * 0.42,
      Math.min(width, height) * 0.28,
      width * 0.5,
      height * 0.45,
      Math.max(width, height) * 0.78
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(4, 8, 16, ${grade.vignetteAlpha.toFixed(2)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  private drawSculptedHood(
    ctx: CanvasRenderingContext2D,
    biome: BiomeConfig,
    vehicle: VehicleConfig,
    width: number,
    height: number,
    centerX: number,
    bounceY: number,
    pitch: number,
    isPortrait: boolean
  ): void {
    const hoodTopY = (isPortrait ? height * 0.65 : height * 0.625) + bounceY * 0.42 + pitch * 24;
    const hoodBotY = height * 0.79 + bounceY * 0.42;
    const halfWTop = isPortrait ? width * 0.29 : width * 0.24;
    const halfWBot = isPortrait ? width * 0.47 : width * 0.4;

    ctx.save();
    // Main metallic painted car hood/bonnet with rich curved contour
    const hoodGrad = ctx.createLinearGradient(0, hoodTopY - 12, 0, hoodBotY);
    hoodGrad.addColorStop(0, mixHex(vehicle.primaryColor, '#FFFFFF', 0.24));
    hoodGrad.addColorStop(0.35, vehicle.primaryColor);
    hoodGrad.addColorStop(1, '#0F172A');

    ctx.fillStyle = hoodGrad;
    ctx.strokeStyle = '#090E16';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(centerX - halfWTop, hoodTopY);
    ctx.quadraticCurveTo(centerX, hoodTopY - 18, centerX + halfWTop, hoodTopY);
    ctx.lineTo(centerX + halfWBot, hoodBotY);
    ctx.lineTo(centerX - halfWBot, hoodBotY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Twin sculpted hood power-bulge ridges (drawn cleanly within hood bounds without ctx.clip GPU flush)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 2.2;
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(centerX + side * halfWTop * 0.44, hoodTopY - 4);
      ctx.lineTo(centerX + side * halfWBot * 0.48, hoodBotY);
      ctx.stroke();
    }

    // Center racing accent stripe
    ctx.fillStyle = vehicle.accentColor;
    ctx.globalAlpha = 0.78;
    ctx.beginPath();
    ctx.moveTo(centerX - halfWTop * 0.14, hoodTopY - 8);
    ctx.lineTo(centerX + halfWTop * 0.14, hoodTopY - 8);
    ctx.lineTo(centerX + halfWBot * 0.16, hoodBotY);
    ctx.lineTo(centerX - halfWBot * 0.16, hoodBotY);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    // Subtle dark twin air intake hood vents
    ctx.fillStyle = 'rgba(9, 13, 20, 0.65)';
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.roundRect(
        centerX + side * halfWTop * 0.56 - 14,
        hoodTopY + 8,
        28,
        8,
        3
      );
      ctx.fill();
    }

    ctx.restore();
  }

  private drawWindshieldFrameAndMirror(
    ctx: CanvasRenderingContext2D,
    biome: BiomeConfig,
    width: number,
    height: number,
    centerX: number,
    bounceY: number,
    pitch: number,
    isPortrait: boolean
  ): void {
    const dashY = (isPortrait ? height * 0.7 : height * 0.68) + bounceY * 0.6;
    const pillarW = isPortrait ? 24 : 46;

    // 1. Top Roof Header Bar & Tinted Anti-Glare Sunstrip
    ctx.fillStyle = '#0A0F17';
    ctx.fillRect(0, 0, width, isPortrait ? 14 : 20);
    const visorGrad = ctx.createLinearGradient(0, isPortrait ? 14 : 20, 0, isPortrait ? 48 : 64);
    visorGrad.addColorStop(0, 'rgba(8, 13, 22, 0.72)');
    visorGrad.addColorStop(1, 'rgba(8, 13, 22, 0)');
    ctx.fillStyle = visorGrad;
    ctx.fillRect(0, isPortrait ? 14 : 20, width, 44);

    // 2. Angled Beveled Metallic A-Pillars + Weatherstrip Seals + Grab Bars
    const drawPillar = (side: -1 | 1) => {
      const outerX = side < 0 ? 0 : width;
      const topInnerX = side < 0 ? pillarW * 1.65 : width - pillarW * 1.65;
      const botInnerX = side < 0 ? pillarW * 0.9 : width - pillarW * 0.9;

      // Rubber weatherstrip inner border
      ctx.strokeStyle = '#04070B';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(topInnerX + side * 2, 0);
      ctx.lineTo(botInnerX + side * 2, dashY + 26);
      ctx.stroke();

      // Main beveled A-pillar body
      const pGrad = ctx.createLinearGradient(outerX, 0, topInnerX, 0);
      pGrad.addColorStop(0, '#070B11');
      pGrad.addColorStop(0.55, '#192230');
      pGrad.addColorStop(0.92, '#2B384C');
      pGrad.addColorStop(1, '#0F172A');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.moveTo(outerX, 0);
      ctx.lineTo(topInnerX, 0);
      ctx.lineTo(botInnerX, dashY + 32);
      ctx.lineTo(outerX, dashY + 32);
      ctx.closePath();
      ctx.fill();

      // Crisp specular highlight along beveled pillar ridge
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.26)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(topInnerX - side * 8, 10);
      ctx.lineTo(botInnerX - side * 6, dashY + 18);
      ctx.stroke();

      // Rugged off-road grab handle on A-pillar (desktop)
      if (!isPortrait) {
        const hxTop = topInnerX - side * 14;
        const hxBot = botInnerX - side * 12;
        const hy1 = height * 0.24;
        const hy2 = height * 0.44;
        ctx.strokeStyle = '#090D14';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(hxTop + side * 4, hy1);
        ctx.lineTo(hxBot + side * 6, hy2);
        ctx.stroke();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 4;
        ctx.stroke();
      }
    };
    drawPillar(-1);
    drawPillar(1);

    // 3. Top-Center Rear-View Mirror with Subtle Live Sky/Horizon Reflection
    const mirrorW = isPortrait ? 104 : 178;
    const mirrorH = isPortrait ? 26 : 38;
    const mirrorY = (isPortrait ? 18 : 22) + bounceY * 0.35;

    ctx.save();
    // Roof mounting stem
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(centerX - 6, 0, 12, mirrorY + 4);

    // Beveled mirror housing shadow + frame
    ctx.fillStyle = '#0B1018';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(centerX - mirrorW * 0.5, mirrorY, mirrorW, mirrorH, 10);
    ctx.fill();
    ctx.stroke();

    // Recessed reflective mirror glass showing rear sky + tinted horizon (no ctx.clip needed)
    const pad = 4;
    const gx = centerX - mirrorW * 0.5 + pad;
    const gy = mirrorY + pad;
    const gw = mirrorW - pad * 2;
    const gh = mirrorH - pad * 2;

    const mHorizon = Math.max(gy + 4, Math.min(gy + gh - 4, gy + gh * 0.54 + Math.sin(pitch) * 6));
    const mSky = ctx.createLinearGradient(0, gy, 0, gy + gh);
    mSky.addColorStop(0, biome.skyTop);
    mSky.addColorStop(0.55, biome.skyHorizon);
    mSky.addColorStop(1, biome.midMountain);
    ctx.fillStyle = mSky;
    ctx.beginPath();
    ctx.roundRect(gx, gy, gw, gh, 6);
    ctx.fill();

    // Rear road reflection strip inside mirror
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.beginPath();
    ctx.moveTo(centerX - gw * 0.16, mHorizon);
    ctx.lineTo(centerX + gw * 0.16, mHorizon);
    ctx.lineTo(centerX + gw * 0.32, gy + gh - 2);
    ctx.lineTo(centerX - gw * 0.32, gy + gh - 2);
    ctx.closePath();
    ctx.fill();

    // Subtle mirror glass specular gloss
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.beginPath();
    ctx.moveTo(gx + 10, gy + 2);
    ctx.lineTo(gx + gw * 0.36, gy + 2);
    ctx.lineTo(gx + gw * 0.22, gy + gh - 2);
    ctx.lineTo(gx + 4, gy + gh - 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawDetailedDashboard(
    ctx: CanvasRenderingContext2D,
    sim: GameSimulation,
    biome: BiomeConfig,
    vehicle: VehicleConfig,
    width: number,
    height: number,
    centerX: number,
    bounceY: number,
    pitch: number,
    isPortrait: boolean,
    time: number
  ): void {
    // Keep dashboard sleek and compact (~30% height) so maximum world & road stay visible!
    const dashY = (isPortrait ? height * 0.7 : height * 0.68) + bounceY * 0.62;

    ctx.save();
    // 1. Upper Sculpted Pebbled-Leather Dashboard Cowl
    ctx.beginPath();
    ctx.moveTo(0, dashY + 28);
    ctx.quadraticCurveTo(width * 0.22, dashY - 12, centerX, dashY - 22);
    ctx.quadraticCurveTo(width * 0.78, dashY - 12, width, dashY + 28);
    ctx.lineTo(width, height + 24);
    ctx.lineTo(0, height + 24);
    ctx.closePath();
    ctx.fillStyle = this.leatherPattern ?? '#17202C';
    ctx.fill();

    // Ambient sky-tinted rim lighting along upper leather curve
    const topRimGrad = ctx.createLinearGradient(0, dashY - 24, 0, height);
    topRimGrad.addColorStop(0, 'rgba(148, 163, 184, 0.24)');
    topRimGrad.addColorStop(0.14, 'rgba(15, 23, 42, 0.38)');
    topRimGrad.addColorStop(0.45, 'rgba(8, 13, 21, 0.72)');
    topRimGrad.addColorStop(1, 'rgba(4, 7, 12, 0.96)');
    ctx.fillStyle = topRimGrad;
    ctx.fill();

    // 2. Woven Carbon-Fiber Lower Center Console Fascia Panel
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, dashY + 56);
    ctx.quadraticCurveTo(centerX, dashY + 28, width, dashY + 56);
    ctx.lineTo(width, height + 24);
    ctx.lineTo(0, height + 24);
    ctx.closePath();
    ctx.fillStyle = this.carbonPattern ?? '#0E141D';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // 3. Contrast Double-Stitched Leather Seam along Upper Cowl Ridge
    ctx.save();
    ctx.strokeStyle = vehicle.accentColor;
    ctx.globalAlpha = 0.78;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(0, dashY + 30);
    ctx.quadraticCurveTo(width * 0.22, dashY - 8, centerX, dashY - 17);
    ctx.quadraticCurveTo(width * 0.78, dashY - 8, width, dashY + 30);
    ctx.stroke();
    ctx.restore();

    // 4. Raised Molded Instrument Binnacle Dome + Illuminated Cluster (100% unobstructed above steering wheel!)
    const clusterW = isPortrait ? 216 : 336;
    const clusterH = isPortrait ? 72 : 94;
    const clusterY = dashY - (isPortrait ? 32 : 48);
    const clusterLeft = centerX - clusterW * 0.5;

    // Molded leather binnacle hood arching cleanly above the digital cluster
    ctx.save();
    ctx.fillStyle = '#0A0F18';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(clusterLeft - 24, dashY + 26);
    ctx.quadraticCurveTo(clusterLeft - 14, clusterY - 14, centerX, clusterY - 16);
    ctx.quadraticCurveTo(clusterLeft + clusterW + 14, clusterY - 14, clusterLeft + clusterW + 24, dashY + 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Accent contrast stitching along binnacle hood crest
    ctx.strokeStyle = vehicle.accentColor;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(clusterLeft - 16, dashY + 14);
    ctx.quadraticCurveTo(clusterLeft - 10, clusterY - 10, centerX, clusterY - 12);
    ctx.quadraticCurveTo(clusterLeft + clusterW + 10, clusterY - 10, clusterLeft + clusterW + 16, dashY + 14);
    ctx.stroke();
    ctx.restore();

    // Emissive cluster spill glow
    const bloomRgb = sim.body.nitroActive
      ? '56, 189, 248'
      : sim.body.rpm > 0.78
        ? '239, 68, 68'
        : '245, 158, 11';
    const hoodBloom = ctx.createRadialGradient(
      centerX,
      clusterY + 24,
      12,
      centerX,
      clusterY + 24,
      clusterW * 0.65
    );
    hoodBloom.addColorStop(0, `rgba(${bloomRgb}, 0.3)`);
    hoodBloom.addColorStop(1, `rgba(${bloomRgb}, 0)`);
    ctx.fillStyle = hoodBloom;
    ctx.beginPath();
    ctx.ellipse(centerX, clusterY + 24, clusterW * 0.65, clusterH * 0.95, 0, 0, Math.PI * 2);
    ctx.fill();

    // Recessed glossy black instrument screen housing
    ctx.fillStyle = '#050910';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(clusterLeft, clusterY, clusterW, clusterH, 16);
    ctx.fill();
    ctx.stroke();

    // Inner glowing accent bezel
    ctx.strokeStyle = `rgba(${bloomRgb}, 0.42)`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(clusterLeft + 3, clusterY + 3, clusterW - 6, clusterH - 6, 13);
    ctx.stroke();

    // Top Shift-Light LED Strip with Emissive Bloom Halos
    const ledCount = 12;
    const ledMargin = 24;
    const ledStep = (clusterW - ledMargin * 2) / ledCount;
    for (let i = 0; i < ledCount; i++) {
      const lit = sim.body.rpm >= (i + 0.7) / ledCount;
      const col = sim.body.nitroActive
        ? '#38BDF8'
        : i >= 9
          ? '#EF4444'
          : i >= 6
            ? '#F59E0B'
            : '#22C55E';
      const lx = clusterLeft + ledMargin + i * ledStep;
      const ly = clusterY + 10;
      if (lit) {
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.34;
        ctx.fillRect(lx - 2, ly - 2, ledStep - 1, 9);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = lit ? col : '#172030';
      ctx.fillRect(lx, ly, ledStep - 4, 5);
    }

    // Center Digital KM/H Speedometer (positioned cleanly in upper-middle so steering rim NEVER touches it!)
    ctx.fillStyle = '#F8FAFC';
    ctx.font = `900 ${isPortrait ? 25 : 34}px "JetBrains Mono", "Barlow Condensed", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${sim.body.speedKmh}`, centerX, clusterY + clusterH * 0.52);

    ctx.fillStyle = '#94A3B8';
    ctx.font = `700 ${isPortrait ? 9 : 11}px "JetBrains Mono", sans-serif`;
    ctx.fillText('KM/H', centerX, clusterY + clusterH * 0.78);

    // Left Miniature Glowing RPM Arc Dial inside cluster
    const dialR = isPortrait ? 19 : 26;
    const leftDialX = clusterLeft + (isPortrait ? 38 : 60);
    const dialY = clusterY + clusterH * 0.6;
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(leftDialX, dialY, dialR, Math.PI * 0.78, Math.PI * 2.22);
    ctx.stroke();

    const rpmSpan = Math.PI * 1.44 * Math.max(0.05, Math.min(1, sim.body.rpm));
    ctx.strokeStyle = sim.body.nitroActive
      ? '#38BDF8'
      : sim.body.rpm > 0.8
        ? '#EF4444'
        : '#F59E0B';
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.arc(leftDialX, dialY, dialR, Math.PI * 0.78, Math.PI * 0.78 + rpmSpan);
    ctx.stroke();

    const nAng = Math.PI * 0.78 + rpmSpan;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(leftDialX, dialY);
    ctx.lineTo(leftDialX + Math.cos(nAng) * (dialR - 3), dialY + Math.sin(nAng) * (dialR - 3));
    ctx.stroke();

    // Right Telemetry Micro-Dial: Pitch Inclinometer + Distance
    const rightDialX = clusterLeft + clusterW - (isPortrait ? 38 : 60);
    const pitchDeg = Math.round((-pitch * 180) / Math.PI);
    ctx.fillStyle = '#38BDF8';
    ctx.font = `800 ${isPortrait ? 11 : 14}px "JetBrains Mono", sans-serif`;
    ctx.fillText(`${pitchDeg > 0 ? '+' : ''}${pitchDeg}°`, rightDialX, clusterY + clusterH * 0.46);

    const distM = Math.max(0, Math.floor((sim.body.x - VEHICLE_START_X) / PIXELS_PER_METER));
    ctx.fillStyle = '#FBBF24';
    ctx.font = `800 ${isPortrait ? 10 : 13}px "JetBrains Mono", sans-serif`;
    ctx.fillText(`${distM}m`, rightDialX, clusterY + clusterH * 0.74);

    // 5. Rich Rally Cockpit Side Modules on Desktop (eliminates empty carbon space!)
    if (!isPortrait) {
      // A. Left Side: Glowing Turbo / Nitro Boost Pod Gauge + Brushed Air Vent
      const leftVentX = centerX - (clusterW * 0.5 + 88);
      const leftVentY = dashY + 24;
      this.drawAirVentPod(ctx, leftVentX, leftVentY);

      const turboX = centerX - (clusterW * 0.5 + 225);
      const turboY = dashY + 76;
      if (turboX > 150) {
        // Recessed turbo pod housing
        ctx.fillStyle = '#070C14';
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(turboX - 78, turboY - 46, 156, 92, 14);
        ctx.fill();
        ctx.stroke();

        // Circular glowing Nitro / Boost dial
        const nitroFrac = Math.max(0, Math.min(1, sim.body.nitroCharge));
        const gX = turboX - 28;
        const gY = turboY + 4;
        const gR = 28;
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(gX, gY, gR, Math.PI * 0.75, Math.PI * 2.25);
        ctx.stroke();

        ctx.strokeStyle = sim.body.nitroActive ? '#38BDF8' : '#0EA5E9';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(gX, gY, gR, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * nitroFrac);
        ctx.stroke();

        ctx.fillStyle = '#E0F2FE';
        ctx.font = '800 12px "JetBrains Mono", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${Math.round(nitroFrac * 100)}%`, gX, gY + 1);

        ctx.fillStyle = '#38BDF8';
        ctx.font = '800 10px "Cairo", sans-serif';
        ctx.fillText('نيترو', turboX + 38, turboY - 18);

        // Live 3-bar status LEDs
        const ledCols = ['#22C55E', '#38BDF8', '#F59E0B'];
        for (let k = 0; k < 3; k++) {
          const on = k === 0 || (k === 1 && nitroFrac > 0.35) || (k === 2 && sim.body.throttleSmooth > 0.2);
          ctx.fillStyle = on ? ledCols[k] : '#1E293B';
          ctx.beginPath();
          ctx.roundRect(turboX + 14 + k * 17, turboY + 2, 11, 20, 3);
          ctx.fill();
        }
      }

      // B. Right Side: Brushed Air Vent + Illuminated Live Rally GPS Terrain Minimap Screen!
      const rightVentX = centerX + (clusterW * 0.5 + 88);
      const rightVentY = dashY + 24;
      this.drawAirVentPod(ctx, rightVentX, rightVentY);

      const gpsX = centerX + (clusterW * 0.5 + 235);
      const gpsY = dashY + 76;
      if (gpsX < width - 165) {
        const gw = 178;
        const gh = 92;
        const gx = gpsX - gw * 0.5;
        const gy = gpsY - gh * 0.5;

        // Metallic tablet frame + faint cyan glow
        ctx.fillStyle = '#060B13';
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(gx, gy, gw, gh, 14);
        ctx.fill();
        ctx.stroke();

        // Subtle radar grid lines
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
        ctx.lineWidth = 1;
        for (let row = 1; row <= 3; row++) {
          ctx.beginPath();
          ctx.moveTo(gx + 10, gy + (gh / 4) * row);
          ctx.lineTo(gx + gw - 10, gy + (gh / 4) * row);
          ctx.stroke();
        }

        // Live upcoming terrain elevation profile plotted on GPS radar!
        const baseY = sim.terrain.getSurfaceHeight(sim.body.x);
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        const samples = 22;
        for (let s = 0; s <= samples; s++) {
          const sx = gx + 14 + (s / samples) * (gw - 28);
          const wx = sim.body.x + (s / samples) * 950;
          const dy = (sim.terrain.getSurfaceHeight(wx) - baseY) * 0.14;
          const sy = Math.max(gy + 22, Math.min(gy + gh - 14, gy + gh * 0.62 + dy));
          if (s === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();

        // Pulsing amber vehicle beacon dot on GPS screen
        const carDotY = gy + gh * 0.62;
        ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
        ctx.beginPath();
        ctx.arc(gx + 14, carDotY, 7 + Math.sin(time * 6) * 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FBBF24';
        ctx.beginPath();
        ctx.arc(gx + 14, carDotY, 3.5, 0, Math.PI * 2);
        ctx.fill();

        // GPS Header label (Arabic)
        ctx.fillStyle = '#7DD3FC';
        ctx.font = '800 10px "Cairo", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('رادار التضاريس', gx + gw - 24, gy + 14);
        ctx.fillStyle = '#22C55E';
        ctx.beginPath();
        ctx.arc(gx + gw - 12, gy + 13, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Subtle glass reflection highlight across cluster screen
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.moveTo(clusterLeft + 14, clusterY + 2);
    ctx.lineTo(clusterLeft + clusterW * 0.42, clusterY + 2);
    ctx.lineTo(clusterLeft + clusterW * 0.25, clusterY + clusterH - 2);
    ctx.lineTo(clusterLeft + 6, clusterY + clusterH - 2);
    ctx.closePath();
    ctx.fill();

    // Subtle ambient biome glow reflection on far dashboard edge
    ctx.fillStyle = biome.sunGlow;
    ctx.globalAlpha = 0.08;
    ctx.fillRect(0, dashY - 18, width, 16);
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  private drawAirVentPod(ctx: CanvasRenderingContext2D, vx: number, vy: number): void {
    ctx.fillStyle = '#070B12';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(vx - 44, vy - 18, 88, 36, 9);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 2.2;
    for (let slat = -9; slat <= 9; slat += 6) {
      ctx.beginPath();
      ctx.moveTo(vx - 36, vy + slat);
      ctx.lineTo(vx + 36, vy + slat);
      ctx.stroke();
    }
    ctx.fillStyle = '#64748B';
    ctx.fillRect(vx - 5, vy - 7, 10, 14);
  }

  private drawSteeringWheelAndHands(
    ctx: CanvasRenderingContext2D,
    vehicle: VehicleConfig,
    width: number,
    height: number,
    centerX: number,
    wheelRot: number,
    bounceY: number,
    gripTension: number,
    nitroActive: boolean,
    isPortrait: boolean
  ): void {
    const wheelR = isPortrait ? Math.min(104, width * 0.275) : Math.min(156, height * 0.185);
    // Positioned cleanly below the raised instrument cluster so 100% of KM/H & RPM stay readable!
    const wheelY = (isPortrait ? height * 0.935 : height * 0.945) + bounceY * 0.92;

    ctx.save();
    ctx.translate(centerX, wheelY);
    ctx.rotate(wheelRot);

    // 1. Soft Cast Shadow of Steering Wheel onto Dashboard
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.58)';
    ctx.lineWidth = wheelR * 0.23;
    ctx.beginPath();
    ctx.arc(0, 10, wheelR, 0, Math.PI * 2);
    ctx.stroke();

    // 2. Sculpted Brushed-Titanium 3-Spoke Rally Core
    const spokeGrad = ctx.createLinearGradient(-wheelR, -wheelR * 0.2, wheelR, wheelR * 0.5);
    spokeGrad.addColorStop(0, '#64748B');
    spokeGrad.addColorStop(0.5, '#334155');
    spokeGrad.addColorStop(1, '#1E293B');

    ctx.fillStyle = spokeGrad;
    ctx.strokeStyle = '#090D14';
    ctx.lineWidth = 2.6;

    // Left spoke
    ctx.beginPath();
    ctx.moveTo(-wheelR + 8, -wheelR * 0.13);
    ctx.lineTo(-wheelR * 0.16, -wheelR * 0.17);
    ctx.lineTo(-wheelR * 0.16, wheelR * 0.15);
    ctx.lineTo(-wheelR + 8, wheelR * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Right spoke
    ctx.beginPath();
    ctx.moveTo(wheelR - 8, -wheelR * 0.13);
    ctx.lineTo(wheelR * 0.16, -wheelR * 0.17);
    ctx.lineTo(wheelR * 0.16, wheelR * 0.15);
    ctx.lineTo(wheelR - 8, wheelR * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bottom deep-dish racing spoke with recessed slot
    ctx.beginPath();
    ctx.roundRect(-wheelR * 0.16, wheelR * 0.12, wheelR * 0.32, wheelR * 0.85, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0B1018';
    ctx.beginPath();
    ctx.roundRect(-wheelR * 0.065, wheelR * 0.36, wheelR * 0.13, wheelR * 0.36, 5);
    ctx.fill();

    // Metallic spoke sheen highlights
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.34)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-wheelR * 0.86, -wheelR * 0.1);
    ctx.lineTo(-wheelR * 0.22, -wheelR * 0.13);
    ctx.moveTo(wheelR * 0.22, -wheelR * 0.13);
    ctx.lineTo(wheelR * 0.86, -wheelR * 0.1);
    ctx.stroke();

    // 3. Thick Contoured Leather Steering Rim (multi-layered 3D cylindrical shading)
    ctx.strokeStyle = '#070A10';
    ctx.lineWidth = wheelR * 0.215;
    ctx.beginPath();
    ctx.arc(0, 0, wheelR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#1E2734';
    ctx.lineWidth = wheelR * 0.16;
    ctx.beginPath();
    ctx.arc(0, 0, wheelR - 1, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = wheelR * 0.088;
    ctx.beginPath();
    ctx.arc(0, 0, wheelR + wheelR * 0.012, -Math.PI * 0.92, -Math.PI * 0.08);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(248, 250, 252, 0.3)';
    ctx.lineWidth = wheelR * 0.025;
    ctx.beginPath();
    ctx.arc(0, 0, wheelR + wheelR * 0.048, -Math.PI * 0.78, -Math.PI * 0.22);
    ctx.stroke();

    // Inner contrast racing stitching around inside of rim
    ctx.save();
    ctx.strokeStyle = vehicle.accentColor;
    ctx.globalAlpha = 0.58;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, wheelR - wheelR * 0.068, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Sleek precision 12-o'clock Centering Stripe
    ctx.strokeStyle = nitroActive ? '#38BDF8' : '#EF4444';
    ctx.lineWidth = wheelR * 0.155;
    ctx.beginPath();
    ctx.arc(0, 0, wheelR, -Math.PI * 0.5 - 0.065, -Math.PI * 0.5 + 0.065);
    ctx.stroke();

    // 4. Recessed Bolted Center Horn Hub + Glowing Peak Crest Emblem
    const hubR = wheelR * 0.295;
    const hubGrad = ctx.createRadialGradient(-hubR * 0.25, -hubR * 0.3, 4, 0, 0, hubR);
    hubGrad.addColorStop(0, '#3B485E');
    hubGrad.addColorStop(0.55, '#151D29');
    hubGrad.addColorStop(1, '#080C12');
    ctx.fillStyle = hubGrad;
    ctx.strokeStyle = nitroActive ? '#38BDF8' : vehicle.accentColor;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, hubR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 6 metallic hex Allen bolts around hub bezel
    ctx.fillStyle = '#CBD5E1';
    for (let b = 0; b < 6; b++) {
      const ba = (b / 6) * Math.PI * 2 + Math.PI / 6;
      ctx.beginPath();
      ctx.arc(Math.cos(ba) * hubR * 0.78, Math.sin(ba) * hubR * 0.78, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glowing Peak Emblem inside Hub
    const emblemCol = nitroActive ? '#38BDF8' : vehicle.accentColor;
    const hubBloom = ctx.createRadialGradient(0, 0, 2, 0, 0, hubR * 0.68);
    hubBloom.addColorStop(0, nitroActive ? 'rgba(56,189,248,0.52)' : 'rgba(251,191,36,0.46)');
    hubBloom.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = hubBloom;
    ctx.beginPath();
    ctx.arc(0, 0, hubR * 0.68, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = emblemCol;
    ctx.beginPath();
    ctx.moveTo(-hubR * 0.44, hubR * 0.24);
    ctx.lineTo(-hubR * 0.08, -hubR * 0.34);
    ctx.lineTo(hubR * 0.14, hubR * 0.05);
    ctx.lineTo(hubR * 0.31, -hubR * 0.18);
    ctx.lineTo(hubR * 0.48, hubR * 0.24);
    ctx.closePath();
    ctx.fill();

    // 5. Full-Sized Realistic Stylized Gloved Driver Hands & Tailored Jacket Forearms gripping firmly at 9 & 3 o'clock
    const squeeze = Math.min(1, gripTension) * 4;
    const drawStylizedHand = (side: -1 | 1) => {
      // Slightly raised (~9:15 and 2:45) so full gloved hands + wrists are prominently framed!
      const gripAngle = side < 0 ? Math.PI + 0.12 : -0.12;
      const hx = Math.cos(gripAngle) * (wheelR - squeeze);
      const hy = Math.sin(gripAngle) * (wheelR - squeeze);

      ctx.save();
      ctx.translate(hx, hy);

      // A. Bold Sculpted Racing Jacket Forearm leading smoothly off lower corner
      const sleeveGrad = ctx.createLinearGradient(0, 0, side * wheelR * 0.52, wheelR * 0.85);
      sleeveGrad.addColorStop(0, mixHex(vehicle.primaryColor, '#FFFFFF', 0.18));
      sleeveGrad.addColorStop(0.45, vehicle.primaryColor);
      sleeveGrad.addColorStop(1, '#1E293B');

      ctx.fillStyle = sleeveGrad;
      ctx.strokeStyle = '#060A10';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(side * wheelR * 0.04, wheelR * 0.18);
      ctx.quadraticCurveTo(side * wheelR * 0.34, wheelR * 0.28, side * wheelR * 0.92, wheelR * 1.15);
      ctx.lineTo(side * wheelR * 0.52, wheelR * 1.32);
      ctx.quadraticCurveTo(side * wheelR * 0.12, wheelR * 0.62, side * -wheelR * 0.12, wheelR * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Sleeve contrast racing stripe & specular fold
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = wheelR * 0.082;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(side * wheelR * 0.11, wheelR * 0.26);
      ctx.quadraticCurveTo(side * wheelR * 0.34, wheelR * 0.56, side * wheelR * 0.72, wheelR * 1.16);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(side * wheelR * 0.06, wheelR * 0.22);
      ctx.quadraticCurveTo(side * wheelR * 0.24, wheelR * 0.42, side * wheelR * 0.56, wheelR * 0.86);
      ctx.stroke();

      // B. Snug Padded Racing Glove Velcro Wrist Cuff
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(
        side < 0 ? -wheelR * 0.16 : -wheelR * 0.14,
        wheelR * 0.11,
        wheelR * 0.32,
        wheelR * 0.18,
        7
      );
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = vehicle.accentColor;
      ctx.fillRect(
        side < 0 ? -wheelR * 0.11 : -wheelR * 0.08,
        wheelR * 0.175,
        wheelR * 0.2,
        wheelR * 0.055
      );

      // C. Sculpted Full-Sized Racing Glove Backhand & Palm wrapping rim
      const gloveGrad = ctx.createRadialGradient(
        side * wheelR * 0.03,
        -wheelR * 0.08,
        wheelR * 0.04,
        side * wheelR * 0.05,
        0,
        wheelR * 0.31
      );
      gloveGrad.addColorStop(0, '#52637A');
      gloveGrad.addColorStop(0.55, '#1E293B');
      gloveGrad.addColorStop(1, '#090E16');

      ctx.fillStyle = gloveGrad;
      ctx.strokeStyle = '#030712';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(
        side * wheelR * 0.05,
        0,
        wheelR * 0.185,
        wheelR * 0.255,
        side * -0.15,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.stroke();

      // D. Prominent Segmented Fingers curling around leather rim
      const fingerOffsets = [-0.145, -0.05, 0.045, 0.135];
      for (let f = 0; f < fingerOffsets.length; f++) {
        const fy = wheelR * fingerOffsets[f];
        const fx = side * -wheelR * 0.045;
        ctx.fillStyle = f % 2 === 0 ? '#2D3C52' : '#1E293B';
        ctx.strokeStyle = '#030712';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(fx, fy, wheelR * 0.12, wheelR * 0.048, side * 0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Finger knuckle crease highlight
        ctx.fillStyle = 'rgba(226, 232, 240, 0.24)';
        ctx.beginPath();
        ctx.arc(fx + side * wheelR * 0.032, fy - 1.2, wheelR * 0.02, 0, Math.PI * 2);
        ctx.fill();
      }

      // E. Molded Carbon Knuckle Armor Plate with Accent Trim
      ctx.fillStyle = '#0B111C';
      ctx.strokeStyle = vehicle.accentColor;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(
        side < 0 ? -wheelR * 0.01 : -wheelR * 0.075,
        -wheelR * 0.145,
        wheelR * 0.09,
        wheelR * 0.275,
        5
      );
      ctx.fill();
      ctx.stroke();

      // F. Articulated Gloved Thumb resting naturally across inner spoke bolster
      const thumbGrad = ctx.createLinearGradient(0, -wheelR * 0.17, -side * wheelR * 0.2, -wheelR * 0.04);
      thumbGrad.addColorStop(0, '#52637A');
      thumbGrad.addColorStop(1, '#1E293B');
      ctx.fillStyle = thumbGrad;
      ctx.strokeStyle = '#030712';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(
        -side * wheelR * 0.135,
        -wheelR * 0.095,
        wheelR * 0.115,
        wheelR * 0.058,
        side * 0.36,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    };

    drawStylizedHand(-1);
    drawStylizedHand(1);

    ctx.restore();
  }
}
