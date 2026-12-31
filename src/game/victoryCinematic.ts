import { BIOMES } from './progression';
import type { GameSimulation } from './physics';
import type { BiomeConfig, GadgetId, GraphicsQuality, VehicleConfig } from './types';

export const VICTORY_CUTSCENE_DURATION = 4.4; // seconds (3.5s - 4.5s cinematic window)

export interface VictoryCameraPose {
  /** Normalized progress 0..1 */
  progress: number;
  /** Horizon vertical ratio 0.35..0.46 */
  horizonRatio: number;
  /** Dynamic cinematic roll tilt in radians (banks with drift & crane orbit) */
  tiltRad: number;
  /** Camera pull-back distance factor 1.0..1.72 */
  pullback: number;
  /** Vehicle forward drive depth 0..1 along the receding 3D mountain highway */
  vehicleDepth: number;
  /** Smooth fade-in/out letterbox bar height ratio */
  letterboxRatio: number;
  /** Lateral crane camera orbit (-1 left .. +1 right of hero vehicle) */
  orbitX: number;
  /** Camera elevation height (low bumper chase -> crane lift -> aerial vista) */
  cameraHeight: number;
  /** Breathing cinema lens zoom */
  fovZoom: number;
  /** Celebratory vehicle power-slide yaw (-0.42..+0.42 rad) */
  driftYaw: number;
  /** Nitro / finish-line surge intensity 0..1 */
  speedPulse: number;
  /** Narrative act: 1 (Finish Arch Surge), 2 (Crane Orbit & Power-Slide), 3 (Horizon Panorama) */
  act: 1 | 2 | 3;
}

interface ProjectedPoint {
  x: number;
  y: number;
  scale: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(0.0001, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t: number): number {
  const x = 1 - clamp01(t);
  return 1 - x * x * x;
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * clamp01(t)) - 1) / 2;
}

/**
 * Pure 3-Act cinematic camera choreography for the Finish Line Victory Cutscene.
 * - Act 1 (0.00..0.30): Low-slung dramatic chase bursting under the Checkered Victory Gantry Arch
 * - Act 2 (0.30..0.72): Sweeping lateral crane lift across the highway as the hero car carves a celebratory power-slide
 * - Act 3 (0.72..1.00): Grand helicopter panorama revealing the canyon valley, iconic skyline & cascading fireworks
 */
export function computeVictoryCamera(rawProgress: number): VictoryCameraPose {
  const p = clamp01(rawProgress);
  const act: 1 | 2 | 3 = p < 0.3 ? 1 : p < 0.72 ? 2 : 3;

  // Monotonic camera pullback from intimate chase to panoramic helicopter reveal
  const pullback = 1.0 + easeInOutCubic(p) * 0.4 + easeOutCubic(p) * 0.32;

  // Horizon lifts smoothly from heroic low-angle chase (0.455) to sweeping aerial vista (0.355)
  const horizonRatio = 0.455 - easeInOutSine(p) * 0.1;

  // Vehicle glides steadily ahead along the curving pass while ALWAYS staying heroically readable
  const vehicleDepth = 0.12 + easeOutCubic(p) * 0.32 + easeInOutSine(p) * 0.24;

  // Sweeping lateral crane orbit centered around the vehicle: starts left-quarter (-0.42), arcs right (+0.44), settles (-0.06)
  const sweep12 = smoothstep(0.14, 0.62, p);
  const sweep23 = smoothstep(0.62, 0.96, p);
  const orbitX = lerp(lerp(-0.42, 0.44, sweep12), -0.06, sweep23);

  // Camera altitude rises from bumper-chase (0.86) -> sweeping crane (1.76) -> aerial chopper (2.28)
  const cameraHeight = 0.86 + easeInOutCubic(p) * 1.42;

  // Celebratory S-curve power-slide drift yaw peaking in Act 2
  const driftEnvelope = Math.sin(clamp01((p - 0.1) / 0.74) * Math.PI);
  const driftYaw = Math.sin(p * Math.PI * 2.15 - 0.35) * 0.4 * driftEnvelope;

  // Dynamic Dutch-angle roll banking with the orbit & drift, leveling out cleanly for Act 3 finale
  const rollEnvelope = Math.sin(p * Math.PI);
  const tiltRad = (driftYaw * 0.095 - orbitX * 0.042) * rollEnvelope;

  // Breathing cinema lens zoom
  const fovZoom = 1.0 + (1 - easeOutCubic(p)) * 0.09 + Math.sin(p * Math.PI) * 0.025;

  // Finish-line nitro surge & Act 2 boost pulse
  const speedPulse = clamp01(1.12 - p * 0.75 + Math.max(0, Math.sin(p * Math.PI * 2.4)) * 0.24);

  // Cinema letterbox bars ease smoothly from 0 -> 0.078 -> 0
  const enterFade = smoothstep(0, 0.1, p);
  const exitFade = smoothstep(0, 0.1, 1 - p);
  const letterboxRatio = p <= 0 || p >= 1 ? 0 : 0.078 * Math.min(enterFade, exitFade);

  return {
    progress: p,
    horizonRatio,
    tiltRad,
    pullback,
    vehicleDepth,
    letterboxRatio,
    orbitX,
    cameraHeight,
    fovZoom,
    driftYaw,
    speedPulse,
    act,
  };
}

/**
 * Computes raw highway world curve X at absolute road coordinate worldZ.
 */
function rawRoadCurveX(worldZ: number): number {
  return Math.sin(worldZ * 0.095) * 2.2 + Math.sin(worldZ * 0.044 + 1.1) * 1.35;
}

/**
 * Computes camera-relative highway curve X so the camera smoothly tracks the road bend around the hero car!
 * Guarantees the hero vehicle is ALWAYS framed in the dramatic sweet spot and never drifts off-screen.
 */
function relativeRoadX(z: number, travelZ: number, anchorZ: number): number {
  const worldZ = z + travelZ;
  const anchorWorldZ = anchorZ + travelZ;
  const anchorX = rawRoadCurveX(anchorWorldZ);
  // Compute tangent slope at anchor so road flows smoothly forward from behind the camera
  const slope = (rawRoadCurveX(anchorWorldZ + 0.5) - rawRoadCurveX(anchorWorldZ - 0.5));
  const linearized = anchorX + slope * (z - anchorZ) * 0.55;
  return (rawRoadCurveX(worldZ) - linearized) * 0.82;
}

/**
 * Computes undulating 3D mountain pass elevation Y relative to the hero vehicle's anchor elevation.
 */
function relativeRoadY(z: number, travelZ: number, anchorZ: number): number {
  const worldZ = z + travelZ;
  const anchorWorldZ = anchorZ + travelZ;
  const elev = (wz: number) => Math.sin(wz * 0.12 - 0.4) * 0.34 + Math.cos(wz * 0.06) * 0.22;
  return (elev(worldZ) - elev(anchorWorldZ)) * smoothstep(0.6, 5.5, z);
}

/**
 * Unified 3D perspective projection for highway, canyon slopes, victory arches, props & hero vehicle.
 */
function projectWorldPoint(
  worldX: number,
  worldY: number,
  worldZ: number,
  cam: VictoryCameraPose,
  width: number,
  height: number,
  horizonY: number
): ProjectedPoint {
  const safeZ = Math.max(0.35, worldZ);
  const focal = Math.min(width, height) * 0.94 * cam.fovZoom;
  // Orbit keeps camera cleanly above the highway shoulders (never pushing car off-screen)
  const camWorldX = cam.orbitX * 1.35;
  const relX = worldX - camWorldX;
  const relY = worldY - cam.cameraHeight;
  const invZ = 1 / (safeZ * (0.9 + (cam.pullback - 1) * 0.36));

  // Subtle counter-panning vanishing point creates sweeping cinema crane depth
  const vpX = width * 0.5 - cam.orbitX * width * 0.055;
  const sx = vpX + relX * focal * invZ;
  const sy = horizonY - relY * focal * invZ;
  const scale = focal * invZ;

  return { x: sx, y: sy, scale };
}

/**
 * Draws soft painterly sunlit cloud banks (gradient-blended silhouettes, no crude ovals).
 */
