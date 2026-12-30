import { BIOMES } from './progression';
import type { GameSimulation } from './physics';
import type { BiomeConfig, GraphicsQuality, VehicleConfig } from './types';

export const VICTORY_CUTSCENE_DURATION = 4.0; // seconds (3.5s - 4.5s sweet spot)

export interface VictoryCameraPose {
  /** Normalized progress 0..1 */
  progress: number;
  /** Horizon vertical ratio 0.36..0.46 */
  horizonRatio: number;
  /** Subtle heroic roll tilt in radians */
  tiltRad: number;
  /** Camera pull-back distance factor 1.0..1.55 */
  pullback: number;
  /** Vehicle forward drive depth 0..1 along the receding 3D mountain highway */
  vehicleDepth: number;
  /** Smooth fade-in/out letterbox bar height ratio */
  letterboxRatio: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const x = 1 - clamp01(t);
  return 1 - x * x * x;
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * clamp01(t)) - 1) / 2;
}

/**
 * Pure camera choreography helper for the 3D-style Finish Line Victory Cutscene.
 */
export function computeVictoryCamera(rawProgress: number): VictoryCameraPose {
  const p = clamp01(rawProgress);
  const smooth = easeInOutSine(p);
  const pullback = 1.0 + easeOutCubic(p) * 0.52;
  const horizonRatio = 0.44 - smooth * 0.06;
  const tiltRad = Math.sin(p * Math.PI) * -0.042;
  const vehicleDepth = 0.14 + easeOutCubic(p) * 0.54;
  const enterFade = clamp01(p / 0.12);
  const exitFade = clamp01((1 - p) / 0.1);
  const letterboxRatio = 0.085 * Math.min(enterFade, exitFade);

  return {
    progress: p,
    horizonRatio,
    tiltRad,
    pullback,
    vehicleDepth,
    letterboxRatio,
  };
}

function drawStageLandmarks(
  ctx: CanvasRenderingContext2D,
  biome: BiomeConfig,
  width: number,
  horizonY: number,
  p: number
): void {
  const shift = p * 28;
  ctx.save();

  if (biome.id === 'baghdad') {
    // Golden Iraqi Domes & Minarets silhouetted on the horizon
    ctx.fillStyle = '#4A2229';
    const domePositions = [0.22, 0.34, 0.72, 0.84];
    for (let i = 0; i < domePositions.length; i++) {
      const dx = width * domePositions[i] - shift * (i % 2 === 0 ? 0.5 : -0.4);
      const r = i % 2 === 0 ? 28 : 20;
      ctx.fillRect(dx - r, horizonY - r * 0.75, r * 2, r * 0.85);
      ctx.fillStyle = '#EAB308';
      ctx.beginPath();
      ctx.arc(dx, horizonY - r * 0.75, r * 0.86, Math.PI, 0);
      ctx.fill();
      // Minaret tower beside dome
      ctx.fillStyle = '#3B1B22';
      ctx.fillRect(dx + r + 5, horizonY - r * 2.4, 7, r * 2.4);
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(dx + r + 4, horizonY - r * 2.4);
      ctx.lineTo(dx + r + 8.5, horizonY - r * 2.95);
      ctx.lineTo(dx + r + 13, horizonY - r * 2.4);
      ctx.fill();
      ctx.fillStyle = '#4A2229';
    }
  } else if (biome.id === 'dubai') {
    // Futuristic Dubai Skyline with central Burj spire & lit golden/cyan windows
    const towers = [
      { x: 0.16, w: 26, h: 92 },
      { x: 0.24, w: 32, h: 128 },
      { x: 0.32, w: 22, h: 86 },
      { x: 0.5, w: 18, h: 188, spire: true },
      { x: 0.69, w: 28, h: 112 },
      { x: 0.77, w: 34, h: 138 },
      { x: 0.86, w: 24, h: 88 },
    ];
    for (const t of towers) {
      const tx = width * t.x - t.w * 0.5;
      ctx.fillStyle = '#181E3B';
      if (t.spire) {
        ctx.beginPath();
        ctx.moveTo(width * t.x, horizonY - t.h);
        ctx.lineTo(tx + t.w, horizonY);
        ctx.lineTo(tx, horizonY);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(tx, horizonY - t.h, t.w, t.h);
      }
      // Glowing skyline strips
      ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.fillRect(tx + t.w * 0.32, horizonY - t.h * 0.82, 2.5, t.h * 0.72);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.45)';
      ctx.fillRect(tx + t.w * 0.64, horizonY - t.h * 0.68, 2.5, t.h * 0.56);
    }
  }

  ctx.restore();
}

