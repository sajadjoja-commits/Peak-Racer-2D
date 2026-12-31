import React, { useEffect, useRef, useState } from 'react';
import { GameSimulation } from '../game/physics';
import { applyVehicleSkin, VEHICLES } from '../game/progression';
import { GameRenderer } from '../game/renderer';
import type { GadgetId, VehicleConfig, VehicleId, VehicleSkinId } from '../game/types';

interface Vehicle3DPreviewProps {
  vehicleId: VehicleId;
  skinId: VehicleSkinId;
  gadgetId: GadgetId;
  className?: string;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Face3D {
  pts: Vec3[];
  color: string;
  stroke?: string;
  strokeWidth?: number;
  emissive?: boolean;
  gloss?: number;
  doubleSided?: boolean;
}

interface Tube3D {
  a: Vec3;
  b: Vec3;
  color: string;
  width: number;
}

interface Mesh3D {
  faces: Face3D[];
  tubes: Tube3D[];
}

function parseHexColor(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (clean.length >= 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || 120,
      parseInt(clean.slice(2, 4), 16) || 120,
      parseInt(clean.slice(4, 6), 16) || 120,
    ];
  }
  return [140, 160, 190];
}

function shadeHex(hex: string, lightFactor: number, specular = 0): string {
  if (!hex.startsWith('#')) return hex;
  const [r, g, b] = parseHexColor(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const nr = clamp(r * lightFactor + 255 * specular);
  const ng = clamp(g * lightFactor + 255 * specular);
  const nb = clamp(b * lightFactor + 255 * specular);
  return `rgb(${nr},${ng},${nb})`;
}

/**
 * Extrudes a sculpted 2D side silhouette (x: length, y: height) along the Z width axis
 * with optional roof/top taper so cabins and fenders look genuinely contoured instead of boxy.
 */
function addSculptedLoft(
  mesh: Mesh3D,
  profile: [number, number][],
  halfWidthBottom: number,
  halfWidthTop: number,
  color: string,
  opts?: {
    yOffset?: number;
    taperPower?: number;
    topColor?: string;
    gloss?: number;
    emissive?: boolean;
    stroke?: string;
  }
): void {
  const n = profile.length;
  if (n < 3) return;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    if (profile[i][1] < minY) minY = profile[i][1];
    if (profile[i][1] > maxY) maxY = profile[i][1];
  }
  const spanY = Math.max(0.001, maxY - minY);
  const power = opts?.taperPower ?? 1;
  const yOff = opts?.yOffset ?? 0;

  const rightRing: Vec3[] = [];
  const leftRing: Vec3[] = [];

  for (let i = 0; i < n; i++) {
    const [px, py] = profile[i];
    const t = Math.pow(Math.max(0, (py - minY) / spanY), power);
    const hw = halfWidthBottom + (halfWidthTop - halfWidthBottom) * t;
    rightRing.push({ x: px, y: py + yOff, z: hw });
    leftRing.push({ x: px, y: py + yOff, z: -hw });
  }

  const stroke = opts?.stroke ?? 'rgba(8, 13, 24, 0.72)';
  const gloss = opts?.gloss ?? 0.22;
  const emissive = opts?.emissive ?? false;

  // Right (+Z) & Left (-Z) sculpted side flanks
  mesh.faces.push({
    pts: rightRing,
    color,
    stroke,
    gloss,
    emissive,
    doubleSided: true,
  });
  mesh.faces.push({
    pts: [...leftRing].reverse(),
    color,
    stroke,
    gloss,
    emissive,
    doubleSided: true,
  });

  // Perimeter wrap panels (hood, windshield, roof, rear deck, bumpers, undertray)
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    const a = rightRing[i];
    const b = rightRing[next];
    const c = leftRing[next];
    const d = leftRing[i];
    const segUp = (a.y + b.y) * 0.5 > minY + spanY * 0.65;
    mesh.faces.push({
      pts: [a, b, c, d],
      color: segUp && opts?.topColor ? opts.topColor : color,
      stroke,
      gloss: segUp ? gloss + 0.12 : gloss,
      emissive,
      doubleSided: true,
    });
  }
}

/** Adds an angled 3D box (used for trim, spoilers, bumpers, headlights, exhausts). */
function addBox3D(
  mesh: Mesh3D,
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  color: string,
  opts?: { emissive?: boolean; gloss?: number; stroke?: string }
): void {
  const hx = sx * 0.5;
  const hy = sy * 0.5;
  const hz = sz * 0.5;
  const v = [
    { x: cx - hx, y: cy - hy, z: cz + hz },
    { x: cx + hx, y: cy - hy, z: cz + hz },
    { x: cx + hx, y: cy + hy, z: cz + hz },
    { x: cx - hx, y: cy + hy, z: cz + hz },
    { x: cx - hx, y: cy - hy, z: cz - hz },
    { x: cx + hx, y: cy - hy, z: cz - hz },
    { x: cx + hx, y: cy + hy, z: cz - hz },
    { x: cx - hx, y: cy + hy, z: cz - hz },
  ];
  const stroke = opts?.stroke ?? 'rgba(8, 13, 24, 0.65)';
  const gloss = opts?.gloss ?? 0.16;
  const emissive = opts?.emissive ?? false;
  const quads = [
    [v[0], v[1], v[2], v[3]],
    [v[5], v[4], v[7], v[6]],
    [v[3], v[2], v[6], v[7]],
    [v[4], v[5], v[1], v[0]],
    [v[1], v[5], v[6], v[2]],
    [v[4], v[0], v[3], v[7]],
  ];
  for (const pts of quads) {
    mesh.faces.push({ pts, color, stroke, gloss, emissive, doubleSided: true });
  }
}