function drawAtmosphericClouds(
  ctx: CanvasRenderingContext2D,
  biome: BiomeConfig,
  width: number,
  horizonY: number,
  cam: VictoryCameraPose,
  elapsed: number,
  quality: GraphicsQuality
): void {
  const isStorm = biome.id === 'forest' || biome.id === 'volcano';
  const isTwilight =
    biome.id === 'dubai' ||
    biome.id === 'baghdad' ||
    biome.id === 'desert' ||
    biome.id === 'cairo' ||
    biome.id === 'tokyo';
  const bands = quality === 'low' ? 3 : 5;
  const parallax = -cam.orbitX * width * 0.045 - elapsed * 9;

  ctx.save();
  for (let i = 0; i < bands; i++) {
    const cx = (((i * 0.24 + 0.1) % 1.05) * width + parallax * (0.4 + (i % 3) * 0.2) + width * 1.4) % (width * 1.35) - width * 0.15;
    const cy = horizonY * (0.22 + (i % 3) * 0.17);
    const rw = width * (0.14 + (i % 3) * 0.045);
    const rh = Math.max(14, horizonY * (0.042 + (i % 2) * 0.02));

    const cloudGrad = ctx.createLinearGradient(cx, cy - rh, cx, cy + rh * 0.8);
    if (isStorm) {
      cloudGrad.addColorStop(0, 'rgba(186, 210, 218, 0.34)');
      cloudGrad.addColorStop(1, 'rgba(42, 66, 76, 0.04)');
    } else if (isTwilight) {
      cloudGrad.addColorStop(0, 'rgba(255, 224, 178, 0.44)');
      cloudGrad.addColorStop(0.55, 'rgba(218, 134, 128, 0.22)');
      cloudGrad.addColorStop(1, 'rgba(72, 42, 86, 0)');
    } else {
      cloudGrad.addColorStop(0, 'rgba(255, 253, 248, 0.62)');
      cloudGrad.addColorStop(0.65, 'rgba(220, 238, 250, 0.28)');
      cloudGrad.addColorStop(1, 'rgba(180, 212, 238, 0)');
    }

    ctx.fillStyle = cloudGrad;
    ctx.beginPath();
    ctx.moveTo(cx - rw, cy + rh * 0.45);
    ctx.bezierCurveTo(cx - rw * 0.85, cy - rh * 0.45, cx - rw * 0.35, cy - rh * 0.95, cx - rw * 0.1, cy - rh * 0.72);
    ctx.bezierCurveTo(cx + rw * 0.08, cy - rh * 1.15, cx + rw * 0.52, cy - rh * 0.85, cx + rw * 0.62, cy - rh * 0.32);
    ctx.bezierCurveTo(cx + rw * 0.88, cy - rh * 0.22, cx + rw, cy + rh * 0.18, cx + rw, cy + rh * 0.45);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws twilight starfield and Snow Northern Lights (Aurora Borealis).
 */
function drawSkyPhenomena(
  ctx: CanvasRenderingContext2D,
  biome: BiomeConfig,
  width: number,
  horizonY: number,
  cam: VictoryCameraPose,
  elapsed: number,
  quality: GraphicsQuality
): void {
  const showStars =
    biome.id === 'dubai' ||
    biome.id === 'snow' ||
    biome.id === 'baghdad' ||
    biome.id === 'desert' ||
    biome.id === 'cairo' ||
    biome.id === 'tokyo';
  if (showStars) {
    ctx.save();
    const starCount = quality === 'low' ? 18 : 40;
    for (let i = 0; i < starCount; i++) {
      const sx = (((i * 97.3) % 1) * width - cam.orbitX * 16 + width) % width;
      const sy = ((i * 53.7) % 1) * horizonY * 0.56;
      const twinkle = 0.26 + 0.58 * (0.5 + 0.5 * Math.sin(elapsed * 3.4 + i * 2.1));
      ctx.fillStyle = i % 5 === 0 ? `rgba(186, 230, 253, ${twinkle})` : `rgba(255, 250, 235, ${twinkle})`;
      ctx.beginPath();
      ctx.arc(sx, sy, i % 4 === 0 ? 1.6 : 1.0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Dancing Northern Lights Aurora Curtains in Snow Peaks!
  if (biome.id === 'snow' && quality !== 'low') {
    ctx.save();
    for (let ribbon = 0; ribbon < 2; ribbon++) {
      const baseY = horizonY * (0.28 + ribbon * 0.14);
      const auroraGrad = ctx.createLinearGradient(0, baseY - 46, 0, baseY + 34);
      auroraGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      auroraGrad.addColorStop(0.45, ribbon === 0 ? 'rgba(52, 211, 153, 0.36)' : 'rgba(56, 189, 248, 0.3)');
      auroraGrad.addColorStop(0.75, ribbon === 0 ? 'rgba(129, 140, 248, 0.22)' : 'rgba(167, 139, 250, 0.2)');
      auroraGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');

      ctx.fillStyle = auroraGrad;
      ctx.beginPath();
      const segs = 22;
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const x = -40 + u * (width + 80);
        const wave =
          Math.sin(u * 5.2 + elapsed * 0.9 + ribbon * 2.0) * 18 +
          Math.cos(u * 9.0 - elapsed * 0.6) * 9;
        const y = baseY - 28 + wave;
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let s = segs; s >= 0; s--) {
        const u = s / segs;
        const x = -40 + u * (width + 80);
        const wave =
          Math.sin(u * 5.2 + elapsed * 0.9 + ribbon * 2.0) * 18 +
          Math.cos(u * 9.0 - elapsed * 0.6) * 9;
        const y = baseY + 26 + wave * 0.7;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

/**
 * Draws harmonious 3D-shaded mountain ranges with soft sunlit facets, alpine snow crests & atmospheric depth.
 */
function drawFacetedMountainRange(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  baseColor: string,
  litOverlayColor: string,
  snowCaps: boolean,
  amp: number,
  seed: number,
  parallaxShift: number,
  sunX: number
): void {
  ctx.save();
  const steps = 22;
  const pts: Array<{ x: number; y: number }> = [];

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = -80 + u * (width + 160);
    // Open scenic valley pass in the center so the highway leads straight into the golden sun
    const distFromCenter = Math.abs(u - 0.5);
    const valleyMask = 0.14 + 0.86 * smoothstep(0.08, 0.38, distFromCenter);
    const n1 = Math.abs(Math.sin(u * 8.2 + seed + parallaxShift * 0.0016));
    const n2 = Math.abs(Math.cos(u * 15.6 + seed * 1.9 - parallaxShift * 0.001));
    const ridge = Math.pow(n1 * 0.62 + n2 * 0.38, 1.15);
    const y = horizonY - ridge * amp * valleyMask;
    pts.push({ x, y });
  }

  // Base mountain body with vertical atmospheric gradient
  const baseGrad = ctx.createLinearGradient(0, horizonY - amp, 0, horizonY + 14);
  baseGrad.addColorStop(0, baseColor);
  baseGrad.addColorStop(1, baseColor);
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, horizonY + 18);
  for (const pt of pts) ctx.lineTo(pt.x, pt.y);
  ctx.lineTo(pts[pts.length - 1].x, horizonY + 18);
  ctx.closePath();
  ctx.fill();

  // Subtle sunlit 3D facet highlight on slopes facing the sun
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const cur = pts[i];
    const next = pts[i + 1];
    if (cur.y < prev.y && cur.y < next.y && horizonY - cur.y > amp * 0.24) {
      const sunSide = cur.x < sunX ? 1 : -1;
      const ridgeFootX = cur.x + sunSide * (width * 0.01);
      const ridgeFootY = horizonY + 12;

      ctx.save();
      ctx.globalAlpha = 0.24;
      ctx.fillStyle = litOverlayColor;
      ctx.beginPath();
      ctx.moveTo(cur.x, cur.y);
      if (sunSide > 0) {
        ctx.lineTo(next.x, next.y);
        ctx.lineTo(next.x, ridgeFootY);
      } else {
        ctx.lineTo(prev.x, prev.y);
        ctx.lineTo(prev.x, ridgeFootY);
      }
      ctx.lineTo(ridgeFootX, ridgeFootY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Faceted alpine snowfield on high peaks
      if (snowCaps && horizonY - cur.y > amp * 0.34) {
        const capDrop = Math.min(46, (horizonY - cur.y) * 0.42);
        const leftFrac = capDrop / Math.max(10, prev.y - cur.y + capDrop);
        const rightFrac = capDrop / Math.max(10, next.y - cur.y + capDrop);
        const lx = lerp(cur.x, prev.x, leftFrac * 0.82);
        const ly = cur.y + capDrop;
        const rx = lerp(cur.x, next.x, rightFrac * 0.82);
        const ry = cur.y + capDrop * 0.92;
        const midX = cur.x + sunSide * 5;
        const midY = cur.y + capDrop * 0.7;

        ctx.fillStyle = 'rgba(186, 214, 238, 0.8)';
        ctx.beginPath();
        ctx.moveTo(cur.x, cur.y);
        ctx.lineTo(lx, ly);
        ctx.lineTo(midX, midY);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 252, 245, 0.94)';
        ctx.beginPath();
        ctx.moveTo(cur.x, cur.y);
        ctx.lineTo(midX, midY);
        ctx.lineTo(rx, ry);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

/**
 * Draws rich, unmistakable world landmarks tailored to each of the 7 stages.
 */
function drawBiomeWorldLandmarks(
  ctx: CanvasRenderingContext2D,
  biome: BiomeConfig,
  width: number,
  height: number,
  horizonY: number,
  cam: VictoryCameraPose,
  elapsed: number,
  quality: GraphicsQuality
): void {
  const shift = -cam.orbitX * width * 0.045;
  ctx.save();

  if (biome.id === 'baghdad') {
    // Illuminated Golden Abbasid Skyline with ribbed golden domes, glowing arches & turquoise minarets
    const complexes = [
      { u: 0.14, scale: 1.08 },
      { u: 0.29, scale: 0.84 },
      { u: 0.72, scale: 0.88 },
      { u: 0.87, scale: 1.12 },
    ];
    for (let i = 0; i < complexes.length; i++) {
      const c = complexes[i];
      const dx = width * c.u + shift * 0.65;
      const r = Math.min(width, height) * 0.046 * c.scale;

      // Arched heritage masonry base
      ctx.fillStyle = '#4B2329';
      ctx.fillRect(dx - r * 1.35, horizonY - r * 1.05, r * 2.7, r * 1.15);

      // Warm amber illuminated Moorish arches
      ctx.fillStyle = 'rgba(251, 191, 36, 0.65)';
      for (let a = -1; a <= 1; a++) {
        const ax = dx + a * r * 0.74;
        ctx.beginPath();
        ctx.arc(ax, horizonY - r * 0.42, r * 0.22, Math.PI, 0);
        ctx.lineTo(ax + r * 0.22, horizonY - r * 0.08);
        ctx.lineTo(ax - r * 0.22, horizonY - r * 0.08);
        ctx.closePath();
        ctx.fill();
      }

      // Golden ribbed Abbasid dome with warm sunset gleam
      const domeGrad = ctx.createLinearGradient(dx - r, horizonY - r * 2.2, dx + r, horizonY - r);
      domeGrad.addColorStop(0, '#FEF08A');
      domeGrad.addColorStop(0.45, '#F59E0B');
      domeGrad.addColorStop(1, '#92400E');
      ctx.fillStyle = domeGrad;
      ctx.beginPath();
      ctx.moveTo(dx - r * 0.92, horizonY - r * 1.0);
      ctx.bezierCurveTo(dx - r * 1.05, horizonY - r * 1.75, dx - r * 0.35, horizonY - r * 2.1, dx, horizonY - r * 2.34);
      ctx.bezierCurveTo(dx + r * 0.35, horizonY - r * 2.1, dx + r * 1.05, horizonY - r * 1.75, dx + r * 0.92, horizonY - r * 1.0);
      ctx.closePath();
      ctx.fill();

      // Spire finial
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(dx, horizonY - r * 2.34);
      ctx.lineTo(dx, horizonY - r * 2.72);
      ctx.stroke();

      // Slender turquoise-trimmed minaret
      const mx = dx + (i % 2 === 0 ? r * 1.48 : -r * 1.48);
      ctx.fillStyle = '#3B1921';
      ctx.fillRect(mx - r * 0.16, horizonY - r * 2.85, r * 0.32, r * 2.95);
      ctx.fillStyle = '#14B8A6';
      ctx.fillRect(mx - r * 0.24, horizonY - r * 2.18, r * 0.48, r * 0.16);
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(mx - r * 0.2, horizonY - r * 2.85);
      ctx.lineTo(mx, horizonY - r * 3.45);
      ctx.lineTo(mx + r * 0.2, horizonY - r * 2.85);
      ctx.closePath();
      ctx.fill();
    }
  } else if (biome.id === 'dubai') {
    // Full Gleaming Futuristic Dubai Skyline (no rocky mountain clutter!)
    // Distant silhouetted secondary skyline layer
    const bgTowers = [0.06, 0.13, 0.21, 0.29, 0.37, 0.63, 0.71, 0.79, 0.87, 0.94];
    ctx.fillStyle = '#202246';
    for (let i = 0; i < bgTowers.length; i++) {
      const tw = width * (0.038 + (i % 3) * 0.012);
      const th = height * (0.14 + ((i * 7) % 5) * 0.038);
      const tx = width * bgTowers[i] + shift * 0.38 - tw * 0.5;
      ctx.fillRect(tx, horizonY - th, tw, th + 10);
    }

    // Foreground architectural glass skyscrapers with glowing LED edges & lit windows
    const towers = [
      { u: 0.10, w: 0.038, h: 0.24, accent: '#38BDF8' },
      { u: 0.17, w: 0.046, h: 0.32, accent: '#FBBF24' },
      { u: 0.25, w: 0.036, h: 0.22, accent: '#38BDF8' },
      { u: 0.33, w: 0.042, h: 0.27, accent: '#F472B6' },
      { u: 0.69, w: 0.044, h: 0.29, accent: '#38BDF8' },
      { u: 0.77, w: 0.05, h: 0.34, accent: '#FBBF24' },
      { u: 0.85, w: 0.038, h: 0.25, accent: '#38BDF8' },
      { u: 0.92, w: 0.04, h: 0.20, accent: '#A78BFA' },
    ];
    for (let i = 0; i < towers.length; i++) {
      const t = towers[i];
      const tw = width * t.w;
      const th = height * t.h;
      const tx = width * t.u + shift * 0.68 - tw * 0.5;
      const grad = ctx.createLinearGradient(tx, horizonY - th, tx + tw, horizonY);
      grad.addColorStop(0, '#222F5B');
      grad.addColorStop(0.5, '#131A38');
      grad.addColorStop(1, '#2D264D');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(tx, horizonY + 8);
      ctx.lineTo(tx, horizonY - th + (i % 2 === 0 ? 12 : 0));
      ctx.lineTo(tx + tw, horizonY - th + (i % 2 === 1 ? 14 : 0));
      ctx.lineTo(tx + tw, horizonY + 8);
      ctx.closePath();
      ctx.fill();

      // Architectural LED edge + glowing glass window bands
      ctx.fillStyle = t.accent;
      ctx.globalAlpha = 0.72;
      ctx.fillRect(tx + 2, horizonY - th + 14, 2.4, th - 16);
      ctx.globalAlpha = 0.44;
      const rows = quality === 'low' ? 6 : 12;
      for (let r = 1; r < rows; r++) {
        const wy = horizonY - th + 18 + (r / rows) * (th - 24);
        ctx.fillRect(tx + 7, wy, tw - 14, 2);
      }
      ctx.globalAlpha = 1;
    }

    // Centerpiece: Iconic Stepped Burj Khalifa rising majestically behind the sunset!
    const bx = width * 0.5 + shift * 0.45;
    const bh = height * 0.43;
    const burjGrad = ctx.createLinearGradient(bx - 28, horizonY - bh, bx + 28, horizonY);
    burjGrad.addColorStop(0, '#7DD3FC');
    burjGrad.addColorStop(0.35, '#1E3A5F');
    burjGrad.addColorStop(1, '#111630');
    ctx.fillStyle = burjGrad;
    const tiers = [
      { w: 56, y0: 0, y1: 0.24 },
      { w: 40, y0: 0.24, y1: 0.46 },
      { w: 25, y0: 0.46, y1: 0.68 },
      { w: 13, y0: 0.68, y1: 0.85 },
      { w: 4.5, y0: 0.85, y1: 1.0 },
    ];
    for (const tier of tiers) {
      const yBot = horizonY - tier.y0 * bh + 8;
      const yTop = horizonY - tier.y1 * bh;
      ctx.fillRect(bx - tier.w * 0.5, yTop, tier.w, yBot - yTop);
      ctx.fillStyle = 'rgba(253, 224, 71, 0.78)';
      ctx.fillRect(bx - tier.w * 0.5 - 1, yTop, tier.w + 2, 2);
      ctx.fillStyle = burjGrad;
    }
    // Pulsing aviation beacon at Burj Khalifa pinnacle
    const beaconPulse = 0.55 + 0.45 * Math.sin(elapsed * 7);
    const beaconGrad = ctx.createRadialGradient(bx, horizonY - bh, 1, bx, horizonY - bh, 24);
    beaconGrad.addColorStop(0, `rgba(255, 255, 255, ${beaconPulse})`);
    beaconGrad.addColorStop(0.4, `rgba(56, 189, 248, ${beaconPulse * 0.72})`);
    beaconGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = beaconGrad;
    ctx.beginPath();
    ctx.arc(bx, horizonY - bh, 24, 0, Math.PI * 2);
    ctx.fill();

    // Museum of the Future glowing torus landmark
    const mx = width * 0.61 + shift * 0.66;
    const my = horizonY - height * 0.068;
    const mr = Math.min(width, height) * 0.052;
    ctx.strokeStyle = '#93C5FD';
    ctx.lineWidth = Math.max(6, mr * 0.34);
    ctx.beginPath();
    ctx.ellipse(mx, my, mr * 1.15, mr * 0.78, -0.22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(mx, my, mr * 1.15, mr * 0.78, -0.22, 0, Math.PI * 2);
    ctx.stroke();
  } else if (biome.id === 'kurdistan') {
    // Shimmering Silver Zagros Waterfall + Historic Stone Arched Viaduct
    const wx = width * 0.23 + shift * 0.7;
    const wTop = horizonY - height * 0.17;
    const wH = height * 0.18;
    const fallGrad = ctx.createLinearGradient(wx, wTop, wx, horizonY + 8);
    fallGrad.addColorStop(0, 'rgba(224, 242, 254, 0.94)');
    fallGrad.addColorStop(0.65, 'rgba(125, 211, 252, 0.78)');
    fallGrad.addColorStop(1, 'rgba(240, 249, 255, 0.2)');
    ctx.fillStyle = fallGrad;
    ctx.beginPath();
    ctx.moveTo(wx - 7, wTop);
    ctx.lineTo(wx + 9, wTop);
    ctx.lineTo(wx + 16, horizonY + 6);
    ctx.lineTo(wx - 13, horizonY + 6);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 2;
    for (let s = 0; s < 4; s++) {
      const sy = wTop + ((elapsed * 58 + s * 22) % Math.max(20, wH - 12));
      ctx.beginPath();
      ctx.moveTo(wx - 5 + s * 3.5, sy);
      ctx.lineTo(wx - 4 + s * 3.5, sy + 14);
      ctx.stroke();
    }
    const mist = ctx.createRadialGradient(wx + 2, horizonY + 4, 2, wx + 2, horizonY + 4, 34);
    mist.addColorStop(0, 'rgba(240, 249, 255, 0.78)');
    mist.addColorStop(1, 'rgba(240, 249, 255, 0)');
    ctx.fillStyle = mist;
    ctx.beginPath();
    ctx.arc(wx + 2, horizonY + 4, 34, 0, Math.PI * 2);
    ctx.fill();

    // Historic arched stone mountain viaduct on right hillside
    const vx = width * 0.67 + shift * 0.7;
    const vw = width * 0.22;
    const vh = Math.max(24, height * 0.068);
    ctx.fillStyle = '#57534E';
    ctx.fillRect(vx, horizonY - vh, vw, vh + 6);
    ctx.fillStyle = '#A8A29E';
    ctx.fillRect(vx, horizonY - vh, vw, 4);
    ctx.fillStyle = biome.nearRidge;
    const arches = 5;
    for (let a = 0; a < arches; a++) {
      const ax = vx + (a + 0.5) * (vw / arches);
      const ar = (vw / arches) * 0.34;
      ctx.beginPath();
      ctx.arc(ax, horizonY - vh * 0.28, ar, Math.PI, 0);
      ctx.lineTo(ax + ar, horizonY + 6);
      ctx.lineTo(ax - ar, horizonY + 6);
      ctx.closePath();
      ctx.fill();
    }
  } else if (biome.id === 'desert') {
    // Monument Valley Flat-Topped Sandstone Buttes & Iconic Natural Rock Arch
    const buttes = [
      { u: 0.16, w: 0.14, h: 0.19 },
      { u: 0.82, w: 0.16, h: 0.21 },
    ];
    for (const b of buttes) {
      const bx = width * b.u + shift * 0.65;
      const bw = width * b.w;
      const bh = height * b.h;
      const grad = ctx.createLinearGradient(bx - bw * 0.5, horizonY - bh, bx + bw * 0.5, horizonY);
      grad.addColorStop(0, '#EA9055');
      grad.addColorStop(0.5, '#A8482F');
      grad.addColorStop(1, '#58211B');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(bx - bw * 0.55, horizonY + 8);
      ctx.lineTo(bx - bw * 0.36, horizonY - bh * 0.52);
      ctx.lineTo(bx - bw * 0.28, horizonY - bh);
      ctx.lineTo(bx + bw * 0.24, horizonY - bh);
      ctx.lineTo(bx + bw * 0.32, horizonY - bh * 0.48);
      ctx.lineTo(bx + bw * 0.56, horizonY + 8);
      ctx.closePath();
      ctx.fill();
    }
    const ax = width * 0.31 + shift * 0.78;
    const aw = width * 0.085;
    const ah = height * 0.11;
    ctx.strokeStyle = '#9C3E2A';
    ctx.lineWidth = Math.max(9, aw * 0.24);
    ctx.beginPath();
    ctx.arc(ax, horizonY + 4, aw * 0.55, Math.PI, 0);
    ctx.stroke();
    ctx.strokeStyle = '#FDBA74';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(ax, horizonY + 4, aw * 0.55 + ah * 0.08, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (biome.id === 'snow') {
    // Warm Glowing Alpine Wooden Chalets nestled beneath the glacial peaks
    const chalets = [
      { u: 0.20, s: 1.0 },
      { u: 0.80, s: 1.12 },
    ];
    for (const ch of chalets) {
      const cx = width * ch.u + shift * 0.78;
      const cw = 36 * ch.s;
      const chH = 24 * ch.s;
      ctx.fillStyle = '#3F271E';
      ctx.fillRect(cx - cw * 0.5, horizonY - chH, cw, chH + 4);
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.moveTo(cx - cw * 0.72, horizonY - chH + 2);
      ctx.lineTo(cx, horizonY - chH - 18 * ch.s);
      ctx.lineTo(cx + cw * 0.72, horizonY - chH + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(cx - cw * 0.28, horizonY - chH * 0.65, cw * 0.2, chH * 0.34);
      ctx.fillRect(cx + cw * 0.08, horizonY - chH * 0.65, cw * 0.2, chH * 0.34);
      const glow = ctx.createRadialGradient(cx, horizonY - chH * 0.45, 2, cx, horizonY - chH * 0.45, 30 * ch.s);
      glow.addColorStop(0, 'rgba(253, 224, 71, 0.36)');
      glow.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, horizonY - chH * 0.45, 30 * ch.s, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (biome.id === 'cairo') {
    // Three Great Pyramids of Giza & Great Sphinx flanking the golden Egyptian sunset
    const pyramids = [
      { u: 0.17, w: 0.2, h: 0.21 },
      { u: 0.34, w: 0.26, h: 0.29 },
      { u: 0.78, w: 0.25, h: 0.27 },
    ];
    for (const p of pyramids) {
      const px = width * p.u + shift * 0.58;
      const pw = width * p.w;
      const ph = height * p.h;
      ctx.fillStyle = '#6B331C';
      ctx.beginPath();
      ctx.moveTo(px, horizonY - ph);
      ctx.lineTo(px - pw * 0.52, horizonY + 8);
      ctx.lineTo(px + pw * 0.08, horizonY + 8);
      ctx.closePath();
      ctx.fill();

      const litGrad = ctx.createLinearGradient(px, horizonY - ph, px + pw * 0.52, horizonY + 8);
      litGrad.addColorStop(0, '#FDE68A');
      litGrad.addColorStop(0.5, '#D98236');
      litGrad.addColorStop(1, '#8A431E');
      ctx.fillStyle = litGrad;
      ctx.beginPath();
      ctx.moveTo(px, horizonY - ph);
      ctx.lineTo(px + pw * 0.08, horizonY + 8);
      ctx.lineTo(px + pw * 0.54, horizonY + 8);
      ctx.closePath();
      ctx.fill();
    }
    // Sphinx silhouette on right plateau
    const sx = width * 0.64 + shift * 0.72;
    ctx.fillStyle = '#4B2416';
    ctx.beginPath();
    ctx.moveTo(sx - 34, horizonY + 6);
    ctx.lineTo(sx - 28, horizonY - 12);
    ctx.lineTo(sx - 6, horizonY - 16);
    ctx.lineTo(sx + 6, horizonY - 34);
    ctx.lineTo(sx + 20, horizonY - 34);
    ctx.lineTo(sx + 24, horizonY - 18);
    ctx.lineTo(sx + 38, horizonY - 8);
    ctx.lineTo(sx + 40, horizonY + 6);
    ctx.closePath();
    ctx.fill();
  } else if (biome.id === 'volcano') {
    // Twin Erupting Volcanic Caldera Cones with glowing molten rivers & smoke glow
    const pulse = 0.68 + 0.32 * Math.sin(elapsed * 3.4);
    const volcanoes = [
      { u: 0.22, w: 0.34, h: 0.33 },
      { u: 0.78, w: 0.38, h: 0.36 },
    ];
    for (const v of volcanoes) {
      const vx = width * v.u + shift * 0.55;
      const vw = width * v.w;
      const vh = height * v.h;
      const glow = ctx.createRadialGradient(vx, horizonY - vh, 6, vx, horizonY - vh, vw * 0.42);
      glow.addColorStop(0, `rgba(254, 215, 170, ${(0.55 * pulse).toFixed(3)})`);
      glow.addColorStop(0.45, `rgba(249, 115, 22, ${(0.34 * pulse).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(vx, horizonY - vh, vw * 0.42, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#240E11';
      ctx.beginPath();
      ctx.moveTo(vx - vw * 0.54, horizonY + 10);
      ctx.lineTo(vx - vw * 0.14, horizonY - vh);
      ctx.lineTo(vx, horizonY - vh + 10);
      ctx.lineTo(vx + vw * 0.14, horizonY - vh);
      ctx.lineTo(vx + vw * 0.54, horizonY + 10);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = `rgba(251, 146, 60, ${(0.85 * pulse).toFixed(3)})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(vx - 3, horizonY - vh + 9);
      ctx.quadraticCurveTo(vx - vw * 0.1, horizonY - vh * 0.48, vx - vw * 0.18, horizonY + 6);
      ctx.moveTo(vx + 4, horizonY - vh + 9);
      ctx.quadraticCurveTo(vx + vw * 0.12, horizonY - vh * 0.42, vx + vw * 0.16, horizonY + 6);
      ctx.stroke();
    }
  } else if (biome.id === 'tokyo') {
    // Snow-capped Mount Fuji + Illuminated Crimson Tokyo Tower + Cyber-Neon Skyline
    const fx = width * 0.5 + shift * 0.36;
    const fw = width * 0.42;
    const fh = height * 0.34;
    ctx.fillStyle = '#191B44';
    ctx.beginPath();
    ctx.moveTo(fx - fw * 0.55, horizonY + 10);
    ctx.quadraticCurveTo(fx - fw * 0.2, horizonY - fh * 0.45, fx - 24, horizonY - fh);
    ctx.lineTo(fx + 24, horizonY - fh);
    ctx.quadraticCurveTo(fx + fw * 0.2, horizonY - fh * 0.45, fx + fw * 0.55, horizonY + 10);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(248, 244, 255, 0.88)';
    ctx.beginPath();
    ctx.moveTo(fx - 24, horizonY - fh);
    ctx.lineTo(fx + 24, horizonY - fh);
    ctx.lineTo(fx + 56, horizonY - fh * 0.62);
    ctx.lineTo(fx + 20, horizonY - fh * 0.68);
    ctx.lineTo(fx, horizonY - fh * 0.58);
    ctx.lineTo(fx - 26, horizonY - fh * 0.68);
    ctx.lineTo(fx - 56, horizonY - fh * 0.62);
    ctx.closePath();
    ctx.fill();

    // Neon Tokyo Skyscrapers flanking the valley
    const neonTowers = [
      { u: 0.1, w: 0.044, h: 0.26, accent: '#F43F5E' },
      { u: 0.18, w: 0.05, h: 0.32, accent: '#38BDF8' },
      { u: 0.27, w: 0.04, h: 0.22, accent: '#A855F7' },
      { u: 0.74, w: 0.046, h: 0.28, accent: '#38BDF8' },
      { u: 0.83, w: 0.052, h: 0.33, accent: '#EC4899' },
      { u: 0.91, w: 0.042, h: 0.24, accent: '#FBBF24' },
    ];
    for (const t of neonTowers) {
      const tw = width * t.w;
      const th = height * t.h;
      const tx = width * t.u + shift * 0.65 - tw * 0.5;
      ctx.fillStyle = '#0F152D';
      ctx.fillRect(tx, horizonY - th, tw, th + 10);
      ctx.fillStyle = t.accent;
      ctx.fillRect(tx + 3, horizonY - th - 3, tw - 6, 3);
      ctx.globalAlpha = 0.42;
      for (let r = 1; r < 10; r++) {
        ctx.fillRect(tx + 6, horizonY - th + (r / 10) * (th - 12), tw - 12, 2);
      }
      ctx.globalAlpha = 1;
    }

    // Illuminated Red & White Tokyo Tower on left-center skyline
    const kx = width * 0.35 + shift * 0.58;
    const kh = height * 0.37;
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(kx - 28, horizonY + 8);
    ctx.quadraticCurveTo(kx - 10, horizonY - kh * 0.45, kx - 2, horizonY - kh);
    ctx.moveTo(kx + 28, horizonY + 8);
    ctx.quadraticCurveTo(kx + 10, horizonY - kh * 0.45, kx + 2, horizonY - kh);
    ctx.stroke();
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(kx - 15, horizonY - kh * 0.46, 30, 6);
    ctx.fillRect(kx - 8, horizonY - kh * 0.72, 16, 5);
  } else if (biome.id === 'highlands' || biome.id === 'forest') {
    ctx.strokeStyle = biome.id === 'forest' ? 'rgba(226, 240, 244, 0.55)' : 'rgba(30, 58, 76, 0.62)';
    ctx.lineWidth = 1.8;
    for (let b = 0; b < 5; b++) {
      const bx = width * (0.28 + b * 0.09) + Math.sin(elapsed * 0.9 + b) * 24 + shift * 0.4;
      const by = horizonY * (0.42 + (b % 3) * 0.11) + Math.cos(elapsed * 1.4 + b) * 6;
      const wing = Math.sin(elapsed * 7 + b * 1.8) * 4;
      ctx.beginPath();
      ctx.moveTo(bx - 8, by + wing);
      ctx.quadraticCurveTo(bx - 3, by - 4, bx, by);
      ctx.quadraticCurveTo(bx + 3, by - 4, bx + 8, by + wing);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/**
 * Draws lush valley terrain, Tigris River / Dubai marina glow, and grounded sculpted roadside hills
 * (capped cleanly below the horizon so they frame the mountain pass instead of obscuring the sky).
 */
function drawValleyAndRoadsideTerrain(
  ctx: CanvasRenderingContext2D,
  biome: BiomeConfig,
  cam: VictoryCameraPose,
  width: number,
  height: number,
  horizonY: number,
  travelZ: number,
  anchorZ: number,
  quality: GraphicsQuality
): void {
  // Base atmospheric valley plane
  const valleyGrad = ctx.createLinearGradient(0, horizonY, 0, height + 80);
  if (biome.id === 'dubai' || biome.id === 'tokyo') {
    valleyGrad.addColorStop(0, biome.id === 'tokyo' ? '#43205C' : '#593A5C');
    valleyGrad.addColorStop(0.18, biome.id === 'tokyo' ? '#1A1A3D' : '#2C2A4A');
    valleyGrad.addColorStop(0.6, biome.id === 'tokyo' ? '#11162E' : '#1E2538');
    valleyGrad.addColorStop(1, '#080C18');
  } else if (biome.id === 'volcano') {
    valleyGrad.addColorStop(0, '#9E3318');
    valleyGrad.addColorStop(0.22, '#3D191B');
    valleyGrad.addColorStop(0.6, '#231619');
    valleyGrad.addColorStop(1, '#100B0E');
  } else {
    valleyGrad.addColorStop(0, biome.fogColor);
    valleyGrad.addColorStop(0.16, biome.grassShadow);
    valleyGrad.addColorStop(0.55, biome.grassTop);
    valleyGrad.addColorStop(1, biome.dirtDeep);
  }
  ctx.fillStyle = valleyGrad;
  ctx.fillRect(-100, horizonY - 2, width + 200, height - horizonY + 110);

  // Baghdad special: Shimmering Golden Tigris River winding alongside the right valley!
  if (biome.id === 'baghdad') {
    const riverGrad = ctx.createLinearGradient(width * 0.58, horizonY, width, height);
    riverGrad.addColorStop(0, '#FEF08A');
    riverGrad.addColorStop(0.32, '#F59E0B');
    riverGrad.addColorStop(0.75, '#92400E');
    riverGrad.addColorStop(1, '#451A03');
    ctx.fillStyle = riverGrad;
    ctx.beginPath();
    const pFar = projectWorldPoint(relativeRoadX(22, travelZ, anchorZ) + 4.4, relativeRoadY(22, travelZ, anchorZ) - 0.12, 22, cam, width, height, horizonY);
    const pMid = projectWorldPoint(relativeRoadX(7.5, travelZ, anchorZ) + 5.8, relativeRoadY(7.5, travelZ, anchorZ) - 0.2, 7.5, cam, width, height, horizonY);
    const pNear = projectWorldPoint(relativeRoadX(1.6, travelZ, anchorZ) + 7.6, relativeRoadY(1.6, travelZ, anchorZ) - 0.25, 1.6, cam, width, height, horizonY);
    ctx.moveTo(pFar.x, Math.max(horizonY + 2, pFar.y));
    ctx.quadraticCurveTo(pMid.x, pMid.y, pNear.x, pNear.y);
    ctx.lineTo(width + 120, height + 60);
    ctx.lineTo(width + 120, horizonY + 2);
    ctx.closePath();
    ctx.fill();

    // Sun glint ripples across the Tigris
    ctx.strokeStyle = 'rgba(255, 251, 235, 0.55)';
    ctx.lineWidth = 1.6;
    for (let r = 0; r < 6; r++) {
      const rz = 3 + r * 2.5;
      const rp = projectWorldPoint(relativeRoadX(rz, travelZ, anchorZ) + 6.4, relativeRoadY(rz, travelZ, anchorZ) - 0.18, rz, cam, width, height, horizonY);
      const rw = Math.max(10, rp.scale * 0.06);
      ctx.beginPath();
      ctx.moveTo(rp.x, rp.y);
      ctx.lineTo(rp.x + rw, rp.y);
      ctx.stroke();
    }
  }

  // Grounded, sculpted roadside embankments & terrain contours (never blocking sky above horizon!)
  const wallSteps = quality === 'low' ? 14 : 22;
  const zMin = 0.65;
  const zMax = 24.0;

  for (const side of [-1, 1]) {
    if (biome.id === 'baghdad' && side === 1) continue; // Keep Tigris River open on Baghdad's right flank

    const outerPts: Array<{ x: number; y: number }> = [];
    const innerPts: Array<{ x: number; y: number }> = [];

    for (let i = 0; i <= wallSteps; i++) {
      const t = i / wallSteps;
      const z = zMax * Math.pow(zMin / zMax, t);
      const rc = relativeRoadX(z, travelZ, anchorZ);
      const re = relativeRoadY(z, travelZ, anchorZ);
      const worldZ = z + travelZ;

      // Grounded sculpted slope height (max 0.55 units so mountains & landmarks shine above!)
      const slopeH =
        biome.id === 'dubai' || biome.id === 'tokyo'
          ? 0.14 + Math.abs(Math.sin(worldZ * 0.18)) * 0.1
          : biome.id === 'desert' || biome.id === 'cairo'
            ? 0.32 + Math.abs(Math.sin(worldZ * 0.22 + side)) * 0.36
            : 0.38 + Math.abs(Math.sin(worldZ * 0.24 + side * 1.3)) * 0.44;

      const inner = projectWorldPoint(rc + side * 2.52, re - 0.02, z, cam, width, height, horizonY);
      const outer = projectWorldPoint(rc + side * 7.4, re + slopeH, z, cam, width, height, horizonY);
      innerPts.push(inner);
      outerPts.push({ x: outer.x, y: Math.max(horizonY + 4, outer.y) });
    }

    const slopeGrad = ctx.createLinearGradient(0, horizonY, 0, height);
    if (biome.id === 'desert' || biome.id === 'baghdad' || biome.id === 'cairo') {
      slopeGrad.addColorStop(0, side < 0 ? '#E3A152' : '#B56734');
      slopeGrad.addColorStop(1, side < 0 ? '#6E381B' : '#451E10');
    } else if (biome.id === 'snow') {
      slopeGrad.addColorStop(0, side < 0 ? '#DCEBF7' : '#8BA9C7');
      slopeGrad.addColorStop(1, side < 0 ? '#4B6985' : '#2C4259');
    } else if (biome.id === 'dubai' || biome.id === 'tokyo') {
      slopeGrad.addColorStop(0, biome.id === 'tokyo' ? '#2B234E' : '#363C66');
      slopeGrad.addColorStop(1, biome.id === 'tokyo' ? '#0C1022' : '#141B2E');
    } else if (biome.id === 'volcano') {
      slopeGrad.addColorStop(0, '#4B211B');
      slopeGrad.addColorStop(0.45, '#2A1D21');
      slopeGrad.addColorStop(1, '#120C0F');
    } else {
      slopeGrad.addColorStop(0, side < 0 ? biome.grassHighlight : biome.grassShadow);
      slopeGrad.addColorStop(0.55, biome.grassTop);
      slopeGrad.addColorStop(1, biome.dirtDeep);
    }

    ctx.fillStyle = slopeGrad;
    ctx.beginPath();
    ctx.moveTo(innerPts[0].x, innerPts[0].y);
    for (let i = 1; i < innerPts.length; i++) ctx.lineTo(innerPts[i].x, innerPts[i].y);
    ctx.lineTo(side < 0 ? -120 : width + 120, height + 80);
    ctx.lineTo(side < 0 ? -120 : width + 120, outerPts[0].y);
    for (let i = outerPts.length - 1; i >= 0; i--) ctx.lineTo(outerPts[i].x, outerPts[i].y);
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * Draws rich biome-matched roadside 3D props (curved LED streetlamps, swaying date palms, snow evergreens).
 */
function drawBiomeRoadsideProp(
  ctx: CanvasRenderingContext2D,
  biome: BiomeConfig,
  x: number,
  y: number,
  scale: number,
  side: number,
  index: number,
  elapsed: number
): void {
  const s = scale * 0.0112;
  if (s < 0.09 || s > 4.2) return;

  ctx.save();
  ctx.translate(x, y);

  if (biome.id === 'dubai' || biome.id === 'tokyo') {
    const h = 110 * s;
    const arm = -side * 32 * s;
    ctx.strokeStyle = biome.id === 'tokyo' ? '#475569' : '#94A3B8';
    ctx.lineWidth = Math.max(1.5, 4.2 * s);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -h);
    ctx.quadraticCurveTo(0, -h - 14 * s, arm, -h - 6 * s);
    ctx.stroke();

    const lx = arm;
    const ly = -h - 6 * s;
    const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, 26 * s);
    glow.addColorStop(0, 'rgba(240, 249, 255, 0.96)');
    glow.addColorStop(
      0.35,
      biome.id === 'tokyo'
        ? index % 2 === 0
          ? 'rgba(244, 63, 94, 0.65)'
          : 'rgba(56, 189, 248, 0.65)'
        : index % 2 === 0
          ? 'rgba(56, 189, 248, 0.56)'
          : 'rgba(251, 191, 36, 0.56)'
    );
    glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lx, ly, 26 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (biome.id === 'volcano') {
    const h = 44 * s;
    const w = 36 * s;
    const glow = ctx.createRadialGradient(0, -h * 0.8, 1, 0, -h * 0.8, 30 * s);
    glow.addColorStop(0, 'rgba(254, 240, 138, 0.82)');
    glow.addColorStop(0.5, 'rgba(249, 115, 22, 0.45)');
    glow.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -h * 0.8, 30 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#24181B';
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, 0);
    ctx.lineTo(-w * 0.2, -h);
    ctx.lineTo(w * 0.2, -h);
    ctx.lineTo(w * 0.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FB923C';
    ctx.beginPath();
    ctx.ellipse(0, -h + 2 * s, w * 0.16, 3.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (biome.id === 'baghdad' || biome.id === 'desert' || biome.id === 'cairo') {
    const h = 90 * s;
    const sway = Math.sin(elapsed * 2.2 + index) * 4 * s;
    const curve = side * 12 * s + sway;
    ctx.strokeStyle = '#5C3A21';
    ctx.lineWidth = Math.max(2, 8.2 * s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(curve * 0.4, -h * 0.55, curve, -h);
    ctx.stroke();

    const topX = curve;
    const topY = -h;
    ctx.strokeStyle = biome.id === 'baghdad' ? '#2D5A27' : '#3F6212';
    ctx.lineWidth = Math.max(1.4, 3.6 * s);
    for (let f = 0; f < 7; f++) {
      const ang = -Math.PI + (f / 6) * Math.PI * 1.15 - 0.1 + sway * 0.008;
      const len = (30 + (f % 2) * 10) * s;
      const fx = topX + Math.cos(ang) * len;
      const fy = topY + Math.sin(ang) * len * 0.72 + 12 * s;
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.quadraticCurveTo(topX + Math.cos(ang) * len * 0.55, topY + Math.sin(ang) * len * 0.45 - 8 * s, fx, fy);
      ctx.stroke();
    }

    if (biome.id === 'baghdad' && index % 2 === 0) {
      const lx = -side * 14 * s;
      const ly = -h * 0.46;
      const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, 18 * s);
      lg.addColorStop(0, '#FEF08A');
      lg.addColorStop(0.5, 'rgba(249, 115, 22, 0.55)');
      lg.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lx, ly, 18 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const h = 94 * s;
    const w = 42 * s;
    ctx.fillStyle = '#3B2316';
    ctx.fillRect(-3.8 * s, -h * 0.24, 7.6 * s, h * 0.26);

    const tiers = 3;
    const hasSnow = biome.id === 'snow' || (biome.id === 'kurdistan' && index % 3 === 0);
    for (let t = 0; t < tiers; t++) {
      const tierY = -h * (0.2 + t * 0.25);
      const tierTop = tierY - h * (0.36 - t * 0.04);
      const halfW = w * (0.58 - t * 0.14);

      ctx.fillStyle = biome.treeNear;
      ctx.beginPath();
      ctx.moveTo(0, tierTop);
      ctx.lineTo(-halfW, tierY);
      ctx.lineTo(halfW, tierY);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = biome.grassShadow;
      ctx.beginPath();
      ctx.moveTo(0, tierTop);
      ctx.lineTo(0, tierY);
      ctx.lineTo(halfW, tierY);
      ctx.closePath();
      ctx.fill();

      if (hasSnow) {
        ctx.fillStyle = 'rgba(241, 248, 255, 0.9)';
        ctx.beginPath();
        ctx.moveTo(0, tierTop);
        ctx.lineTo(-halfW * 0.56, lerp(tierTop, tierY, 0.48));
        ctx.lineTo(halfW * 0.56, lerp(tierTop, tierY, 0.48));
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

/**
 * Draws a sleek, monumental 3D Overhead Checkered Victory Gantry Arch with sweeping stadium spotlights!
 * Positioned wide outside the guardrails so pillars never cut across the hero car.
 */
function drawVictoryGantryArch(
  ctx: CanvasRenderingContext2D,
  biome: BiomeConfig,
  z: number,
  travelZ: number,
  anchorZ: number,
  cam: VictoryCameraPose,
  width: number,
  height: number,
  horizonY: number,
  elapsed: number,
  isFinishArch: boolean
): void {
  if (z < 1.15 || z > 22) return;
  const rc = relativeRoadX(z, travelZ, anchorZ);
  const re = relativeRoadY(z, travelZ, anchorZ);
  const halfSpan = 2.88; // Wide outside guardrails so pillars frame the highway heroically!
  const archH = 2.85;

  const bl = projectWorldPoint(rc - halfSpan, re, z, cam, width, height, horizonY);
  const br = projectWorldPoint(rc + halfSpan, re, z, cam, width, height, horizonY);
  const tl = projectWorldPoint(rc - halfSpan, re + archH, z, cam, width, height, horizonY);
  const tr = projectWorldPoint(rc + halfSpan, re + archH, z, cam, width, height, horizonY);
  const boardBotL = projectWorldPoint(rc - halfSpan, re + archH - 0.62, z, cam, width, height, horizonY);
  const boardBotR = projectWorldPoint(rc + halfSpan, re + archH - 0.62, z, cam, width, height, horizonY);

  const postW = Math.max(2.5, Math.min(28, (br.x - bl.x) * 0.036));

  ctx.save();
  // Smooth near-fade when zooming right over the camera lens
  ctx.globalAlpha = smoothstep(1.15, 1.85, z);

  // Volumetric sweeping stadium spotlights mounted on the victory arch!
  if (isFinishArch) {
    for (const side of [-1, 1]) {
      const origin = side < 0 ? tl : tr;
      const sweepAng = -Math.PI * 0.5 + side * 0.38 + Math.sin(elapsed * 2.8 + side) * 0.32;
      const beamLen = Math.min(width, height) * 0.72;
      const grad = ctx.createLinearGradient(
        origin.x,
        origin.y,
        origin.x + Math.cos(sweepAng) * beamLen,
        origin.y + Math.sin(sweepAng) * beamLen
      );
      grad.addColorStop(0, 'rgba(254, 240, 138, 0.32)');
      grad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(origin.x, origin.y);
      ctx.lineTo(origin.x + Math.cos(sweepAng - 0.13) * beamLen, origin.y + Math.sin(sweepAng - 0.13) * beamLen);
      ctx.lineTo(origin.x + Math.cos(sweepAng + 0.13) * beamLen, origin.y + Math.sin(sweepAng + 0.13) * beamLen);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Sleek steel truss pillars
  ctx.fillStyle = '#0F172A';
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = Math.max(1, postW * 0.22);
  for (const [b, t] of [
    [bl, tl],
    [br, tr],
  ]) {
    ctx.beginPath();
    ctx.moveTo(b.x - postW * 0.5, b.y);
    ctx.lineTo(t.x - postW * 0.42, t.y);
    ctx.lineTo(t.x + postW * 0.42, t.y);
    ctx.lineTo(b.x + postW * 0.5, b.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Overhead gantry banner board
  ctx.fillStyle = '#090F1E';
  ctx.strokeStyle = isFinishArch ? '#FACC15' : biome.accentHex;
  ctx.lineWidth = Math.max(1.5, postW * 0.26);
  ctx.beginPath();
  ctx.moveTo(tl.x - postW * 0.5, tl.y);
  ctx.lineTo(tr.x + postW * 0.5, tr.y);
  ctx.lineTo(boardBotR.x + postW * 0.5, boardBotR.y);
  ctx.lineTo(boardBotL.x - postW * 0.5, boardBotL.y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Checkered racing trim along top edge of arch
  const checks = 14;
  for (let c = 0; c < checks; c++) {
    const u0 = c / checks;
    const u1 = (c + 1) / checks;
    const x0 = lerp(tl.x, tr.x, u0);
    const x1 = lerp(tl.x, tr.x, u1);
    const yTop0 = lerp(tl.y, tr.y, u0);
    const yTop1 = lerp(tl.y, tr.y, u1);
    const yMid0 = lerp(tl.y, boardBotL.y, 0.22);
    const yMid1 = lerp(tr.y, boardBotR.y, 0.22);
    ctx.fillStyle = c % 2 === 0 ? '#F8FAFC' : '#111827';
    ctx.beginPath();
    ctx.moveTo(x0, yTop0);
    ctx.lineTo(x1, yTop1);
    ctx.lineTo(x1, yMid1);
    ctx.lineTo(x0, yMid0);
    ctx.closePath();
    ctx.fill();
  }

  // Crisp RTL Arabic banner text on arch
  const spanPx = Math.hypot(tr.x - tl.x, tr.y - tl.y);
  if (spanPx > 95) {
    const midX = (tl.x + tr.x + boardBotL.x + boardBotR.x) * 0.25;
    const midY = (tl.y + tr.y + boardBotL.y + boardBotR.y) * 0.25 + spanPx * 0.012;
    const fontSize = Math.max(10, Math.min(32, spanPx * 0.068));
    if ('direction' in ctx) ctx.direction = 'rtl';
    ctx.fillStyle = '#FEF08A';
    ctx.font = `900 ${Math.round(fontSize)}px "Cairo", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isFinishArch ? 'خط النهاية • فوز!' : biome.name, midX, midY);
  }

  // Sparkling gold/cyan LED strobe beacons on arch corners
  for (const pt of [tl, tr]) {
    const strobe = 0.6 + 0.4 * Math.sin(elapsed * 14 + pt.x);
    const r = Math.max(4, postW * 1.45);
    const g = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, r);
    g.addColorStop(0, `rgba(255, 255, 255, ${strobe})`);
    g.addColorStop(0.45, isFinishArch ? `rgba(250, 204, 21, ${strobe * 0.85})` : `rgba(56, 189, 248, ${strobe * 0.8})`);
    g.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draws the Heroic 3/4 Perspective Player Vehicle with dynamic drift-yaw parallax, volumetric headlight cones,
 * glowing crimson tail-light reflections, billowing drift tire smoke, twin nitro afterburners & archetype details.
 */
function drawHeroVehicle3D(
  ctx: CanvasRenderingContext2D,
  cfg: VehicleConfig,
  gadget: GadgetId,
  cx: number,
  groundY: number,
  scale: number,
  cam: VictoryCameraPose,
  elapsed: number,
  biome: BiomeConfig,
  quality: GraphicsQuality
): void {
  const viewAngle = cam.driftYaw - cam.orbitX * 0.36;
  const sideShift = viewAngle * 26;

  ctx.save();
  ctx.translate(cx, groundY);
  const suspensionBob = Math.sin(elapsed * 24) * 1.5 * scale;
  const bodyRoll = -cam.driftYaw * 0.14;
  ctx.translate(0, suspensionBob);
  ctx.scale(scale, scale);

  const isMonster = cfg.id === 'monster' || cfg.id === 'desert_beast';
  const isRocket = cfg.id === 'peak_rocket';
  const isRally = cfg.id === 'rally';
  const bodyW = isMonster ? 124 : isRocket ? 122 : 112;
  const bodyH = isMonster ? 44 : isRocket ? 29 : 36;
  const tireW = isMonster ? 33 : 24;
  const tireH = isMonster ? 41 : 28;
  const clearance = isMonster ? 22 : 11;

  // 1. Long Volumetric Headlight Cones sweeping across the highway ahead!
  const showHeadlights = biome.headlightsOn || biome.id === 'baghdad' || biome.id === 'desert' || quality !== 'low';
  if (showHeadlights) {
    ctx.save();
    for (const side of [-1, 1]) {
      const hx = side * bodyW * 0.34 + sideShift * 0.85;
      const hy = -clearance - bodyH * 0.45;
      const farX = hx + side * 44 + sideShift * 3.0;
      const farY = hy - 148;
      const coneGrad = ctx.createLinearGradient(hx, hy, farX, farY);
      const strength = biome.headlightsOn ? 0.38 : 0.2;
      coneGrad.addColorStop(0, `rgba(255, 248, 214, ${strength})`);
      coneGrad.addColorStop(0.55, `rgba(254, 240, 138, ${strength * 0.45})`);
      coneGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(hx - 6, hy);
      ctx.lineTo(hx + 6, hy);
      ctx.lineTo(farX + 36, farY);
      ctx.lineTo(farX - 24, farY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 2. Ground Contact Shadow + Crimson Tail-Light Road Reflection Pool
  ctx.fillStyle = 'rgba(2, 6, 15, 0.58)';
  ctx.beginPath();
  ctx.ellipse(sideShift * 0.15, 4, bodyW * 0.74, 13.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const tailReflect = ctx.createRadialGradient(0, 11, 4, 0, 15, bodyW * 0.68);
  tailReflect.addColorStop(0, 'rgba(239, 68, 68, 0.44)');
  tailReflect.addColorStop(0.55, 'rgba(239, 68, 68, 0.15)');
  tailReflect.addColorStop(1, 'rgba(239, 68, 68, 0)');
  ctx.fillStyle = tailReflect;
  ctx.beginPath();
  ctx.ellipse(0, 15, bodyW * 0.7, 19, 0, 0, Math.PI * 2);
  ctx.fill();

  // 3. Billowing Drift Tire Smoke & Celebratory Road Dust Plumes!
  const driftStrength = Math.min(1, Math.abs(cam.driftYaw) * 2.4 + 0.42);
  const puffCount = quality === 'low' ? 4 : 7;
  for (const side of [-1, 1]) {
    for (let p = 0; p < puffCount; p++) {
      const phase = (elapsed * 2.9 + p / puffCount + (side > 0 ? 0.33 : 0)) % 1;
      const px = side * (bodyW * 0.46) - sideShift * phase * 1.45 + Math.sin(elapsed * 6 + p) * 6;
      const py = 2 + phase * 32 - phase * phase * 15;
      const r = (9 + phase * 24) * (0.68 + driftStrength * 0.52);
      const alpha = (1 - phase) * 0.4 * driftStrength;
      ctx.fillStyle =
        biome.id === 'desert' || biome.id === 'baghdad'
          ? `rgba(245, 208, 152, ${alpha})`
          : biome.id === 'snow'
            ? `rgba(235, 248, 255, ${alpha * 1.15})`
            : `rgba(226, 232, 240, ${alpha})`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4. Visible Front Tire peeking out during 3/4 power-slide yaw!
  if (Math.abs(viewAngle) > 0.08) {
    const frontSide = viewAngle > 0 ? 1 : -1;
    const ftx = frontSide * (bodyW * 0.41) + sideShift * 0.9 - tireW * 0.42;
    const fty = -tireH * 0.88 - 8;
    ctx.fillStyle = '#0D1219';
    ctx.beginPath();
    ctx.roundRect(ftx, fty, tireW * 0.82, tireH * 0.84, 5);
    ctx.fill();
  }

  // 5. Rear Left & Right Wide Off-Road / Racing Tires with spinning treads
  for (const side of [-1, 1]) {
    const tx = side * (bodyW * 0.45) - tireW * 0.5;
    const ty = -tireH;
    ctx.fillStyle = '#111827';
    ctx.strokeStyle = '#030712';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(tx, ty, tireW, tireH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#334155';
    const treadPhase = (elapsed * 44) % 9;
    for (let y = ty + treadPhase; y < ty + tireH - 3; y += 9) {
      ctx.fillRect(tx + 3, y, tireW - 6, 3.2);
    }
    ctx.fillStyle = 'rgba(226, 232, 240, 0.24)';
    ctx.fillRect(tx + (side < 0 ? 2 : tireW - 4.5), ty + 4, 2.5, tireH - 8);
  }

  // 6. Heavy-Duty Suspension Differential & Accent Coilover Shocks
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(-bodyW * 0.38, -tireH * 0.46);
  ctx.lineTo(bodyW * 0.38, -tireH * 0.46);
  ctx.stroke();
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(0, -tireH * 0.46, 9, 0, Math.PI * 2);
  ctx.fill();

  for (const side of [-1, 1]) {
    ctx.strokeStyle = cfg.accentColor;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(side * bodyW * 0.32, -tireH * 0.48);
    ctx.lineTo(side * bodyW * 0.28, -clearance - 12);
    ctx.stroke();
  }

  ctx.save();
  ctx.rotate(bodyRoll);

  // 7. 3/4 Extruded Side Flank
  const chassisBottom = -clearance - 6;
  const chassisTop = chassisBottom - bodyH;
  if (Math.abs(sideShift) > 2.5) {
    const flankSide = sideShift > 0 ? 1 : -1;
    const edgeX = flankSide * bodyW * 0.48;
    ctx.fillStyle = cfg.secondaryColor;
    ctx.strokeStyle = '#070B12';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(edgeX, chassisBottom);
    ctx.lineTo(edgeX + sideShift * 0.72, chassisBottom - 9);
    ctx.lineTo(edgeX + sideShift * 0.65, chassisTop - 3);
    ctx.lineTo(flankSide * bodyW * 0.43, chassisTop + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 8. Sculpted Metallic Rear Chassis Body
  const bodyGrad = ctx.createLinearGradient(0, chassisTop, 0, chassisBottom);
  bodyGrad.addColorStop(0, cfg.primaryColor);
  bodyGrad.addColorStop(0.58, cfg.primaryColor);
  bodyGrad.addColorStop(1, '#0F172A');
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = '#05080F';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-bodyW * 0.5, chassisBottom);
  ctx.lineTo(-bodyW * 0.46, chassisTop + 6);
  ctx.lineTo(-bodyW * 0.34, chassisTop);
  ctx.lineTo(bodyW * 0.34, chassisTop);
  ctx.lineTo(bodyW * 0.46, chassisTop + 6);
  ctx.lineTo(bodyW * 0.5, chassisBottom);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = cfg.secondaryColor;
  ctx.fillRect(-bodyW * 0.13, chassisTop + 2, bodyW * 0.26, bodyH - 4);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(-bodyW * 0.41, chassisTop + 3, bodyW * 0.82, 4.5);

  // 9. 3/4 Cabin Greenhouse + Sunset Sky Glass Reflection
  const roofH = isRocket ? 21 : isMonster ? 30 : 27;
  const roofShift = sideShift * 0.48;
  ctx.fillStyle = '#0B1324';
  ctx.strokeStyle = cfg.accentColor;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-bodyW * 0.35, chassisTop);
  ctx.lineTo(-bodyW * 0.24 + roofShift, chassisTop - roofH);
  ctx.lineTo(bodyW * 0.24 + roofShift, chassisTop - roofH);
  ctx.lineTo(bodyW * 0.35, chassisTop);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const glassGrad = ctx.createLinearGradient(0, chassisTop - roofH, 0, chassisTop);
  glassGrad.addColorStop(0, biome.sunColor);
  glassGrad.addColorStop(1, 'rgba(56, 189, 248, 0.12)');
  ctx.save();
  ctx.globalAlpha = 0.44;
  ctx.fillStyle = glassGrad;
  ctx.beginPath();
  ctx.moveTo(-bodyW * 0.2, chassisTop - 3);
  ctx.lineTo(-bodyW * 0.12 + roofShift * 0.8, chassisTop - roofH + 4);
  ctx.lineTo(bodyW * 0.06 + roofShift * 0.8, chassisTop - roofH + 4);
  ctx.lineTo(-bodyW * 0.04, chassisTop - 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Archetype-Specific Roof & Aero Details
  if (isRocket || isRally || gadget === 'glider') {
    const wingW = isRocket ? bodyW * 0.65 : gadget === 'glider' ? bodyW * 0.6 : bodyW * 0.52;
    const wingY = chassisTop - (isRocket ? 15 : 11);
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(-wingW * 0.52, wingY + 4, 5, 11);
    ctx.fillRect(wingW * 0.52 - 5, wingY + 4, 5, 11);
    ctx.fillStyle = cfg.accentColor;
    ctx.strokeStyle = '#05080F';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-wingW + roofShift * 0.35, wingY, wingW * 2, 7.5, 3);
    ctx.fill();
    ctx.stroke();
  } else if (isMonster) {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-24 + roofShift, chassisTop - roofH - 6, 48, 6);
    ctx.fillStyle = '#FEF08A';
    for (let l = -18; l <= 18; l += 9) {
      ctx.beginPath();
      ctx.arc(l + roofShift, chassisTop - roofH - 3, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (gadget === 'magnet') {
    const pulse = 0.55 + 0.45 * Math.sin(elapsed * 12);
    ctx.strokeStyle = `rgba(56, 189, 248, ${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(roofShift, chassisTop - roofH - 4, 9, Math.PI, 0);
    ctx.stroke();
  }

  // 10. High-Luminance Glowing Crimson LED Tail Lights + Bloom
  for (const side of [-1, 1]) {
    const lx = side * (bodyW * 0.34) - 10;
    const ly = chassisTop + bodyH * 0.34;
    const bloom = ctx.createRadialGradient(lx + 10, ly + 4, 2, lx + 10, ly + 4, 24);
    bloom.addColorStop(0, 'rgba(255, 110, 110, 0.88)');
    bloom.addColorStop(0.5, 'rgba(239, 68, 68, 0.36)');
    bloom.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = bloom;
    ctx.beginPath();
    ctx.arc(lx + 10, ly + 4, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.roundRect(lx, ly, 20, 8.5, 3);
    ctx.fill();
    ctx.fillStyle = '#FFF1F2';
    ctx.fillRect(lx + 3, ly + 2.2, 14, 3.2);
  }

  // 11. Twin Pulsing Nitro / Afterburner Exhaust Plumes!
  const flamePower = (0.74 + Math.sin(elapsed * 38) * 0.24) * (0.7 + cam.speedPulse * 0.55);
  const isBluePlasma = isRocket || gadget === 'nitro';
  for (const side of [-1, 1]) {
    const ex = side * (bodyW * 0.24);
    const ey = chassisBottom - 2;
    const flameLen = (isBluePlasma ? 36 : 26) * flamePower;

    const plumeGrad = ctx.createRadialGradient(ex, ey + 2, 2, ex, ey + flameLen * 0.5, flameLen);
    plumeGrad.addColorStop(0, '#FFFFFF');
    plumeGrad.addColorStop(0.32, isBluePlasma ? 'rgba(56, 189, 248, 0.94)' : 'rgba(251, 191, 36, 0.92)');
    plumeGrad.addColorStop(0.7, isBluePlasma ? 'rgba(99, 102, 241, 0.46)' : 'rgba(249, 115, 22, 0.44)');
    plumeGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = plumeGrad;
    ctx.beginPath();
    ctx.ellipse(ex, ey + flameLen * 0.36, 10.5 * flamePower, flameLen * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stage-accented license tag
  ctx.fillStyle = '#090E1A';
  ctx.beginPath();
  ctx.roundRect(-17, chassisBottom - 16, 34, 11.5, 3);
  ctx.fill();
  ctx.fillStyle = biome.accentHex;
  ctx.font = '900 7.5px "Cairo", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('قمة', 0, chassisBottom - 10);

  ctx.restore();
  ctx.restore();
}

/**
 * Draws multi-stage celebratory fireworks: rising golden rocket -> bright detonation flash -> double-ring willow burst.
 */
function drawCinematicFireworks(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  horizonY: number,
  cam: VictoryCameraPose,
  quality: GraphicsQuality
): void {
  const palette = [
    { core: '#FEF08A', ring: '#F59E0B', tip: '#FFFBEB' },
    { core: '#BAE6FD', ring: '#38BDF8', tip: '#E0F2FE' },
    { core: '#FECDD3', ring: '#F43F5E', tip: '#FFF1F2' },
    { core: '#A7F3D0', ring: '#10B981', tip: '#ECFDF5' },
    { core: '#E9D5FF', ring: '#A855F7', tip: '#FAF5FF' },
  ];

  const launches = [
    { start: 0.04, u: 0.22, v: 0.23, c: 0 },
    { start: 0.16, u: 0.78, v: 0.21, c: 1 },
    { start: 0.30, u: 0.32, v: 0.19, c: 2 },
    { start: 0.44, u: 0.68, v: 0.24, c: 3 },
    { start: 0.58, u: 0.20, v: 0.26, c: 4 },
    { start: 0.70, u: 0.80, v: 0.20, c: 0 },
  ];
  const count = quality === 'low' ? 3 : launches.length;

  for (let i = 0; i < count; i++) {
    const fw = launches[i];
    const localP = (cam.progress - fw.start) / 0.44;
    if (localP <= 0 || localP >= 1) continue;

    const fx = width * fw.u - cam.orbitX * width * 0.045;
    const fy = Math.min(horizonY - 26, height * fw.v);
    const col = palette[fw.c % palette.length];

    if (localP < 0.22) {
      const rp = localP / 0.22;
      const curY = lerp(horizonY + 12, fy, easeOutCubic(rp));
      const tailY = lerp(horizonY + 12, fy, easeOutCubic(Math.max(0, rp - 0.24)));
      const rocketGrad = ctx.createLinearGradient(fx, tailY, fx, curY);
      rocketGrad.addColorStop(0, 'rgba(254, 240, 138, 0)');
      rocketGrad.addColorStop(1, '#FFFBEB');
      ctx.strokeStyle = rocketGrad;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(fx, tailY);
      ctx.lineTo(fx, curY);
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(fx, curY, 3.2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    const bp = (localP - 0.22) / 0.78;
    const fade = Math.pow(1 - bp, 1.3);
    const maxR = Math.min(width, height) * (0.15 + (i % 2) * 0.04);
    const rOuter = easeOutCubic(bp) * maxR;
    const rInner = easeOutCubic(bp) * maxR * 0.54;
    const droop = bp * bp * 30;

    ctx.save();

    if (bp < 0.45) {
      const flashAlpha = (1 - bp / 0.45) * 0.65;
      const flashR = maxR * (0.35 + bp * 0.8);
      const flash = ctx.createRadialGradient(fx, fy, 1, fx, fy, flashR);
      flash.addColorStop(0, `rgba(255, 255, 255, ${flashAlpha})`);
      flash.addColorStop(0.4, col.ring);
      flash.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.globalAlpha = flashAlpha;
      ctx.fillStyle = flash;
      ctx.beginPath();
      ctx.arc(fx, fy, flashR, 0, Math.PI * 2);
      ctx.fill();
    }

    const outerSparks = quality === 'low' ? 14 : 22;
    ctx.globalAlpha = fade;
    ctx.lineCap = 'round';
    for (let s = 0; s < outerSparks; s++) {
      const a = (s / outerSparks) * Math.PI * 2 + i * 0.45;
      const tailFrac = Math.max(0.28, 0.74 - bp * 0.22);
      const sx0 = fx + Math.cos(a) * rOuter * tailFrac;
      const sy0 = fy + Math.sin(a) * rOuter * tailFrac + droop * 0.55;
      const sx1 = fx + Math.cos(a) * rOuter;
      const sy1 = fy + Math.sin(a) * rOuter + droop;

      ctx.strokeStyle = col.ring;
      ctx.lineWidth = 2.4 * (1 - bp * 0.5);
      ctx.beginPath();
      ctx.moveTo(sx0, sy0);
      ctx.lineTo(sx1, sy1);
      ctx.stroke();

      ctx.fillStyle = s % 2 === 0 ? col.tip : col.core;
      ctx.beginPath();
      ctx.arc(sx1, sy1, 2.3 * (1 - bp * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }

    if (quality !== 'low') {
      const innerSparks = 12;
      ctx.fillStyle = col.core;
      for (let s = 0; s < innerSparks; s++) {
        const a = (s / innerSparks) * Math.PI * 2 + 0.26;
        const ix = fx + Math.cos(a) * rInner;
        const iy = fy + Math.sin(a) * rInner + droop * 0.75;
        ctx.beginPath();
        ctx.arc(ix, iy, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }
}

/**
 * Renders the studio-grade 3-Act 3D-Perspective Mountain Highway Victory Cutscene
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

  // High-speed forward travel along the mountain highway for thrilling live motion!
  const travelZ = cam.progress * 36.0 + elapsed * 1.6;
  // Hero vehicle depth in 3D space: close & commanding in Act 1 (1.58), sweeping nicely into Act 3 (4.25)
  const carZ = lerp(1.58, 4.25, cam.vehicleDepth);
  const carLaneX =
    Math.sin(cam.progress * Math.PI * 2.15 - 0.35) * 0.58 * Math.sin(cam.progress * Math.PI);

  ctx.save();
  // Apply cinematic Dutch-angle banking roll around viewport center
  ctx.translate(centerX, height * 0.5);
  ctx.rotate(cam.tiltRad);
  ctx.scale(1.07, 1.07);
  ctx.translate(-centerX, -height * 0.5);

  // =========================================================================
  // 1. VOLUMETRIC SKY, STARS/AURORA, HERO SUN & PAINTERLY CLOUDS
  // =========================================================================
  const skyGrad = ctx.createLinearGradient(0, -40, 0, horizonY + 26);
  skyGrad.addColorStop(0, biome.skyTop);
  skyGrad.addColorStop(0.56, biome.skyMid);
  skyGrad.addColorStop(1, biome.skyHorizon);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-100, -100, width + 200, horizonY + 140);

  drawSkyPhenomena(ctx, biome, width, horizonY, cam, elapsed, quality);

  const sunX = centerX - cam.orbitX * width * 0.065;
  const sunY = horizonY - height * 0.085;
  const sunR = Math.min(width, height) * 0.115;

  const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.15, sunX, sunY, sunR * 4.2);
  halo.addColorStop(0, biome.sunColor);
  halo.addColorStop(0.28, biome.sunGlow);
  halo.addColorStop(1, 'rgba(255, 220, 140, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR * 4.2, 0, Math.PI * 2);
  ctx.fill();

  if (quality !== 'low') {
    ctx.save();
    ctx.globalAlpha = 0.17;
    ctx.fillStyle = biome.sunColor;
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI + (i / 8) * Math.PI + Math.sin(elapsed * 0.55 + i) * 0.035;
      ctx.beginPath();
      ctx.moveTo(sunX, sunY);
      ctx.lineTo(sunX + Math.cos(a - 0.048) * width, sunY + Math.sin(a - 0.048) * width);
      ctx.lineTo(sunX + Math.cos(a + 0.048) * width, sunY + Math.sin(a + 0.048) * width);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.fillStyle = biome.sunColor;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR * 0.62, 0, Math.PI * 2);
  ctx.fill();

  drawAtmosphericClouds(ctx, biome, width, horizonY, cam, elapsed, quality);

  // =========================================================================
  // 2. LAYERED FACETED MOUNTAINS + SIGNATURE BIOME LANDMARKS
  // =========================================================================
  const isSnowy = biome.id === 'snow' || biome.id === 'kurdistan' || biome.id === 'highlands';
  if (biome.id === 'dubai' || biome.id === 'tokyo' || biome.id === 'cairo' || biome.id === 'volcano') {
    // Showcase iconic landmark horizons unobstructed by generic alpine peaks
    drawBiomeWorldLandmarks(ctx, biome, width, height, horizonY + 4, cam, elapsed, quality);
  } else {
    drawFacetedMountainRange(
      ctx,
      width,
      horizonY + 2,
      biome.farMountain,
      biome.skyHorizon,
      isSnowy,
      height * 0.29,
      1.3,
      cam.orbitX * 60 + elapsed * 10,
      sunX
    );

    drawBiomeWorldLandmarks(ctx, biome, width, height, horizonY + 2, cam, elapsed, quality);

    drawFacetedMountainRange(
      ctx,
      width,
      horizonY + 5,
      biome.midMountain,
      biome.skyHorizon,
      biome.id === 'snow' || biome.id === 'kurdistan',
      height * 0.20,
      3.9,
      cam.orbitX * 115 + elapsed * 18,
      sunX
    );

    // Soft atmospheric valley mist blending horizon seamlessly
    const mistGrad = ctx.createLinearGradient(0, horizonY - 34, 0, horizonY + 14);
    mistGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    mistGrad.addColorStop(0.75, biome.sunGlow);
    mistGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = mistGrad;
    ctx.fillRect(-80, horizonY - 34, width + 160, 50);

    drawFacetedMountainRange(
      ctx,
      width,
      horizonY + 9,
      biome.nearRidge,
      biome.farMountain,
      false,
      height * 0.11,
      6.4,
      cam.orbitX * 180 + elapsed * 26,
      sunX
    );
  }

  // =========================================================================
  // 3. VALLEY FLOOR, TIGRIS RIVER & GROUNDED ROADSIDE TERRAIN
  // =========================================================================
  drawValleyAndRoadsideTerrain(ctx, biome, cam, width, height, horizonY, travelZ, carZ, quality);

  // =========================================================================
  // 4. SEAMLESS 3D PERSPECTIVE HIGHWAY, GUARDRAILS & DRIFT TIRE MARKS
  // =========================================================================
  const slices = quality === 'low' ? 32 : 52;
  const zNear = 0.56;
  const zFar = 25.0;
  const roadHalfW = 2.08;
  const shoulderHalfW = 2.36;
  const railHalfW = 2.5;

  const zSamples: number[] = [];
  for (let i = 0; i <= slices; i++) {
    const t = i / slices;
    zSamples.push(zFar * Math.pow(zNear / zFar, t));
  }

  for (let i = 0; i < slices; i++) {
    const z0 = zSamples[i];
    const z1 = zSamples[i + 1];
    const rc0 = relativeRoadX(z0, travelZ, carZ);
    const rc1 = relativeRoadX(z1, travelZ, carZ);
    const re0 = relativeRoadY(z0, travelZ, carZ);
    const re1 = relativeRoadY(z1, travelZ, carZ);

    const shL0 = projectWorldPoint(rc0 - shoulderHalfW, re0, z0, cam, width, height, horizonY);
    const shR0 = projectWorldPoint(rc0 + shoulderHalfW, re0, z0, cam, width, height, horizonY);
    const shL1 = projectWorldPoint(rc1 - shoulderHalfW, re1, z1, cam, width, height, horizonY);
    const shR1 = projectWorldPoint(rc1 + shoulderHalfW, re1, z1, cam, width, height, horizonY);

    const rdL0 = projectWorldPoint(rc0 - roadHalfW, re0, z0, cam, width, height, horizonY);
    const rdR0 = projectWorldPoint(rc0 + roadHalfW, re0, z0, cam, width, height, horizonY);
    const rdL1 = projectWorldPoint(rc1 - roadHalfW, re1, z1, cam, width, height, horizonY);
    const rdR1 = projectWorldPoint(rc1 + roadHalfW, re1, z1, cam, width, height, horizonY);

    // 0.85px vertical overlap eliminates all Canvas subpixel anti-aliasing seam lines!
    const pad = 0.85;
    const bandIdx = Math.floor((z0 + travelZ) * 0.95);
    const isAlt = ((bandIdx % 2) + 2) % 2 === 0;

    // Racing Shoulder Rumble Strip
    ctx.fillStyle = isAlt ? biome.accentHex : '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(shL0.x, shL0.y);
    ctx.lineTo(shR0.x, shR0.y);
    ctx.lineTo(shR1.x, shR1.y + pad);
    ctx.lineTo(shL1.x, shL1.y + pad);
    ctx.closePath();
    ctx.fill();

    // Seamless Biome-Tuned Highway Asphalt
    ctx.fillStyle =
      biome.id === 'desert' || biome.id === 'baghdad' || biome.id === 'cairo'
        ? isAlt
          ? '#4A3123'
          : '#412A1E'
        : biome.id === 'volcano'
          ? isAlt
            ? '#2A2226'
            : '#20191C'
          : biome.id === 'tokyo'
            ? isAlt
              ? '#181E34'
              : '#12172A'
            : biome.id === 'snow'
              ? isAlt
                ? '#3B5168'
                : '#32475D'
              : biome.id === 'forest'
                ? isAlt
                  ? '#1C2A32'
                  : '#17232A'
                : isAlt
                  ? '#1E293B'
                  : '#182233';
    ctx.beginPath();
    ctx.moveTo(rdL0.x, rdL0.y);
    ctx.lineTo(rdR0.x, rdR0.y);
    ctx.lineTo(rdR1.x, rdR1.y + pad);
    ctx.lineTo(rdL1.x, rdL1.y + pad);
    ctx.closePath();
    ctx.fill();

    // Specular Sunset / Wet-Road Sheen Reflection Strip
    if (quality !== 'low') {
      const sheenAlpha =
        biome.id === 'forest' || biome.id === 'dubai' || biome.id === 'tokyo' ? 0.16 : 0.08;
      ctx.fillStyle = biome.sunColor;
      ctx.globalAlpha = sheenAlpha * smoothstep(24, 2.5, z0);
      const spL0 = lerp(rdL0.x, rdR0.x, 0.3);
      const spR0 = lerp(rdL0.x, rdR0.x, 0.7);
      const spL1 = lerp(rdL1.x, rdR1.x, 0.3);
      const spR1 = lerp(rdL1.x, rdR1.x, 0.7);
      ctx.beginPath();
      ctx.moveTo(spL0, rdL0.y);
      ctx.lineTo(spR0, rdR0.y);
      ctx.lineTo(spR1, rdR1.y + pad);
      ctx.lineTo(spL1, rdL1.y + pad);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Crisp White Edge Lines
    ctx.fillStyle = 'rgba(248, 250, 252, 0.8)';
    for (const edgeU of [0.05, 0.95]) {
      const e0 = lerp(rdL0.x, rdR0.x, edgeU);
      const e1 = lerp(rdL1.x, rdR1.x, edgeU);
      const ew0 = Math.max(0.8, (rdR0.x - rdL0.x) * 0.018);
      const ew1 = Math.max(1.2, (rdR1.x - rdL1.x) * 0.018);
      ctx.beginPath();
      ctx.moveTo(e0 - ew0, rdL0.y);
      ctx.lineTo(e0 + ew0, rdL0.y);
      ctx.lineTo(e1 + ew1, rdL1.y + pad);
      ctx.lineTo(e1 - ew1, rdL1.y + pad);
      ctx.closePath();
      ctx.fill();
    }

    // Glowing Golden Center Highway Dash
    if (isAlt) {
      const c0 = (rdL0.x + rdR0.x) * 0.5;
      const c1 = (rdL1.x + rdR1.x) * 0.5;
      const dw0 = Math.max(0.8, (rdR0.x - rdL0.x) * 0.022);
      const dw1 = Math.max(1.2, (rdR1.x - rdL1.x) * 0.022);
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.moveTo(c0 - dw0, rdL0.y);
      ctx.lineTo(c0 + dw0, rdL0.y);
      ctx.lineTo(c1 + dw1, rdL1.y + pad);
      ctx.lineTo(c1 - dw1, rdL1.y + pad);
      ctx.closePath();
      ctx.fill();
    }

    // Dark Rubber Drift Tire Marks trailing behind the hero car during power-slide!
    if (z1 < carZ && z0 > carZ - 3.2 && Math.abs(cam.driftYaw) > 0.05) {
      const fade = clamp01(1 - (carZ - z1) / 3.2) * 0.44;
      ctx.fillStyle = `rgba(6, 9, 14, ${fade})`;
      for (const tireOff of [-0.42, 0.42]) {
        const t0 = projectWorldPoint(rc0 + carLaneX * 0.85 + tireOff, re0, z0, cam, width, height, horizonY);
        const t1 = projectWorldPoint(rc1 + carLaneX * 0.85 + tireOff, re1, z1, cam, width, height, horizonY);
        const tw0 = Math.max(1.5, (rdR0.x - rdL0.x) * 0.038);
        const tw1 = Math.max(2.2, (rdR1.x - rdL1.x) * 0.038);
        ctx.beginPath();
        ctx.moveTo(t0.x - tw0, t0.y);
        ctx.lineTo(t0.x + tw0, t0.y);
        ctx.lineTo(t1.x + tw1, t1.y + pad);
        ctx.lineTo(t1.x - tw1, t1.y + pad);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Sleek 3D Metallic Guardrails with clean glowing horizontal reflector strips
    for (const side of [-1, 1]) {
      const gBot0 = projectWorldPoint(rc0 + side * railHalfW, re0, z0, cam, width, height, horizonY);
      const gTop0 = projectWorldPoint(rc0 + side * railHalfW, re0 + 0.3, z0, cam, width, height, horizonY);
      const gBot1 = projectWorldPoint(rc1 + side * railHalfW, re1, z1, cam, width, height, horizonY);
      const gTop1 = projectWorldPoint(rc1 + side * railHalfW, re1 + 0.3, z1, cam, width, height, horizonY);

      ctx.fillStyle = isAlt ? '#CBD5E1' : '#94A3B8';
      ctx.beginPath();
      ctx.moveTo(gTop0.x, gTop0.y);
      ctx.lineTo(gTop1.x, gTop1.y);
      ctx.lineTo(gBot1.x, lerp(gTop1.y, gBot1.y, 0.48) + pad);
      ctx.lineTo(gBot0.x, lerp(gTop0.y, gBot0.y, 0.48) + pad);
      ctx.closePath();
      ctx.fill();

      // Sleek recessed reflector strip along alternating guardrail segments
      if (isAlt && z1 < 16) {
        const rY0 = lerp(gTop0.y, gBot0.y, 0.16);
        const rY1 = lerp(gTop1.y, gBot1.y, 0.16);
        const rB0 = lerp(gTop0.y, gBot0.y, 0.34);
        const rB1 = lerp(gTop1.y, gBot1.y, 0.34);
        ctx.fillStyle = side < 0 ? '#FBBF24' : '#38BDF8';
        ctx.beginPath();
        ctx.moveTo(lerp(gTop0.x, gTop1.x, 0.2), lerp(rY0, rY1, 0.2));
        ctx.lineTo(lerp(gTop0.x, gTop1.x, 0.78), lerp(rY0, rY1, 0.78));
        ctx.lineTo(lerp(gTop0.x, gTop1.x, 0.78), lerp(rB0, rB1, 0.78));
        ctx.lineTo(lerp(gTop0.x, gTop1.x, 0.2), lerp(rB0, rB1, 0.2));
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // =========================================================================
  // 5. DEPTH-SORTED 3D OBJECTS: PROPS, VICTORY GANTRY ARCH & HERO CAR
  // =========================================================================
  type DepthDrawable = { z: number; draw: () => void };
  const drawables: DepthDrawable[] = [];

  const propSpacing = 2.9;
  const firstPropWorldZ = Math.floor((travelZ + 1.0) / propSpacing) * propSpacing;
  for (let k = 0; k < 9; k++) {
    const propWorldZ = firstPropWorldZ + k * propSpacing;
    const z = propWorldZ - travelZ;
    if (z < 0.85 || z > 22.5) continue;
    const rc = relativeRoadX(z, travelZ, carZ);
    const re = relativeRoadY(z, travelZ, carZ);
    for (const side of [-1, 1]) {
      const lateralOffset = side * (3.25 + ((Math.abs(Math.floor(propWorldZ)) + (side > 0 ? 1 : 0)) % 3) * 0.42);
      const pt = projectWorldPoint(rc + lateralOffset, re, z, cam, width, height, horizonY);
      const idx = Math.abs(Math.floor(propWorldZ));
      drawables.push({
        z,
        draw: () => drawBiomeRoadsideProp(ctx, biome, pt.x, pt.y, pt.scale, side, idx, elapsed),
      });
    }
  }

  // Single Dramatic Checkered Finish Victory Arch: sits heroically ahead of the car at p=0.0..0.28 and sweeps overhead!
  const finishArchZ = 7.4 - cam.progress * 18.0;
  if (finishArchZ > 1.15 && finishArchZ < 22) {
    drawables.push({
      z: finishArchZ,
      draw: () =>
        drawVictoryGantryArch(ctx, biome, finishArchZ, travelZ, carZ, cam, width, height, horizonY, elapsed, true),
    });
  }

  // Distant Milestone Arch in Act 2/3 welcoming the champion into the horizon!
  const horizonArchZ = 18.5 - cam.progress * 13.5;
  if (horizonArchZ > 4.2 && horizonArchZ < 22) {
    drawables.push({
      z: horizonArchZ,
      draw: () =>
        drawVictoryGantryArch(ctx, biome, horizonArchZ, travelZ, carZ, cam, width, height, horizonY, elapsed, false),
    });
  }

  // Hero Player Vehicle — ALWAYS prominently framed in the dramatic foreground/midground!
  const carCenterX = relativeRoadX(carZ, travelZ, carZ) + carLaneX;
  const carElevY = relativeRoadY(carZ, travelZ, carZ);
  const carProj = projectWorldPoint(carCenterX, carElevY, carZ, cam, width, height, horizonY);
  const carScale = Math.max(0.46, Math.min(2.15, carProj.scale * 0.0068));

  drawables.push({
    z: carZ,
    draw: () =>
      drawHeroVehicle3D(
        ctx,
        sim.vehicleConfig,
        sim.equippedGadget,
        carProj.x,
        carProj.y,
        carScale,
        cam,
        elapsed,
        biome,
        quality
      ),
  });

  // Back-to-front painter's sort so the car passes cleanly UNDER the Checkered Victory Arch!
  drawables.sort((a, b) => b.z - a.z);
  for (const item of drawables) {
    item.draw();
  }

  // =========================================================================
  // 6. MULTI-STAGE FIREWORKS, WEATHER ATMOSPHERE & 3D METALLIC CONFETTI
  // =========================================================================
  drawCinematicFireworks(ctx, width, height, horizonY, cam, quality);

  if (biome.id === 'snow' || biome.id === 'forest' || biome.id === 'tokyo' || biome.id === 'volcano') {
    ctx.save();
    const dropCount = quality === 'low' ? 18 : 40;
    const isRain = biome.id === 'forest' || biome.id === 'tokyo';
    for (let d = 0; d < dropCount; d++) {
      const dx =
        (((d * 89.3 + elapsed * (isRain ? -180 : 35)) % (width + 80)) + width + 80) % (width + 80) -
        40;
      const dy =
        biome.id === 'volcano'
          ? height + 20 - ((d * 61.7 + elapsed * 120) % (height + 40))
          : (d * 61.7 + elapsed * (isRain ? 520 : 88)) % (height + 40);
      if (biome.id === 'snow') {
        ctx.fillStyle = 'rgba(241, 248, 255, 0.72)';
        ctx.beginPath();
        ctx.arc(dx, dy, 1.4 + (d % 3) * 0.85, 0, Math.PI * 2);
        ctx.fill();
      } else if (biome.id === 'volcano') {
        ctx.fillStyle = d % 2 === 0 ? 'rgba(254, 240, 138, 0.8)' : 'rgba(251, 146, 60, 0.78)';
        ctx.beginPath();
        ctx.arc(dx, dy, 1.5 + (d % 3) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle =
          biome.id === 'tokyo' ? 'rgba(125, 211, 252, 0.34)' : 'rgba(186, 230, 253, 0.28)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(dx, dy);
        ctx.lineTo(dx - 7, dy + 20);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  const confettiPalette = ['#FACC15', '#38BDF8', '#F43F5E', '#34D399', '#F8FAFC', '#C084FC'];
  const confettiCount = quality === 'low' ? 24 : 54;
  for (let c = 0; c < confettiCount; c++) {
    const depthFactor = 0.65 + (c % 4) * 0.24;
    const cx =
      (((c * 141.7 + elapsed * (38 + (c % 5) * 16) * depthFactor - cam.orbitX * 40) % (width + 60)) + width + 60) %
        (width + 60) -
      30;
    const cy = ((c * 79.3 + elapsed * (78 + (c % 4) * 26) * depthFactor) % (height + 60)) - 30;
    const flipScale = Math.cos(elapsed * 6.5 + c * 1.3);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(elapsed * 3.6 + c * 0.8);
    ctx.scale(1, Math.max(0.18, Math.abs(flipScale)));
    ctx.fillStyle = Math.abs(flipScale) > 0.88 ? '#FFFFFF' : confettiPalette[c % confettiPalette.length];
    ctx.fillRect(-5.2 * depthFactor, -2.3 * depthFactor, 10.4 * depthFactor, 4.6 * depthFactor);
    ctx.restore();
  }

  // Subtle Filmic Anamorphic Horizontal Lens Flare across the Sun
  if (quality !== 'low') {
    ctx.save();
    const flareGrad = ctx.createLinearGradient(sunX - width * 0.32, sunY, sunX + width * 0.32, sunY);
    flareGrad.addColorStop(0, 'rgba(255, 240, 190, 0)');
    flareGrad.addColorStop(0.45, 'rgba(255, 244, 210, 0.24)');
    flareGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.42)');
    flareGrad.addColorStop(0.55, 'rgba(186, 230, 253, 0.22)');
    flareGrad.addColorStop(1, 'rgba(186, 230, 253, 0)');
    ctx.fillStyle = flareGrad;
    ctx.fillRect(sunX - width * 0.32, sunY - 2.5, width * 0.64, 5);
    ctx.restore();
  }

  ctx.restore();

  // =========================================================================
  // 7. FILMIC VIGNETTE, LETTERBOX BARS & RTL ARABIC VICTORY BANNER
  // =========================================================================
  const vig = ctx.createRadialGradient(
    centerX,
    height * 0.5,
    Math.min(width, height) * 0.34,
    centerX,
    height * 0.5,
    Math.max(width, height) * 0.72
  );
  vig.addColorStop(0, 'rgba(4, 8, 18, 0)');
  vig.addColorStop(1, 'rgba(4, 8, 18, 0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  const barH = Math.round(height * cam.letterboxRatio);
  if (barH > 0) {
    ctx.fillStyle = '#03060C';
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);

    ctx.fillStyle = 'rgba(250, 204, 21, 0.42)';
    ctx.fillRect(0, barH - 1.5, width, 1.5);
    ctx.fillRect(0, height - barH, width, 1.5);
  }

  // Heroic Slanted RTL Arabic Victory Title Card with sweeping metallic gold sheen
  const bannerAlpha = smoothstep(0.06, 0.2, cam.progress) * smoothstep(0.0, 0.14, 1 - cam.progress);
  if (bannerAlpha > 0.02) {
    const enterEase = easeOutCubic(clamp01((cam.progress - 0.06) / 0.24));
    const slideY = (1 - enterEase) * -28;
    const isCompact = height < 460;
    const pillW = Math.min(width * 0.58, isCompact ? 290 : 365);
    const pillH = isCompact ? 46 : 62;
    const bannerY = barH + pillH * 0.5 + (isCompact ? 10 : 18) + slideY;

    ctx.save();
    ctx.globalAlpha = bannerAlpha;
    ctx.translate(centerX, bannerY);

    ctx.save();
    ctx.transform(1, 0, -0.16, 1, 0, 0);
    const plateGrad = ctx.createLinearGradient(-pillW * 0.5, -pillH * 0.5, pillW * 0.5, pillH * 0.5);
    plateGrad.addColorStop(0, 'rgba(8, 13, 28, 0.90)');
    plateGrad.addColorStop(0.5, 'rgba(18, 28, 52, 0.88)');
    plateGrad.addColorStop(1, 'rgba(8, 13, 28, 0.90)');
    ctx.fillStyle = plateGrad;
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-pillW * 0.5, -pillH * 0.5, pillW, pillH, 12);
    ctx.fill();
    ctx.stroke();

    const sheenX = lerp(-pillW * 0.7, pillW * 0.7, (elapsed * 0.55) % 1);
    ctx.save();
    ctx.clip();
    const sheenGrad = ctx.createLinearGradient(sheenX - 38, 0, sheenX + 38, 0);
    sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    sheenGrad.addColorStop(0.5, 'rgba(254, 240, 138, 0.28)');
    sheenGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(sheenX - 38, -pillH * 0.6, 76, pillH * 1.2);
    ctx.restore();
    ctx.restore();

    if ('direction' in ctx) ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FEF08A';
    ctx.font = `900 ${isCompact ? 19 : 27}px "Cairo", sans-serif`;
    ctx.fillText(`بطل ${biome.name}!`, 0, isCompact ? -8 : -10);

    ctx.fillStyle = '#BAE6FD';
    ctx.font = `800 ${isCompact ? 11 : 13.5}px "Cairo", sans-serif`;
    ctx.fillText(`عبور خط النهاية • ${sim.vehicleConfig.name}`, 0, isCompact ? 11 : 14);
    ctx.restore();
  }
}