function drawMountainRange(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  color: string,
  snowCaps: boolean,
  amp: number,
  seed: number,
  parallaxX: number
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-40, horizonY + 8);
  const steps = 18;
  const peaks: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = -40 + u * (width + 80);
    // Keep a dramatic canyon valley opening right in the center (u ~ 0.5) so the 3D highway leads toward the sun!
    const valleyMask = 0.25 + 0.75 * Math.min(1, Math.abs(u - 0.5) * 2.5);
    const wave =
      Math.abs(Math.sin(u * 9.5 + seed + parallaxX * 0.002)) * 0.65 +
      Math.abs(Math.cos(u * 17.2 + seed * 1.7)) * 0.35;
    const y = horizonY - wave * amp * valleyMask;
    peaks.push({ x, y });
    ctx.lineTo(x, y);
  }
  ctx.lineTo(width + 40, horizonY + 8);
  ctx.closePath();
  ctx.fill();

  if (snowCaps) {
    ctx.fillStyle = 'rgba(241, 248, 255, 0.82)';
    for (let i = 1; i < peaks.length - 1; i++) {
      const prev = peaks[i - 1];
      const cur = peaks[i];
      const next = peaks[i + 1];
      if (cur.y < prev.y && cur.y < next.y && cur.y < horizonY - amp * 0.38) {
        ctx.beginPath();
        ctx.moveTo(cur.x, cur.y);
        ctx.lineTo(cur.x - 20, cur.y + 24);
        ctx.lineTo(cur.x - 5, cur.y + 16);
        ctx.lineTo(cur.x + 6, cur.y + 25);
        ctx.lineTo(cur.x + 22, cur.y + 20);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawHeroVehicle3D(
  ctx: CanvasRenderingContext2D,
  cfg: VehicleConfig,
  cx: number,
  groundY: number,
  scale: number,
  elapsed: number,
  biome: BiomeConfig
): void {
  ctx.save();
  ctx.translate(cx, groundY);
  const bounce = Math.sin(elapsed * 22) * 1.4 * scale;
  ctx.translate(0, bounce);
  ctx.scale(scale, scale);

  const isMonster = cfg.id === 'monster' || cfg.id === 'desert_beast';
  const isRocket = cfg.id === 'peak_rocket';
  const bodyW = isMonster ? 116 : isRocket ? 112 : 104;
  const bodyH = isMonster ? 44 : isRocket ? 30 : 36;
  const tireW = isMonster ? 30 : 22;
  const tireH = isMonster ? 38 : 26;
  const clearance = isMonster ? 22 : 12;

  // Ground contact shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.beginPath();
  ctx.ellipse(0, 4, bodyW * 0.68, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dual dust / nitro exhaust streams behind rear tires
  const pulse = 0.72 + Math.sin(elapsed * 32) * 0.25;
  const exhaustColor = isRocket ? 'rgba(56, 189, 248, 0.7)' : 'rgba(251, 191, 36, 0.62)';
  for (const side of [-1, 1]) {
    const ex = side * (bodyW * 0.26);
    const flameGrad = ctx.createRadialGradient(ex, -clearance - 4, 2, ex, -clearance + 14, 26 * pulse);
    flameGrad.addColorStop(0, '#FFFFFF');
    flameGrad.addColorStop(0.35, exhaustColor);
    flameGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.arc(ex, -clearance + 4, 24 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rear Left & Right Wide Off-Road Tires
  for (const side of [-1, 1]) {
    const tx = side * (bodyW * 0.45) - tireW * 0.5;
    const ty = -tireH;
    ctx.fillStyle = '#11161D';
    ctx.strokeStyle = '#04070C';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(tx, ty, tireW, tireH, 6);
    ctx.fill();
    ctx.stroke();

    // Animated rotating tread bars
    ctx.fillStyle = '#2B3543';
    const phase = (elapsed * 34) % 9;
    for (let y = ty + phase; y < ty + tireH - 3; y += 9) {
      ctx.fillRect(tx + 3, y, tireW - 6, 3.2);
    }
  }

  // Suspension Axle & Gold/Red Coilovers
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-bodyW * 0.36, -tireH * 0.45);
  ctx.lineTo(bodyW * 0.36, -tireH * 0.45);
  ctx.stroke();

  // Rear Chassis Body (Anime cel-shaded ink outline)
  const chassisBottom = -clearance - 6;
  const chassisTop = chassisBottom - bodyH;
  ctx.fillStyle = cfg.primaryColor;
  ctx.strokeStyle = '#070B12';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-bodyW * 0.5, chassisBottom);
  ctx.lineTo(-bodyW * 0.45, chassisTop + 6);
  ctx.lineTo(-bodyW * 0.34, chassisTop);
  ctx.lineTo(bodyW * 0.34, chassisTop);
  ctx.lineTo(bodyW * 0.45, chassisTop + 6);
  ctx.lineTo(bodyW * 0.5, chassisBottom);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Secondary metallic racing stripe & cel highlight
  ctx.fillStyle = cfg.secondaryColor;
  ctx.fillRect(-bodyW * 0.14, chassisTop + 2, bodyW * 0.28, bodyH - 4);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(-bodyW * 0.42, chassisTop + 3, bodyW * 0.84, 5);

  // Cabin Rollcage / Rear Windshield
  const roofH = isRocket ? 22 : 28;
  ctx.fillStyle = '#0F172A';
  ctx.strokeStyle = cfg.accentColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-bodyW * 0.34, chassisTop);
  ctx.lineTo(-bodyW * 0.24, chassisTop - roofH);
  ctx.lineTo(bodyW * 0.24, chassisTop - roofH);
  ctx.lineTo(bodyW * 0.34, chassisTop);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Rear Spoiler / Rocket Aero Wings
  if (isRocket || cfg.id === 'rally') {
    const wingW = isRocket ? bodyW * 0.62 : bodyW * 0.48;
    ctx.fillStyle = cfg.accentColor;
    ctx.strokeStyle = '#070B12';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-wingW, chassisTop - (isRocket ? 14 : 10), wingW * 2, 7, 3);
    ctx.fill();
    ctx.stroke();
  }

  // Glowing Anime Crimson Tail Lights
  for (const side of [-1, 1]) {
    const lx = side * (bodyW * 0.34) - 9;
    const ly = chassisTop + bodyH * 0.36;
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.roundRect(lx, ly, 18, 8, 3);
    ctx.fill();
    ctx.fillStyle = '#FECACA';
    ctx.fillRect(lx + 3, ly + 2, 12, 3);
  }

  // Stage-themed bumper license tag
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.roundRect(-16, chassisBottom - 15, 32, 11, 3);
  ctx.fill();
  ctx.fillStyle = biome.accentHex;
  ctx.font = '900 7px "Cairo", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('قمة', 0, chassisBottom - 9.5);

  ctx.restore();
}

/**
 * Renders the dramatic 3D-Style Perspective Mountain Highway Victory Cutscene
 * using lightweight Canvas 2D projection (60 FPS on mobile, zero Three.js overhead).
 */
export function renderVictoryCutscene(
  ctx: CanvasRenderingContext2D,
  sim: GameSimulation,
  width: number,
  height: number,
  rawProgress: number,
  elapsed: number,
  quality: GraphicsQuality = 'high'
): void {
  const biome = BIOMES[sim.terrain.biomeId];
  const cam = computeVictoryCamera(rawProgress);
  const horizonY = height * cam.horizonRatio;
  const centerX = width * 0.5;

  ctx.save();
  // Apply subtle heroic camera tilt around screen center
  ctx.translate(centerX, height * 0.5);
  ctx.rotate(cam.tiltRad);
  ctx.scale(1.06, 1.06);
  ctx.translate(-centerX, -height * 0.5);

  // 1. Dramatic Sunset/Alpine Sky Gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 20);
  skyGrad.addColorStop(0, biome.skyTop);
  skyGrad.addColorStop(0.55, biome.skyMid);
  skyGrad.addColorStop(1, biome.skyHorizon);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-60, -60, width + 120, horizonY + 90);

  // 2. Heroic Rising/Setting Sun + Anime Volumetric Light Beams
  const sunX = centerX;
  const sunY = horizonY - height * 0.09;
  const sunR = Math.min(width, height) * 0.13;
  const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.15, sunX, sunY, sunR * 3.4);
  halo.addColorStop(0, biome.sunColor);
  halo.addColorStop(0.35, biome.sunGlow);
  halo.addColorStop(1, 'rgba(255, 220, 140, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR * 3.4, 0, Math.PI * 2);
  ctx.fill();

  if (quality !== 'low') {
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = biome.sunColor;
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI + (i / 7) * Math.PI + Math.sin(elapsed * 0.6 + i) * 0.04;
      ctx.beginPath();
      ctx.moveTo(sunX, sunY);
      ctx.lineTo(sunX + Math.cos(a - 0.055) * width * 0.9, sunY + Math.sin(a - 0.055) * width * 0.9);
      ctx.lineTo(sunX + Math.cos(a + 0.055) * width * 0.9, sunY + Math.sin(a + 0.055) * width * 0.9);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.fillStyle = biome.sunColor;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR * 0.72, 0, Math.PI * 2);
  ctx.fill();

  // 3. Towering Layered Parallax Mountain Ranges + Stage Landmarks
  const isSnowy = biome.id === 'snow' || biome.id === 'kurdistan' || biome.id === 'highlands';
  drawMountainRange(ctx, width, horizonY, biome.farMountain, isSnowy, height * 0.28, 1.3, elapsed * 14);
  drawStageLandmarks(ctx, biome, width, horizonY, cam.progress);
  drawMountainRange(ctx, width, horizonY + 4, biome.midMountain, biome.id === 'snow', height * 0.21, 3.7, elapsed * 24);
  drawMountainRange(ctx, width, horizonY + 8, biome.nearRidge, false, height * 0.14, 6.2, elapsed * 36);

  // 4. Ground Valley Plane below Horizon
  const valleyGrad = ctx.createLinearGradient(0, horizonY, 0, height + 60);
  valleyGrad.addColorStop(0, biome.grassShadow);
  valleyGrad.addColorStop(0.4, biome.grassTop);
  valleyGrad.addColorStop(1, biome.dirtDeep);
  ctx.fillStyle = valleyGrad;
  ctx.fillRect(-60, horizonY, width + 120, height - horizonY + 80);

  // 5. Receding Pseudo-3D Perspective Mountain Highway (depth strips)
  const slices = quality === 'low' ? 28 : 44;
  const roadTopY = horizonY + 2;
  const roadBottomY = height + 40;
  const scrollZ = elapsed * 6.8;

  for (let i = 0; i < slices; i++) {
    const t0 = i / slices;
    const t1 = (i + 1) / slices;
    // Perspective quadratic spacing puts fine strips near horizon and bold speed near camera
    const y0 = roadTopY + (roadBottomY - roadTopY) * (t0 * t0);
    const y1 = roadTopY + (roadBottomY - roadTopY) * (t1 * t1);

    const curve0 = Math.sin(t0 * 2.4 + cam.progress * 1.4) * (1 - t0) * width * 0.06;
    const curve1 = Math.sin(t1 * 2.4 + cam.progress * 1.4) * (1 - t1) * width * 0.06;

    const halfW0 = (width * 0.022 + t0 * t0 * width * 0.44) / cam.pullback;
    const halfW1 = (width * 0.022 + t1 * t1 * width * 0.44) / cam.pullback;

    const zBand = Math.floor(10 / Math.max(0.08, t0) - scrollZ);
    const isAlt = ((zBand % 2) + 2) % 2 === 0;

    // Roadside shoulders / curbs
    const curb0 = halfW0 * 1.12;
    const curb1 = halfW1 * 1.12;
    ctx.fillStyle = isAlt ? '#F59E0B' : '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(centerX + curve0 - curb0, y0);
    ctx.lineTo(centerX + curve0 + curb0, y0);
    ctx.lineTo(centerX + curve1 + curb1, y1);
    ctx.lineTo(centerX + curve1 - curb1, y1);
    ctx.closePath();
    ctx.fill();

    // Asphalt / Desert Track surface
    ctx.fillStyle =
      biome.id === 'desert' || biome.id === 'baghdad'
        ? isAlt
          ? '#6B4226'
          : '#59351E'
        : biome.id === 'snow'
          ? isAlt
            ? '#475E75'
            : '#3A4F66'
          : isAlt
            ? '#1E293B'
            : '#162030';
    ctx.beginPath();
    ctx.moveTo(centerX + curve0 - halfW0, y0);
    ctx.lineTo(centerX + curve0 + halfW0, y0);
    ctx.lineTo(centerX + curve1 + halfW1, y1);
    ctx.lineTo(centerX + curve1 - halfW1, y1);
    ctx.closePath();
    ctx.fill();

    // Glowing center highway dash
    if (isAlt) {
      const dashW0 = Math.max(1.2, halfW0 * 0.055);
      const dashW1 = Math.max(1.8, halfW1 * 0.055);
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.moveTo(centerX + curve0 - dashW0, y0);
      ctx.lineTo(centerX + curve0 + dashW0, y0);
      ctx.lineTo(centerX + curve1 + dashW1, y1);
      ctx.lineTo(centerX + curve1 - dashW1, y1);
      ctx.closePath();
      ctx.fill();
    }

    // Roadside cheering flags / palms / pines rushing past on both sides
    if (i > 4 && i % 5 === 0) {
      const propScale = 0.22 + t1 * 1.15;
      for (const side of [-1, 1]) {
        const px = centerX + curve1 + side * (curb1 + 26 * propScale);
        const py = y1;
        // Festive finish pylon / pennant flag
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = Math.max(1.5, 3 * propScale);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px, py - 44 * propScale);
        ctx.stroke();

        ctx.fillStyle = side === -1 ? biome.accentHex : '#F59E0B';
        ctx.beginPath();
        ctx.moveTo(px, py - 44 * propScale);
        ctx.lineTo(px + side * 22 * propScale, py - 36 * propScale);
        ctx.lineTo(px, py - 28 * propScale);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // 6. Player's Exact Vehicle Driving Down the 3D Highway Toward the Horizon!
  const vT = 1 - cam.vehicleDepth; // 0.86 (close) -> 0.32 (receding toward horizon)
  const carY = roadTopY + (roadBottomY - roadTopY) * (vT * vT);
  const carCurveX = Math.sin(vT * 2.4 + cam.progress * 1.4) * (1 - vT) * width * 0.06;
  const carScale = Math.max(0.38, (0.28 + vT * 0.92) / cam.pullback);
  drawHeroVehicle3D(ctx, sim.vehicleConfig, centerX + carCurveX, carY, carScale, elapsed, biome);

  // 7. Celebratory Sky Fireworks Bursts & Multi-Color Confetti
  const fireworkColors = ['#FACC15', '#38BDF8', '#F43F5E', '#34D399', '#A855F7'];
  const bursts = quality === 'low' ? 3 : 5;
  for (let b = 0; b < bursts; b++) {
    const burstStart = 0.08 + b * 0.17;
    const localP = (cam.progress - burstStart) / 0.38;
    if (localP <= 0 || localP >= 1) continue;
    const fx = width * (0.18 + ((b * 0.19) % 0.68));
    const fy = height * (0.16 + (b % 2) * 0.11);
    const radius = easeOutCubic(localP) * Math.min(width, height) * 0.16;
    const alpha = 1 - localP;
    const col = fireworkColors[b % fireworkColors.length];
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 2.2;
    const sparks = 14;
    for (let s = 0; s < sparks; s++) {
      const a = (s / sparks) * Math.PI * 2 + b * 0.4;
      const sx = fx + Math.cos(a) * radius;
      const sy = fy + Math.sin(a) * radius + localP * localP * 18;
      ctx.beginPath();
      ctx.moveTo(fx + Math.cos(a) * radius * 0.62, fy + Math.sin(a) * radius * 0.62);
      ctx.lineTo(sx, sy);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, sy, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Fluttering celebratory confetti across viewport
  const confettiCount = quality === 'low' ? 24 : 52;
  for (let c = 0; c < confettiCount; c++) {
    const cx = ((c * 137.5 + elapsed * (32 + (c % 5) * 14)) % (width + 40)) - 20;
    const cy = ((c * 73.1 + elapsed * (75 + (c % 4) * 28)) % (height + 40)) - 20;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(elapsed * 4 + c);
    ctx.fillStyle = fireworkColors[c % fireworkColors.length];
    ctx.fillRect(-4.5, -2.2, 9, 4.4);
    ctx.restore();
  }

  ctx.restore();

  // 8. Cinematic Anime Letterbox Bars + Slanted Arabic Victory Title Banner
  const barH = Math.round(height * cam.letterboxRatio);
  if (barH > 0) {
    ctx.fillStyle = '#04070D';
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);
  }

  // Heroic Arabic victory callout banner
  const bannerAlpha = clamp01((cam.progress - 0.08) / 0.16) * clamp01((1 - cam.progress) / 0.14);
  if (bannerAlpha > 0.02) {
    const slideY = (1 - easeOutCubic(clamp01((cam.progress - 0.08) / 0.25))) * -26;
    ctx.save();
    ctx.globalAlpha = bannerAlpha;
    ctx.translate(centerX, barH + height * 0.12 + slideY);

    // Slanted anime ribbon backing
    ctx.save();
    ctx.transform(1, 0, -0.18, 1, 0, 0);
    const pillW = Math.min(width * 0.62, 340);
    const pillH = Math.max(46, Math.min(62, height * 0.15));
    ctx.fillStyle = 'rgba(7, 12, 24, 0.84)';
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-pillW * 0.5, -pillH * 0.5, pillW, pillH, 12);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FEF08A';
    ctx.font = `900 ${Math.round(Math.max(20, Math.min(30, height * 0.072)))}px "Cairo", sans-serif`;
    ctx.fillText(`بطل ${biome.name}!`, 0, -7);

    ctx.fillStyle = '#7DD3FC';
    ctx.font = `800 ${Math.round(Math.max(11, Math.min(14, height * 0.034)))}px "Cairo", sans-serif`;
    ctx.fillText(`عبور خط النهاية · ${sim.vehicleConfig.name}`, 0, 14);
    ctx.restore();
  }
}