/** Adds a full 3D cylindrical wheel with tread band, alloy rim face, and hubcap. */
function addWheel3D(
  mesh: Mesh3D,
  wx: number,
  wy: number,
  wz: number,
  radius: number,
  tireWidth: number,
  rimColor: string,
  accentColor: string,
  spinAngle: number
): void {
  const segs = 12;
  const hw = tireWidth * 0.5;
  const outerRing: Vec3[] = [];
  const innerRing: Vec3[] = [];
  const rimOuter: Vec3[] = [];
  const rimInner: Vec3[] = [];
  const rimR = radius * 0.58;

  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2 + spinAngle;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    outerRing.push({ x: wx + ca * radius, y: wy + sa * radius, z: wz + hw });
    innerRing.push({ x: wx + ca * radius, y: wy + sa * radius, z: wz - hw });
    rimOuter.push({ x: wx + ca * rimR, y: wy + sa * rimR, z: wz + hw + 0.5 });
    rimInner.push({ x: wx + ca * rimR, y: wy + sa * rimR, z: wz - hw - 0.5 });
  }

  // Tread ring segments (alternating dark charcoal & deep tread rubber)
  for (let i = 0; i < segs; i++) {
    const next = (i + 1) % segs;
    mesh.faces.push({
      pts: [outerRing[i], outerRing[next], innerRing[next], innerRing[i]],
      color: i % 2 === 0 ? '#181E29' : '#263042',
      stroke: 'rgba(5, 8, 15, 0.72)',
      gloss: 0.08,
      doubleSided: true,
    });
  }

  // Tire sidewalls
  mesh.faces.push({
    pts: outerRing,
    color: '#1F2937',
    stroke: 'rgba(5, 8, 15, 0.85)',
    gloss: 0.06,
    doubleSided: true,
  });
  mesh.faces.push({
    pts: [...innerRing].reverse(),
    color: '#1F2937',
    stroke: 'rgba(5, 8, 15, 0.85)',
    gloss: 0.06,
    doubleSided: true,
  });

  // Metallic alloy rims (both outer and inner faces so 360° orbit looks authentic)
  mesh.faces.push({
    pts: rimOuter,
    color: rimColor,
    stroke: 'rgba(10, 15, 28, 0.75)',
    gloss: 0.42,
    doubleSided: true,
  });
  mesh.faces.push({
    pts: [...rimInner].reverse(),
    color: rimColor,
    stroke: 'rgba(10, 15, 28, 0.75)',
    gloss: 0.42,
    doubleSided: true,
  });

  // 3 spinning alloy spokes on exposed wheel face
  const faceZ = wz >= 0 ? wz + hw + 1.1 : wz - hw - 1.1;
  for (let s = 0; s < 3; s++) {
    const a = spinAngle + (s * Math.PI) / 3;
    const dx = Math.cos(a) * rimR * 0.85;
    const dy = Math.sin(a) * rimR * 0.85;
    mesh.tubes.push({
      a: { x: wx - dx, y: wy - dy, z: faceZ },
      b: { x: wx + dx, y: wy + dy, z: faceZ },
      color: accentColor,
      width: 2.1,
    });
  }
}

