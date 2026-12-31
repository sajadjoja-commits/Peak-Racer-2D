import React, { useEffect, useRef } from 'react';
import { applyVehicleSkin, VEHICLES } from '../game/progression';
import type { GadgetId, VehicleId, VehicleSkinId } from '../game/types';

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
  verts: Vec3[];
  color: string;
  stroke?: string;
  emissive?: boolean;
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r},${g},${b})`;
}

/**
 * Adds an axis-aligned 3D box (optionally tapered at top) centered at (cx, cy, cz)
 * with dimensions (w along X length, h along Y height, d along Z width).
 */
function pushBox(
  faces: Face3D[],
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  color: string,
  topTaperX = 1,
  topTaperZ = 1,
  emissive = false
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const hd = d * 0.5;
  const thw = hw * topTaperX;
  const thd = hd * topTaperZ;

  // Bottom 4 (y = cy - hh) & Top 4 (y = cy + hh) in Y-up 3D coords
  const b0: Vec3 = { x: cx - hw, y: cy - hh, z: cz - hd };
  const b1: Vec3 = { x: cx + hw, y: cy - hh, z: cz - hd };
  const b2: Vec3 = { x: cx + hw, y: cy - hh, z: cz + hd };
  const b3: Vec3 = { x: cx - hw, y: cy - hh, z: cz + hd };

  const t0: Vec3 = { x: cx - thw, y: cy + hh, z: cz - thd };
  const t1: Vec3 = { x: cx + thw, y: cy + hh, z: cz - thd };
  const t2: Vec3 = { x: cx + thw, y: cy + hh, z: cz + thd };
  const t3: Vec3 = { x: cx - thw, y: cy + hh, z: cz + thd };

  // 6 outward-facing quads
  faces.push({ verts: [t0, t1, t2, t3], color, emissive }); // Top (+Y)
  faces.push({ verts: [b3, b2, b1, b0], color, emissive }); // Bottom (-Y)
  faces.push({ verts: [b1, b2, t2, t1], color, emissive }); // Front (+X)
  faces.push({ verts: [b3, b0, t0, t3], color, emissive }); // Rear (-X)
  faces.push({ verts: [b2, b3, t3, t2], color, emissive }); // Right (+Z)
  faces.push({ verts: [b0, b1, t1, t0], color, emissive }); // Left (-Z)
}

/**
 * Adds a 3D cylindrical wheel centered at (cx, cy, cz) with radius r and tire thickness thick along Z.
 */
function pushWheel(
  faces: Face3D[],
  cx: number,
  cy: number,
  cz: number,
  r: number,
  thick: number,
  rimColor: string
): void {
  const segs = 10;
  const hz = thick * 0.5;
  const frontRing: Vec3[] = [];
  const backRing: Vec3[] = [];
  const rimFront: Vec3[] = [];
  const rimBack: Vec3[] = [];

  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    frontRing.push({ x: cx + ca * r, y: cy + sa * r, z: cz + hz });
    backRing.push({ x: cx + ca * r, y: cy + sa * r, z: cz - hz });
    rimFront.push({ x: cx + ca * r * 0.56, y: cy + sa * r * 0.56, z: cz + hz + 0.025 });
    rimBack.push({ x: cx + ca * r * 0.56, y: cy + sa * r * 0.56, z: cz - hz - 0.025 });
  }

  // Outer tread bands
  for (let i = 0; i < segs; i++) {
    const next = (i + 1) % segs;
    faces.push({
      verts: [frontRing[i], frontRing[next], backRing[next], backRing[i]],
      color: i % 2 === 0 ? '#1E293B' : '#0F172A',
    });
  }
  // Outer & inner tire faces + alloy rims
  faces.push({ verts: frontRing, color: '#1E293B' });
  faces.push({ verts: [...backRing].reverse(), color: '#1E293B' });
  faces.push({ verts: rimFront, color: rimColor });
  faces.push({ verts: [...rimBack].reverse(), color: rimColor });
}

function buildVehicleMesh(vehicleId: VehicleId, skinId: VehicleSkinId, gadgetId: GadgetId): Face3D[] {
  const cfg = applyVehicleSkin(VEHICLES[vehicleId], skinId);
  const p = cfg.primaryColor;
  const s = cfg.secondaryColor;
  const a = cfg.accentColor;
  const faces: Face3D[] = [];

  const isMonster = vehicleId === 'monster';
  const isRally = vehicleId === 'rally';
  const isBeast = vehicleId === 'desert_beast';
  const isRocket = vehicleId === 'peak_rocket';

  const bodyLen = isRocket ? 2.55 : isMonster ? 2.15 : isBeast ? 2.28 : 2.1;
  const bodyW = isMonster ? 1.38 : isRocket ? 1.12 : 1.24;
  const wheelR = isMonster ? 0.54 : isBeast ? 0.44 : isRocket ? 0.36 : 0.4;
  const wheelThick = isMonster ? 0.36 : 0.26;
  const wheelY = -0.34;
  const bodyY = isMonster ? 0.22 : isRocket ? -0.02 : 0.04;
  const axleX = bodyLen * 0.34;
  const axleZ = bodyW * 0.54;

  // 4 true 3D wheels
  pushWheel(faces, -axleX, wheelY, axleZ, wheelR, wheelThick, a);
  pushWheel(faces, axleX, wheelY, axleZ, wheelR, wheelThick, a);
  pushWheel(faces, -axleX, wheelY, -axleZ, wheelR, wheelThick, a);
  pushWheel(faces, axleX, wheelY, -axleZ, wheelR, wheelThick, a);

  // Underbody skid plate & axles
  pushBox(faces, 0, bodyY - 0.22, 0, bodyLen * 0.86, 0.14, bodyW * 0.72, '#1E293B');

  // Main chassis hull
  pushBox(
    faces,
    0,
    bodyY,
    0,
    bodyLen,
    isMonster ? 0.46 : isRocket ? 0.34 : 0.4,
    bodyW,
    p,
    isRocket ? 0.84 : 0.94,
    0.94
  );

  // Accent racing stripe along hood/side
  pushBox(faces, bodyLen * 0.18, bodyY + 0.19, 0, bodyLen * 0.42, 0.06, bodyW * 0.36, a);

  // Sculpted cabin / cockpit canopy
  const cabX = isRocket ? -0.14 : -0.12;
  const cabLen = isMonster ? 0.92 : isRally ? 1.02 : isRocket ? 1.1 : 0.96;
  const cabH = isRocket ? 0.34 : 0.46;
  pushBox(
    faces,
    cabX,
    bodyY + 0.34,
    0,
    cabLen,
    cabH,
    bodyW * 0.8,
    s,
    0.72,
    0.84
  );

  // Tinted anime windshield glass + rear window
  pushBox(
    faces,
    cabX + cabLen * 0.18,
    bodyY + 0.36,
    0,
    cabLen * 0.68,
    cabH * 0.66,
    bodyW * 0.83,
    '#38BDF8',
    0.76,
    0.96
  );

  // Vehicle-specific 3D silhouette accessories
  if (isRally || isRocket) {
    // Aero rear wing spoiler
    pushBox(faces, -bodyLen * 0.44, bodyY + 0.44, 0, 0.28, 0.07, bodyW * 1.08, a);
    pushBox(faces, -bodyLen * 0.44, bodyY + 0.28, bodyW * 0.32, 0.14, 0.28, 0.06, s);
    pushBox(faces, -bodyLen * 0.44, bodyY + 0.28, -bodyW * 0.32, 0.14, 0.28, 0.06, s);
  }
  if (isBeast) {
    // Golden PRO Rollcage roof rack + front bullbar
    pushBox(faces, cabX, bodyY + 0.6, 0, cabLen * 0.72, 0.08, bodyW * 0.72, '#FACC15');
    pushBox(faces, bodyLen * 0.52, bodyY - 0.02, 0, 0.14, 0.26, bodyW * 0.88, '#FACC15');
  }
  if (isMonster) {
    // Twin vertical chrome exhaust stacks behind cab
    pushBox(faces, -0.58, bodyY + 0.42, 0.38, 0.11, 0.58, 0.11, '#CBD5E1');
    pushBox(faces, -0.58, bodyY + 0.42, -0.38, 0.11, 0.58, 0.11, '#CBD5E1');
  }
  if (isRocket || gadgetId === 'nitro') {
    // Glowing cyan rear nitro/rocket thruster pods
    pushBox(faces, -bodyLen * 0.52, bodyY + 0.04, 0.24, 0.24, 0.18, 0.2, '#334155');
    pushBox(faces, -bodyLen * 0.52, bodyY + 0.04, -0.24, 0.24, 0.18, 0.2, '#334155');
    pushBox(faces, -bodyLen * 0.64, bodyY + 0.04, 0.24, 0.06, 0.13, 0.14, '#38BDF8', 1, 1, true);
    pushBox(faces, -bodyLen * 0.64, bodyY + 0.04, -0.24, 0.06, 0.13, 0.14, '#38BDF8', 1, 1, true);
  }
  if (gadgetId === 'glider') {
    // Deployable side aero glider winglets
    pushBox(faces, -0.1, bodyY + 0.1, bodyW * 0.76, 0.74, 0.05, 0.56, '#38BDF8', 0.7, 1);
    pushBox(faces, -0.1, bodyY + 0.1, -bodyW * 0.76, 0.74, 0.05, 0.56, '#38BDF8', 0.7, 1);
  }

  // Headlights (+X front) & Taillights (-X rear)
  pushBox(faces, bodyLen * 0.51, bodyY + 0.02, bodyW * 0.3, 0.06, 0.12, 0.2, '#FEF08A', 1, 1, true);
  pushBox(faces, bodyLen * 0.51, bodyY + 0.02, -bodyW * 0.3, 0.06, 0.12, 0.2, '#FEF08A', 1, 1, true);
  pushBox(faces, -bodyLen * 0.51, bodyY + 0.04, bodyW * 0.34, 0.05, 0.1, 0.18, '#EF4444', 1, 1, true);
  pushBox(faces, -bodyLen * 0.51, bodyY + 0.04, -bodyW * 0.34, 0.05, 0.1, 0.18, '#EF4444', 1, 1, true);

  return faces;
}

export const Vehicle3DPreview: React.FC<Vehicle3DPreviewProps> = ({
  vehicleId,
  skinId,
  gadgetId,
  className = 'h-[104px] w-full sm:h-[116px]',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const yawRef = useRef(0.62);
  const pitchRef = useRef(0.24);
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const lastYRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const faces = buildVehicleMesh(vehicleId, skinId, gadgetId);
    const vehicleAccent = applyVehicleSkin(VEHICLES[vehicleId], skinId).accentColor;
    let rafId = 0;
    let prevTime = performance.now();

    const lightDir = { x: 0.48, y: 0.78, z: 0.4 };
    const lightLen = Math.hypot(lightDir.x, lightDir.y, lightDir.z);
    lightDir.x /= lightLen;
    lightDir.y /= lightLen;
    lightDir.z /= lightLen;

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;

      if (!draggingRef.current) {
        yawRef.current += dt * 0.65;
      }

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(120, Math.round(rect.width));
      const h = Math.max(70, Math.round(rect.height));
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const cx = w * 0.5;
      const cy = h * 0.54;
      const yaw = yawRef.current;
      const pitch = pitchRef.current;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);

      const fov = Math.min(w, h) * 2.15;
      const camDist = 5.0;

      const project = (v: Vec3) => {
        // Rotate around Y (yaw)
        const x1 = v.x * cosY - v.z * sinY;
        const z1 = v.x * sinY + v.z * cosY;
        // Rotate around X (pitch)
        const y2 = v.y * cosP - z1 * sinP;
        const z2 = v.y * sinP + z1 * cosP;
        const depth = camDist - z2;
        const scale = fov / Math.max(1.2, depth);
        return {
          sx: cx + x1 * scale,
          sy: cy - y2 * scale,
          z: z2,
          rx: x1,
          ry: y2,
          rz: z2,
        };
      };

      // 1. Glowing 3D Studio Turntable Pedestal Disc underneath wheels
      const pedY = -0.82;
      const pedR = 1.62;
      const pedOuter: { sx: number; sy: number }[] = [];
      const pedInner: { sx: number; sy: number }[] = [];
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2;
        pedOuter.push(project({ x: Math.cos(ang) * pedR, y: pedY, z: Math.sin(ang) * pedR }));
        pedInner.push(project({ x: Math.cos(ang) * pedR * 0.72, y: pedY, z: Math.sin(ang) * pedR * 0.72 }));
      }
      ctx.beginPath();
      pedOuter.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.sx, pt.sy) : ctx.lineTo(pt.sx, pt.sy)));
      ctx.closePath();
      const pedGrad = ctx.createRadialGradient(cx, cy + h * 0.2, 6, cx, cy + h * 0.2, w * 0.44);
      pedGrad.addColorStop(0, 'rgba(56, 189, 248, 0.26)');
      pedGrad.addColorStop(0.65, 'rgba(15, 23, 42, 0.75)');
      pedGrad.addColorStop(1, 'rgba(15, 23, 42, 0.1)');
      ctx.fillStyle = pedGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.58)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Inner spinning ring highlight
      ctx.beginPath();
      pedInner.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.sx, pt.sy) : ctx.lineTo(pt.sx, pt.sy)));
      ctx.closePath();
      ctx.strokeStyle = `${vehicleAccent}88`;
      ctx.lineWidth = 1.1;
      ctx.setLineDash([6, 5]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Soft contact shadow ellipse under chassis
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + h * 0.2, w * 0.26, h * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2. Transform, back-face cull & Painter's-sort all 3D faces
      const renderList: {
        pts: { sx: number; sy: number }[];
        avgZ: number;
        fill: string;
        stroke: string;
      }[] = [];

      for (let i = 0; i < faces.length; i++) {
        const f = faces[i];
        const projVerts = f.verts.map(project);
        const p0 = projVerts[0];
        const p1 = projVerts[1];
        const p2 = projVerts[2];

        // Screen-space winding check (cull back-facing polygons)
        const cross2d =
          (p1.sx - p0.sx) * (p2.sy - p0.sy) - (p1.sy - p0.sy) * (p2.sx - p0.sx);
        if (cross2d > 0) continue;

        // 3D rotated face normal for directional studio lighting
        const ux = p1.rx - p0.rx;
        const uy = p1.ry - p0.ry;
        const uz = p1.rz - p0.rz;
        const vx = p2.rx - p0.rx;
        const vy = p2.ry - p0.ry;
        const vz = p2.rz - p0.rz;
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        const ndl = Math.max(0, (nx * lightDir.x + ny * lightDir.y + nz * lightDir.z) / nLen);

        // Anime stepped cel-shading lighting ramp
        const shade = f.emissive ? 1.15 : ndl > 0.58 ? 1.12 : ndl > 0.22 ? 0.88 : 0.62;
        let zSum = 0;
        for (let k = 0; k < projVerts.length; k++) zSum += projVerts[k].z;

        renderList.push({
          pts: projVerts,
          avgZ: zSum / projVerts.length,
          fill: shadeHex(f.color, shade),
          stroke: f.emissive ? f.color : '#090E17',
        });
      }

      // Painter's sort: draw farthest (smallest z) first
      renderList.sort((a, b) => a.avgZ - b.avgZ);

      ctx.lineJoin = 'round';
      for (let i = 0; i < renderList.length; i++) {
        const item = renderList[i];
        ctx.beginPath();
        for (let k = 0; k < item.pts.length; k++) {
          const pt = item.pts[k];
          if (k === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.closePath();
        ctx.fillStyle = item.fill;
        ctx.fill();
        ctx.strokeStyle = item.stroke;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [vehicleId, skinId, gadgetId]);

  return (
    <div
      className="relative select-none touch-none"
      data-testid="garage-3d-turntable"
      onPointerDown={(e) => {
        draggingRef.current = true;
        lastXRef.current = e.clientX;
        lastYRef.current = e.clientY;
        (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        const dx = e.clientX - lastXRef.current;
        const dy = e.clientY - lastYRef.current;
        lastXRef.current = e.clientX;
        lastYRef.current = e.clientY;
        yawRef.current += dx * 0.015;
        pitchRef.current = Math.max(0.06, Math.min(0.55, pitchRef.current + dy * 0.008));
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
        aria-label={`معاينة ثلاثية الأبعاد ${VEHICLES[vehicleId].name}`}
      />
      <span className="pointer-events-none absolute bottom-1 left-1.5 rounded bg-slate-950/70 px-1.5 py-0.5 text-[8px] font-black text-sky-300/90 ring-1 ring-sky-400/25">
        360° 3D
      </span>
    </div>
  );
};