/** Builds a bespoke sculpted 3D mesh matching every vehicle's real silhouette & skin. */
function buildVehicleMesh(
  vehicleId: VehicleId,
  cfg: VehicleConfig,
  gadgetId: GadgetId,
  spinAngle: number
): Mesh3D {
  const mesh: Mesh3D = { faces: [], tubes: [] };
  const body = cfg.primaryColor;
  const trim = cfg.secondaryColor;
  const accent = cfg.accentColor;
  const glass = '#0E243C';
  const rim = '#CBD5E1';

  let axleXs: number[] = [-32, 32];
  let wheelR = 14.5;
  let wheelY = 14.5;
  let trackZ = 22;
  let tireW = 10;
  let gadgetMount: Vec3 = { x: -24, y: 31, z: 0 };

  if (vehicleId === 'buggy') {
    axleXs = [-33, 33];
    wheelR = 14.5;
    wheelY = 14.5;
    trackZ = 23;
    tireW = 10.5;
    gadgetMount = { x: -24, y: 31, z: 0 };

    // Lower dune-buggy sculpted tub (sloped aggressive desert nose + kicked rear engine deck)
    addSculptedLoft(
      mesh,
      [
        [-43, 18],
        [-38, 12],
        [36, 12],
        [45, 17],
        [42, 24],
        [20, 27],
        [6, 25],
        [-22, 26],
        [-39, 30],
      ],
      16.5,
      14,
      body,
      { topColor: body, gloss: 0.28 }
    );
    // Racing stripe & front skid guard
    addBox3D(mesh, 18, 26.8, 0, 32, 1.5, 9, accent, { gloss: 0.35 });
    addBox3D(mesh, 42, 14.5, 0, 7, 5, 22, trim);
    // Rear exposed twin engine block + twin exhaust pipes
    addBox3D(mesh, -34, 29, 0, 14, 10, 18, '#334155', { gloss: 0.3 });
    mesh.tubes.push(
      { a: { x: -39, y: 27, z: 7 }, b: { x: -49, y: 31, z: 8 }, color: '#94A3B8', width: 3.2 },
      { a: { x: -39, y: 27, z: -7 }, b: { x: -49, y: 31, z: -8 }, color: '#94A3B8', width: 3.2 }
    );
    // Bucket seat & driver helmet inside open buggy cockpit
    addBox3D(mesh, -8, 29, 0, 9, 13, 12, '#1E293B');
    addBox3D(mesh, -5, 39, 0, 9, 9, 9, accent, { gloss: 0.4 });
    // Tubular 3D rollcage frame (both sides + crossbars)
    for (const side of [-1, 1]) {
      const z = side * 12.5;
      mesh.tubes.push(
        { a: { x: 18, y: 26, z }, b: { x: 4, y: 46, z: z * 0.85 }, color: trim, width: 3 },
        { a: { x: 4, y: 46, z: z * 0.85 }, b: { x: -20, y: 45, z: z * 0.85 }, color: trim, width: 3 },
        { a: { x: -20, y: 45, z: z * 0.85 }, b: { x: -33, y: 29, z }, color: trim, width: 3 },
        { a: { x: -2, y: 26, z }, b: { x: -8, y: 45.5, z: z * 0.85 }, color: trim, width: 2.3 }
      );
    }
    mesh.tubes.push(
      { a: { x: 4, y: 46, z: -10.5 }, b: { x: 4, y: 46, z: 10.5 }, color: trim, width: 2.8 },
      { a: { x: -20, y: 45, z: -10.5 }, b: { x: -20, y: 45, z: 10.5 }, color: trim, width: 2.8 }
    );
    // Roof rally floodlights + front LED lamps + taillights
    addBox3D(mesh, 4, 48.5, 0, 3.5, 3, 18, '#FEF08A', { emissive: true });
    addBox3D(mesh, 44, 21.5, 9, 3, 4.5, 6, '#FEF08A', { emissive: true });
    addBox3D(mesh, 44, 21.5, -9, 3, 4.5, 6, '#FEF08A', { emissive: true });
    addBox3D(mesh, -42, 24, 9, 2.5, 4, 6, '#EF4444', { emissive: true });
    addBox3D(mesh, -42, 24, -9, 2.5, 4, 6, '#EF4444', { emissive: true });
  } else if (vehicleId === 'rally') {
    axleXs = [-33, 34];
    wheelR = 13.5;
    wheelY = 13.5;
    trackZ = 22.5;
    tireW = 10;
    gadgetMount = { x: -25, y: 36, z: 0 };

    // Widebody sculpted WRC Rally chassis
    addSculptedLoft(
      mesh,
      [
        [-47, 16],
        [-43, 10],
        [42, 10],
        [48, 15],
        [46, 24],
        [24, 27],
        [18, 28],
        [-43, 29],
        [-47, 25],
      ],
      19.5,
      18,
      body,
      { gloss: 0.34 }
    );
    // Tapered sleek rally cabin greenhouse
    addSculptedLoft(
      mesh,
      [
        [-28, 27.5],
        [22, 26.5],
        [7, 43],
        [-19, 43],
      ],
      16.5,
      12.5,
      glass,
      { topColor: body, gloss: 0.45 }
    );
    // Roof painted panel + air scoop
    addBox3D(mesh, -6, 43.4, 0, 26, 2, 24.5, body, { gloss: 0.34 });
    addBox3D(mesh, 0, 45.2, 0, 9, 2.5, 8, accent);
    // Hood turbo intake & livery stripe
    addBox3D(mesh, 31, 27.6, 0, 12, 2.2, 12, trim);
    addBox3D(mesh, 0, 19, 19.6, 62, 5, 1, accent);
    addBox3D(mesh, 0, 19, -19.6, 62, 5, 1, accent);
    // Elevated WRC rear wing spoiler
    addBox3D(mesh, -42, 39.5, 0, 10, 2.2, 36, accent, { gloss: 0.35 });
    addBox3D(mesh, -41, 33.5, 13, 5, 11, 2, trim);
    addBox3D(mesh, -41, 33.5, -13, 5, 11, 2, trim);
    // Front 4-pod rally light bar + headlights + taillights
    addBox3D(mesh, 47.5, 20.5, 11, 2.5, 4.5, 7, '#FEF08A', { emissive: true });
    addBox3D(mesh, 47.5, 20.5, -11, 2.5, 4.5, 7, '#FEF08A', { emissive: true });
    addBox3D(mesh, 49, 20, 0, 2.5, 3.5, 12, '#FFFFFF', { emissive: true });
    addBox3D(mesh, -46.8, 22, 11, 2.2, 4, 8, '#EF4444', { emissive: true });
    addBox3D(mesh, -46.8, 22, -11, 2.2, 4, 8, '#EF4444', { emissive: true });
  } else if (vehicleId === 'monster') {
    axleXs = [-35, 35];
    wheelR = 20.5;
    wheelY = 20.5;
    trackZ = 27;
    tireW = 15.5;
    gadgetMount = { x: -24, y: 45, z: 0 };

    // Heavy lifted suspension chassis subframe + coil shocks
    addBox3D(mesh, 0, 24, 0, 68, 6, 18, '#1E293B');
    for (const ax of axleXs) {
      for (const side of [-1, 1]) {
        mesh.tubes.push({
          a: { x: ax, y: 20, z: side * 16 },
          b: { x: ax * 0.88, y: 34, z: side * 13 },
          color: '#EF4444',
          width: 3.4,
        });
      }
    }
    // High-stance Monster Pickup Body
    addSculptedLoft(
      mesh,
      [
        [-47, 32],
        [45, 32],
        [47, 39],
        [43, 45],
        [18, 46],
        [-46, 46],
      ],
      20,
      18.5,
      body,
      { gloss: 0.3 }
    );
    // Pickup Cab Greenhouse
    addSculptedLoft(
      mesh,
      [
        [-10, 45.5],
        [19, 45.5],
        [10, 61],
        [-9, 61],
      ],
      18,
      14.5,
      glass,
      { topColor: body, gloss: 0.4 }
    );
    addBox3D(mesh, 0.5, 61.5, 0, 20, 2, 29, body);
    // Bed rollbar + roof floodlights + heavy chrome bullbar
    for (const side of [-1, 1]) {
      mesh.tubes.push(
        { a: { x: -13, y: 46, z: side * 15 }, b: { x: -16, y: 60, z: side * 13 }, color: trim, width: 3.2 },
        { a: { x: -16, y: 60, z: side * 13 }, b: { x: -34, y: 46, z: side * 15 }, color: trim, width: 2.8 }
      );
    }
    mesh.tubes.push({ a: { x: -16, y: 60, z: -13 }, b: { x: -16, y: 60, z: 13 }, color: trim, width: 3.2 });
    addBox3D(mesh, -16, 62.5, 0, 3.5, 3.5, 22, '#FEF08A', { emissive: true });
    addBox3D(mesh, 48.5, 37, 0, 5, 10, 30, '#CBD5E1', { gloss: 0.48 });
    addBox3D(mesh, 46.5, 41, 11, 2.5, 4.5, 7, '#FEF08A', { emissive: true });
    addBox3D(mesh, 46.5, 41, -11, 2.5, 4.5, 7, '#FEF08A', { emissive: true });
    addBox3D(mesh, -46.8, 40, 12, 2.2, 5, 6, '#EF4444', { emissive: true });
    addBox3D(mesh, -46.8, 40, -12, 2.2, 5, 6, '#EF4444', { emissive: true });
  } else if (vehicleId === 'cyber_gt') {
    axleXs = [-35, 36];
    wheelR = 13;
    wheelY = 13;
    trackZ = 23.5;
    tireW = 11;
    gadgetMount = { x: -27, y: 29, z: 0 };

    // Sleek futuristic wedge hypercar chassis
    addSculptedLoft(
      mesh,
      [
        [-50, 13],
        [-45, 9],
        [46, 9],
        [52, 13],
        [47, 19],
        [24, 24],
        [-24, 26],
        [-47, 25],
      ],
      21.5,
      19,
      body,
      { gloss: 0.46 }
    );
    // Razor-sharp front carbon splitter & rear diffuser
    addBox3D(mesh, 50, 10.5, 0, 8, 2.2, 41, '#0F172A');
    addBox3D(mesh, -48, 11.5, 0, 7, 4, 38, '#0F172A');
    // Ultra-low fighter canopy cockpit glass
    addSculptedLoft(
      mesh,
      [
        [-25, 24],
        [23, 22.5],
        [4, 36.5],
        [-16, 35.5],
      ],
      15.5,
      10,
      glass,
      { topColor: '#0284C7', gloss: 0.55 }
    );
    // Glowing neon cyberpunk side blades
    addBox3D(mesh, 0, 15, 21.8, 48, 2.2, 1.2, accent, { emissive: true });
    addBox3D(mesh, 0, 15, -21.8, 48, 2.2, 1.2, accent, { emissive: true });
    // Swan-neck carbon hypercar rear wing
    addBox3D(mesh, -44, 35.5, 0, 11, 2, 42, '#0F172A', { gloss: 0.4 });
    addBox3D(mesh, -44, 35.5, 21, 12, 6, 1.4, accent, { emissive: true });
    addBox3D(mesh, -44, 35.5, -21, 12, 6, 1.4, accent, { emissive: true });
    addBox3D(mesh, -42, 30, 10, 4, 10, 1.8, trim);
    addBox3D(mesh, -42, 30, -10, 4, 10, 1.8, trim);
    // Full-width glowing cyan front lightbar & crimson rear tailblade
    addBox3D(mesh, 50.5, 16, 0, 2.4, 2.5, 34, '#38BDF8', { emissive: true });
    addBox3D(mesh, -49.5, 21, 0, 2.4, 2.8, 36, '#FB7185', { emissive: true });
  } else if (vehicleId === 'titan_6x6') {
    // 6-WHEEL ARMORED EXPEDITION TITAN (3 FULL AXLES!)
    axleXs = [-40, -14, 36];
    wheelR = 16.5;
    wheelY = 16.5;
    trackZ = 25.5;
    tireW = 12.5;
    gadgetMount = { x: -25, y: 45, z: 0 };

    // Armored lower skid hull
    addSculptedLoft(
      mesh,
      [
        [-54, 22],
        [-48, 17],
        [46, 17],
        [52, 24],
        [49, 34],
        [24, 37],
        [-52, 38],
      ],
      21.5,
      19.5,
      body,
      { gloss: 0.24 }
    );
    // Armored angular cab & rear command bay
    addSculptedLoft(
      mesh,
      [
        [-50, 37.5],
        [28, 36.5],
        [16, 52],
        [-46, 52],
      ],
      19,
      15.5,
      trim,
      { topColor: body, gloss: 0.26 }
    );
    // Armored tinted slit windshield + side armor plates
    addBox3D(mesh, 22, 44.5, 0, 7, 7, 29, '#38BDF8', { gloss: 0.55 });
    addBox3D(mesh, -14, 30, 21.8, 62, 7, 1.5, accent);
    addBox3D(mesh, -14, 30, -21.8, 62, 7, 1.5, accent);
    // Heavy steel front ram bumper & tow hooks
    addBox3D(mesh, 53, 25, 0, 6, 11, 36, '#334155', { gloss: 0.35 });
    // Twin vertical chrome exhaust stacks behind cab
    mesh.tubes.push(
      { a: { x: -4, y: 36, z: 18 }, b: { x: -4, y: 58, z: 18 }, color: '#CBD5E1', width: 3.4 },
      { a: { x: -4, y: 36, z: -18 }, b: { x: -4, y: 58, z: -18 }, color: '#CBD5E1', width: 3.4 }
    );
    // Rooftop tactical rack + glowing amber hazard beacon bar
    addBox3D(mesh, -14, 53.5, 0, 56, 2, 27, '#1E293B');
    addBox3D(mesh, 10, 55.5, 0, 4, 3.2, 24, '#F59E0B', { emissive: true });
    addBox3D(mesh, 51, 31, 12, 2.5, 4.5, 7, '#FEF08A', { emissive: true });
    addBox3D(mesh, 51, 31, -12, 2.5, 4.5, 7, '#FEF08A', { emissive: true });
    addBox3D(mesh, -53, 31, 12, 2.4, 5, 7, '#EF4444', { emissive: true });
    addBox3D(mesh, -53, 31, -12, 2.4, 5, 7, '#EF4444', { emissive: true });
  } else if (vehicleId === 'desert_beast') {
    axleXs = [-35, 36];
    wheelR = 17.5;
    wheelY = 17.5;
    trackZ = 25.5;
    tireW = 13.5;
    gadgetMount = { x: -24, y: 40, z: 0 };

    // Aggressive Dakar Trophy Truck body with flared desert fenders
    addSculptedLoft(
      mesh,
      [
        [-49, 23],
        [-44, 17],
        [43, 17],
        [50, 23],
        [47, 33],
        [20, 36],
        [-47, 36],
      ],
      21,
      19,
      body,
      { gloss: 0.34 }
    );
    // Tapered Dakar fastback cab
    addSculptedLoft(
      mesh,
      [
        [-22, 35.5],
        [20, 35.5],
        [8, 50],
        [-14, 50],
      ],
      18,
      13.5,
      glass,
      { topColor: body, gloss: 0.45 }
    );
    addBox3D(mesh, -3, 50.6, 0, 22, 2, 26, body);
    // Gold/accent livery side stripes + desert snorkel + rear twin spare tires angled in bed
    addBox3D(mesh, 4, 27, 21.3, 66, 5, 1.2, accent);
    addBox3D(mesh, 4, 27, -21.3, 66, 5, 1.2, accent);
    addBox3D(mesh, -34, 41, 0, 14, 10, 22, '#1E293B');
    addBox3D(mesh, 51, 24, 0, 5, 9, 32, accent, { gloss: 0.38 });
    addBox3D(mesh, 6, 52.5, 0, 3.5, 3, 22, '#FDE047', { emissive: true });
    addBox3D(mesh, 48.5, 29, 12, 2.5, 4.5, 7, '#FEF08A', { emissive: true });
    addBox3D(mesh, 48.5, 29, -12, 2.5, 4.5, 7, '#FEF08A', { emissive: true });
    addBox3D(mesh, -48.5, 30, 12, 2.4, 4.5, 7, '#EF4444', { emissive: true });
    addBox3D(mesh, -48.5, 30, -12, 2.4, 4.5, 7, '#EF4444', { emissive: true });
  } else {
    // 'peak_rocket' — Aerodynamic needle-nose supersonic jet car!
    axleXs = [-35, 38];
    wheelR = 13.5;
    wheelY = 13.5;
    trackZ = 24;
    tireW = 10.5;
    gadgetMount = { x: -20, y: 31, z: 0 };

    // Sleek supersonic needle fuselage
    addSculptedLoft(
      mesh,
      [
        [-52, 16],
        [-46, 11],
        [44, 11],
        [57, 15],
        [48, 21],
        [20, 26],
        [-30, 28],
        [-52, 27],
      ],
      19,
      14,
      body,
      { gloss: 0.5 }
    );
    // Fighter-jet tear-drop bubble canopy
    addSculptedLoft(
      mesh,
      [
        [-16, 26],
        [24, 24],
        [6, 38],
        [-10, 37],
      ],
      12.5,
      7.5,
      '#38BDF8',
      { topColor: '#7DD3FC', gloss: 0.6 }
    );
    // Swept vertical & horizontal delta stabilizer fins
    addSculptedLoft(
      mesh,
      [
        [-50, 26],
        [-28, 27],
        [-44, 45],
        [-53, 44],
      ],
      1.8,
      1.2,
      accent,
      { gloss: 0.45 }
    );
    addBox3D(mesh, -38, 20, 0, 18, 2.2, 46, trim, { gloss: 0.4 });
    // Giant glowing plasma turbine thruster nozzle at rear
    addBox3D(mesh, -53, 21.5, 0, 7, 11, 14, '#334155', { gloss: 0.4 });
    addBox3D(mesh, -56.5, 21.5, 0, 2.5, 8.5, 11, '#38BDF8', { emissive: true });
    addBox3D(mesh, 53, 16.5, 0, 3, 3, 12, '#FEF08A', { emissive: true });
  }

  // Equipped Gadget 3D Visuals
  if (gadgetId === 'nitro') {
    addBox3D(mesh, gadgetMount.x, gadgetMount.y + 4, 7, 13, 5.5, 5.5, '#0EA5E9', {
      gloss: 0.5,
    });
    addBox3D(mesh, gadgetMount.x, gadgetMount.y + 4, -7, 13, 5.5, 5.5, '#0EA5E9', {
      gloss: 0.5,
    });
    addBox3D(mesh, gadgetMount.x - 7, gadgetMount.y + 4, 7, 2.5, 3.5, 3.5, '#38BDF8', {
      emissive: true,
    });
    addBox3D(mesh, gadgetMount.x - 7, gadgetMount.y + 4, -7, 2.5, 3.5, 3.5, '#38BDF8', {
      emissive: true,
    });
  } else if (gadgetId === 'magnet') {
    addBox3D(mesh, gadgetMount.x, gadgetMount.y + 5, 0, 8, 8, 12, '#EC4899', {
      gloss: 0.45,
    });
    addBox3D(mesh, gadgetMount.x + 2, gadgetMount.y + 9.5, 0, 4, 2.5, 13, '#F472B6', {
      emissive: true,
    });
  } else if (gadgetId === 'glider') {
    addBox3D(mesh, gadgetMount.x + 6, gadgetMount.y + 10, 0, 12, 2.2, 54, '#F59E0B', {
      gloss: 0.4,
    });
    mesh.tubes.push(
      {
        a: { x: gadgetMount.x + 6, y: gadgetMount.y, z: 7 },
        b: { x: gadgetMount.x + 6, y: gadgetMount.y + 10, z: 10 },
        color: '#94A3B8',
        width: 2.5,
      },
      {
        a: { x: gadgetMount.x + 6, y: gadgetMount.y, z: -7 },
        b: { x: gadgetMount.x + 6, y: gadgetMount.y + 10, z: -10 },
        color: '#94A3B8',
        width: 2.5,
      }
    );
  }

  // Add all 3D wheels (4 wheels, or 6 wheels for Titan 6x6!)
  for (const ax of axleXs) {
    addWheel3D(mesh, ax, wheelY, trackZ, wheelR, tireW, rim, accent, spinAngle);
    addWheel3D(mesh, ax, wheelY, -trackZ, wheelR, tireW, rim, accent, spinAngle);
  }

  return mesh;
}

/**
 * Interactive True 360° 3D Garage Showroom (plus instant 2D side-sprite toggle).
 * Renders bespoke sculpted multi-facet 3D meshes matching all 7 vehicles, active paint
 * skins, gadgets, 6-wheel Titan chassis, glowing studio turntable, and full finger/mouse
 * 360° orbit + pitch inspection at smooth 60 FPS with zero external 3D library overhead.
 */
export const Vehicle3DPreview: React.FC<Vehicle3DPreviewProps> = ({
  vehicleId,
  skinId,
  gadgetId,
  className = 'h-[108px] w-full sm:h-[120px]',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const orbitRef = useRef({
    yaw: 0.56, // Heroic 3/4 front-right showcase angle
    pitch: 0.24,
    velYaw: 0,
    autoOrbit: true,
    idleTimer: 0,
  });
  const draggingRef = useRef(false);
  const lastPtrRef = useRef({ x: 0, y: 0 });
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const viewModeRef = useRef<'3d' | '2d'>('3d');
  viewModeRef.current = viewMode;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cfg = applyVehicleSkin(VEHICLES[vehicleId], skinId);

    // Optional 2D sprite renderer kept lightweight for instant 2D toggle
    const sim = new GameSimulation(
      'highlands',
      vehicleId,
      { engine: 1, suspension: 1, tires: 1, fuel: 1, awd: 1 },
      gadgetId,
      { nitro: 1, magnet: 1, glider: 1 },
      undefined,
      0,
      'stages',
      skinId
    );
    const renderer2D = new GameRenderer();
    const baseBody = sim.body;
    const origX = baseBody.x;
    const origY = baseBody.y + 16;
    const rearLocalX = baseBody.rearWheel.worldX - origX;
    const rearLocalY = baseBody.rearWheel.worldY - origY;
    const frontLocalX = baseBody.frontWheel.worldX - origX;
    const frontLocalY = baseBody.frontWheel.worldY - origY;

    let rafId = 0;
    let t = 0;
    let prevNow = performance.now();

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;
      t += dt;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(160, Math.round(rect.width));
      const h = Math.max(88, Math.round(rect.height));
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const cx = w * 0.5;
      const floorY = h * 0.78;

      // 1. Studio Garage Bay Backdrop & Perspective Floor Grid
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, '#060D1A');
      bgGrad.addColorStop(0.65, '#0B172B');
      bgGrad.addColorStop(1, '#040912');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      const horizonY = h * 0.58;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.13)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(w, horizonY);
      for (let i = -4; i <= 4; i++) {
        ctx.moveTo(cx + i * 24, horizonY);
        ctx.lineTo(cx + i * 74, h);
      }
      ctx.stroke();

      // 2. Dual Sweeping Overhead Volumetric Studio Spotlights
      const sweep = Math.sin(t * 1.0) * 16;
      const spot1 = ctx.createLinearGradient(cx - 48 + sweep, 0, cx + 10, floorY);
      spot1.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
      spot1.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = spot1;
      ctx.beginPath();
      ctx.moveTo(cx - 70 + sweep, 0);
      ctx.lineTo(cx - 24 + sweep, 0);
      ctx.lineTo(cx + 56, floorY + 8);
      ctx.lineTo(cx - 48, floorY + 8);
      ctx.closePath();
      ctx.fill();

      const spot2 = ctx.createLinearGradient(cx + 52 - sweep, 0, cx - 8, floorY);
      spot2.addColorStop(0, `${cfg.accentColor}26`);
      spot2.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = spot2;
      ctx.beginPath();
      ctx.moveTo(cx + 28 - sweep, 0);
      ctx.lineTo(cx + 72 - sweep, 0);
      ctx.lineTo(cx + 42, floorY + 8);
      ctx.lineTo(cx - 58, floorY + 8);
      ctx.closePath();
      ctx.fill();

      // 3. Glowing 3D Studio Turntable Pedestal
      const orb = orbitRef.current;
      if (!draggingRef.current) {
        orb.yaw += orb.velYaw * dt;
        orb.velYaw *= Math.exp(-dt * 4.5);
        orb.idleTimer += dt;
        if (orb.autoOrbit && orb.idleTimer > 1.2) {
          orb.yaw += dt * 0.52;
        }
      }

      const pedRx = Math.min(w * 0.44, 96);
      const pedRy = Math.max(12, Math.min(24, pedRx * Math.sin(Math.max(0.18, orb.pitch)) * 0.65));

      ctx.fillStyle = '#0D1A2E';
      ctx.beginPath();
      ctx.ellipse(cx, floorY + 5, pedRx, pedRy, 0, 0, Math.PI * 2);
      ctx.fill();

      const discGrad = ctx.createRadialGradient(cx, floorY - 2, 6, cx, floorY, pedRx);
      discGrad.addColorStop(0, 'rgba(56, 189, 248, 0.30)');
      discGrad.addColorStop(0.62, 'rgba(15, 29, 50, 0.92)');
      discGrad.addColorStop(1, 'rgba(8, 15, 27, 0.96)');
      ctx.fillStyle = discGrad;
      ctx.beginPath();
      ctx.ellipse(cx, floorY, pedRx, pedRy, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(cx, floorY, pedRx, pedRy, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating tech ticks synced to 3D turntable yaw!
      ctx.save();
      ctx.strokeStyle = `${cfg.accentColor}B8`;
      ctx.lineWidth = 1.4;
      for (let k = 0; k < 12; k++) {
        const a0 = (k / 12) * Math.PI * 2 + orb.yaw;
        const a1 = a0 + 0.14;
        ctx.beginPath();
        ctx.ellipse(cx, floorY, pedRx * 0.84, pedRy * 0.82, 0, a0, a1);
        ctx.stroke();
      }
      ctx.restore();

      if (viewModeRef.current === '2d') {
        // Exact 2D side-view mode for players who want to compare side art
        const scale =
          vehicleId === 'monster' || vehicleId === 'desert_beast' || vehicleId === 'titan_6x6'
            ? Math.min(0.84, w / 238)
            : Math.min(0.98, w / 215);
        const idleBounce = Math.sin(t * 6.5) * 1.1;
        ctx.save();
        ctx.translate(cx, floorY - 26 * scale);
        ctx.scale(scale, scale);

        ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
        ctx.beginPath();
        ctx.ellipse(0, 29, 64, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();

        baseBody.x = 0;
        baseBody.y = -18 + idleBounce;
        baseBody.angle = Math.sin(t * 3.2) * 0.014;
        baseBody.rearWheel.worldX = rearLocalX;
        baseBody.rearWheel.worldY = rearLocalY;
        baseBody.frontWheel.worldX = frontLocalX;
        baseBody.frontWheel.worldY = frontLocalY;
        baseBody.rearWheel.spinAngle = t * 2.2;
        baseBody.frontWheel.spinAngle = t * 2.2;
        baseBody.gliderDeploy = gadgetId === 'glider' ? 0.85 : 0;
        baseBody.nitroActive = false;

        renderer2D.drawVehicle(
          ctx,
          baseBody,
          cfg,
          gadgetId,
          t,
          false,
          skinId,
          1,
          1,
          '#7DD3FC',
          'normal',
          0,
          cfg.accentColor
        );
        ctx.restore();
      } else {
        // TRUE SCULPTED 360° 3D ORBIT PROJECTION
        const mesh = buildVehicleMesh(vehicleId, cfg, gadgetId, t * 2.0);
        const cosY = Math.cos(orb.yaw);
        const sinY = Math.sin(orb.yaw);
        const cosP = Math.cos(orb.pitch);
        const sinP = Math.sin(orb.pitch);

        const camDist = 290;
        const focal = Math.min(w * 1.18, h * 2.55);
        const scaleFit =
          vehicleId === 'monster' || vehicleId === 'titan_6x6'
            ? 0.88
            : vehicleId === 'peak_rocket'
              ? 0.92
              : 0.98;
        const idleLift = Math.sin(t * 5.2) * 0.7;

        const transformPoint = (p: Vec3): { sx: number; sy: number; rz: number } => {
          const px = p.x * scaleFit;
          const py = (p.y + idleLift) * scaleFit;
          const pz = p.z * scaleFit;

          // Rotate around Y (full 360° yaw)
          const rx = px * cosY - pz * sinY;
          const rz1 = px * sinY + pz * cosY;

          // Rotate around X (pitch view angle)
          const ry = py * cosP - rz1 * sinP;
          const rz = py * sinP + rz1 * cosP;

          const denom = Math.max(40, camDist - rz);
          const persp = focal / denom;
          return {
            sx: cx + rx * persp,
            sy: floorY - ry * persp,
            rz,
          };
        };

        // Soft 3D oriented contact shadow ellipse on the turntable
        const shadowRx = Math.min(pedRx * 0.74, (44 + Math.abs(cosY) * 20) * (focal / camDist));
        const shadowRy = Math.max(7, pedRy * 0.56);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
        ctx.beginPath();
        ctx.ellipse(cx, floorY + 1, shadowRx, shadowRy, 0, 0, Math.PI * 2);
        ctx.fill();

        // Dynamic 3D Headlight Beam Pool projecting across the turntable floor along vehicle nose direction
        const noseStart = transformPoint({ x: 46, y: 12, z: 0 });
        const beamTip = transformPoint({ x: 112, y: 2, z: 0 });
        const beamGrad = ctx.createRadialGradient(
          noseStart.sx,
          noseStart.sy + 6,
          2,
          beamTip.sx,
          beamTip.sy + 4,
          44
        );
        const beamColor = vehicleId === 'cyber_gt' || vehicleId === 'peak_rocket' ? '56, 189, 248' : '254, 240, 138';
        beamGrad.addColorStop(0, `rgba(${beamColor}, 0.28)`);
        beamGrad.addColorStop(1, `rgba(${beamColor}, 0)`);
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.ellipse(
          (noseStart.sx + beamTip.sx) * 0.5,
          floorY - 1,
          Math.max(16, Math.abs(beamTip.sx - noseStart.sx) * 0.75 + 14),
          Math.max(6, pedRy * 0.5),
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();

        // Key light direction (slightly above & front-right of viewer)
        const lx = 0.36;
        const ly = 0.84;
        const lz = 0.41;

        interface RenderItem {
          depth: number;
          draw: () => void;
        }
        const drawList: RenderItem[] = [];

        // Project & shade sculpted faces
        for (let i = 0; i < mesh.faces.length; i++) {
          const face = mesh.faces[i];
          const proj: { sx: number; sy: number; rz: number }[] = [];
          let sumZ = 0;

          // Transform vertices into view space for accurate lighting & painter sort
          const rotPts: Vec3[] = [];
          for (let j = 0; j < face.pts.length; j++) {
            const p = face.pts[j];
            const px = p.x * scaleFit;
            const py = (p.y + idleLift) * scaleFit;
            const pz = p.z * scaleFit;
            const rx = px * cosY - pz * sinY;
            const rz1 = px * sinY + pz * cosY;
            const ry = py * cosP - rz1 * sinP;
            const rz = py * sinP + rz1 * cosP;
            rotPts.push({ x: rx, y: ry, z: rz });

            const denom = Math.max(40, camDist - rz);
            const persp = focal / denom;
            proj.push({ sx: cx + rx * persp, sy: floorY - ry * persp, rz });
            sumZ += rz;
          }

          // Compute rotated face normal for studio directional lighting
          const v0 = rotPts[0];
          const v1 = rotPts[1];
          const v2 = rotPts[2];
          const ux = v1.x - v0.x;
          const uy = v1.y - v0.y;
          const uz = v1.z - v0.z;
          const vx = v2.x - v0.x;
          const vy = v2.y - v0.y;
          const vz = v2.z - v0.z;
          let nx = uy * vz - uz * vy;
          let ny = uz * vx - ux * vz;
          let nz = ux * vy - uy * vx;
          const nLen = Math.hypot(nx, ny, nz) || 1;
          nx /= nLen;
          ny /= nLen;
          nz /= nLen;

          if (!face.doubleSided && nz < -0.05) continue;
          // Ensure normal points toward viewer for double-sided faces so lighting is crisp on both sides
          if (nz < 0) {
            nx = -nx;
            ny = -ny;
            nz = -nz;
          }

          const ndotl = Math.max(0, nx * lx + ny * ly + nz * lz);
          const rimFactor = Math.pow(Math.max(0, 1 - nz), 2) * 0.16;
          const lightFactor = face.emissive ? 1 : 0.44 + ndotl * 0.68 + rimFactor;
          const spec = face.emissive ? 0 : Math.pow(ndotl, 6) * (face.gloss ?? 0.22);
          const fill = face.emissive ? face.color : shadeHex(face.color, lightFactor, spec);

          drawList.push({
            depth: sumZ / face.pts.length,
            draw: () => {
              ctx.beginPath();
              ctx.moveTo(proj[0].sx, proj[0].sy);
              for (let k = 1; k < proj.length; k++) {
                ctx.lineTo(proj[k].sx, proj[k].sy);
              }
              ctx.closePath();
              ctx.fillStyle = fill;
              ctx.fill();
              if (face.stroke) {
                ctx.strokeStyle = face.stroke;
                ctx.lineWidth = face.strokeWidth ?? 0.85;
                ctx.lineJoin = 'round';
                ctx.stroke();
              }
            },
          });
        }

        // Project 3D tubes (rollcage, exhaust stacks, coil springs, alloy wheel spokes)
        for (let i = 0; i < mesh.tubes.length; i++) {
          const tube = mesh.tubes[i];
          const pa = transformPoint(tube.a);
          const pb = transformPoint(tube.b);
          const avgZ = (pa.rz + pb.rz) * 0.5 + 1.5;
          drawList.push({
            depth: avgZ,
            draw: () => {
              ctx.save();
              ctx.lineCap = 'round';
              ctx.strokeStyle = 'rgba(5, 10, 20, 0.72)';
              ctx.lineWidth = tube.width + 1.4;
              ctx.beginPath();
              ctx.moveTo(pa.sx, pa.sy);
              ctx.lineTo(pb.sx, pb.sy);
              ctx.stroke();

              ctx.strokeStyle = tube.color;
              ctx.lineWidth = tube.width;
              ctx.beginPath();
              ctx.moveTo(pa.sx, pa.sy);
              ctx.lineTo(pb.sx, pb.sy);
              ctx.stroke();
              ctx.restore();
            },
          });
        }

        // Painter's algorithm: draw farthest depth first
        drawList.sort((a, b) => a.depth - b.depth);
        for (let i = 0; i < drawList.length; i++) {
          drawList[i].draw();
        }
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(drawFrame);
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [vehicleId, skinId, gadgetId]);

  return (
    <div
      className="relative select-none touch-none overflow-hidden"
      data-testid="garage-3d-turntable"
      onPointerDown={(e) => {
        draggingRef.current = true;
        orbitRef.current.idleTimer = 0;
        orbitRef.current.velYaw = 0;
        lastPtrRef.current = { x: e.clientX, y: e.clientY };
        (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        const dx = e.clientX - lastPtrRef.current.x;
        const dy = e.clientY - lastPtrRef.current.y;
        lastPtrRef.current = { x: e.clientX, y: e.clientY };
        const orb = orbitRef.current;
        orb.yaw += dx * 0.015;
        orb.velYaw = dx * 0.14;
        orb.pitch = Math.max(-0.08, Math.min(0.62, orb.pitch + dy * 0.008));
        orb.idleTimer = 0;
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        try {
          (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
    >
      <canvas
        ref={canvasRef}
        className={`${className} cursor-grab active:cursor-grabbing`}
        aria-label={`معرض ثلاثي الأبعاد 360 درجة ${VEHICLES[vehicleId].name}`}
      />

      {/* Interactive 360° hint + 3D / 2D instant toggle */}
      <div className="pointer-events-none absolute bottom-1 right-1.5 rounded bg-slate-950/65 px-1.5 py-0.5 text-[8px] font-bold text-slate-300">
        {viewMode === '3d' ? 'اسحب للتدوير 360°' : 'عرض جانبي 2D'}
      </div>

      <button
        type="button"
        data-testid="garage-view-mode-toggle"
        onClick={(e) => {
          e.stopPropagation();
          setViewMode((prev) => (prev === '3d' ? '2d' : '3d'));
        }}
        title="تبديل العرض 3D / 2D"
        aria-label="تبديل العرض 3D / 2D"
        className="absolute bottom-1 left-1.5 flex items-center gap-1 rounded bg-slate-950/80 px-1.5 py-0.5 text-[8px] font-black text-sky-300 ring-1 ring-sky-400/45 transition-all hover:bg-sky-500/20 hover:text-white active:scale-95"
      >
        <span>{viewMode === '3d' ? '↻ 360° 3D' : '2D'}</span>
      </button>
    </div>
  );
};
