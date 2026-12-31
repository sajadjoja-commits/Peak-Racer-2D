import React, { useEffect, useRef, useState } from 'react';
import { GameSimulation } from '../game/physics';
import { applyVehicleSkin, VEHICLES } from '../game/progression';
import { GameRenderer } from '../game/renderer';
import type { GadgetId, VehicleId, VehicleSkinId } from '../game/types';

interface Vehicle3DPreviewProps {
  vehicleId: VehicleId;
  skinId: VehicleSkinId;
  gadgetId: GadgetId;
  className?: string;
}

/**
 * Interactive 2.5D/3D Garage Showroom Stage rendering the EXACT driven vehicle
 * (`GameRenderer.drawVehicle`) with active paint skin, decals, gadgets, live
 * suspension purr, spinning wheels, volumetric studio spotlights, glowing 3D
 * turntable disc, and interactive touch/mouse 3D perspective tilt + flip.
 */
export const Vehicle3DPreview: React.FC<Vehicle3DPreviewProps> = ({
  vehicleId,
  skinId,
  gadgetId,
  className = 'h-[98px] w-full sm:h-[108px]',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const tiltRef = useRef({ rotY: 0, rotX: 0, targetY: 0, targetX: 0 });
  const draggingRef = useRef(false);
  const lastPtrRef = useRef({ x: 0, y: 0 });
  const [flipped, setFlipped] = useState(false);
  const flippedRef = useRef(false);
  flippedRef.current = flipped;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cfg = applyVehicleSkin(VEHICLES[vehicleId], skinId);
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
    const renderer = new GameRenderer();

    // Base local coordinates of exact physics body centered at origin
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

      // Smooth 3D interactive tilt & gentle studio breathing when idle
      const tl = tiltRef.current;
      if (!draggingRef.current) {
        tl.targetY = Math.sin(t * 0.9) * 11;
        tl.targetX = 4 + Math.cos(t * 0.7) * 2.5;
      }
      const ease = 1 - Math.exp(-dt * 8);
      tl.rotY += (tl.targetY - tl.rotY) * ease;
      tl.rotX += (tl.targetX - tl.rotX) * ease;

      if (stageRef.current) {
        stageRef.current.style.transform = `perspective(640px) rotateY(${tl.rotY.toFixed(
          2
        )}deg) rotateX(${tl.rotX.toFixed(2)}deg)`;
      }

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(150, Math.round(rect.width));
      const h = Math.max(76, Math.round(rect.height));
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const cx = w * 0.5;
      const floorY = h * 0.8;

      // 1. Studio Garage Bay Backdrop & Perspective Floor Grid
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, '#070E1A');
      bgGrad.addColorStop(0.68, '#0B1628');
      bgGrad.addColorStop(1, '#050A13');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle horizon divider + receding perspective garage floor lines
      const horizonY = h * 0.63;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(w, horizonY);
      for (let i = -4; i <= 4; i++) {
        ctx.moveTo(cx + i * 24, horizonY);
        ctx.lineTo(cx + i * 68, h);
      }
      ctx.stroke();

      // 2. Dual Sweeping Overhead Volumetric Studio Spotlights
      const sweep = Math.sin(t * 1.1) * 18;
      const spot1 = ctx.createLinearGradient(cx - 50 + sweep, 0, cx + 10, floorY);
      spot1.addColorStop(0, 'rgba(56, 189, 248, 0.20)');
      spot1.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = spot1;
      ctx.beginPath();
      ctx.moveTo(cx - 72 + sweep, 0);
      ctx.lineTo(cx - 28 + sweep, 0);
      ctx.lineTo(cx + 58, floorY + 8);
      ctx.lineTo(cx - 48, floorY + 8);
      ctx.closePath();
      ctx.fill();

      const spot2 = ctx.createLinearGradient(cx + 56 - sweep, 0, cx - 8, floorY);
      spot2.addColorStop(0, `${cfg.accentColor}26`);
      spot2.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = spot2;
      ctx.beginPath();
      ctx.moveTo(cx + 32 - sweep, 0);
      ctx.lineTo(cx + 76 - sweep, 0);
      ctx.lineTo(cx + 42, floorY + 8);
      ctx.lineTo(cx - 60, floorY + 8);
      ctx.closePath();
      ctx.fill();

      // 3. Glowing 3D Studio Turntable Pedestal Disc under the exact vehicle
      const pedRx = Math.min(w * 0.44, 98);
      const pedRy = 13.5;

      // Pedestal cylindrical rim thickness (3D beveled edge)
      ctx.fillStyle = '#0F1C30';
      ctx.beginPath();
      ctx.ellipse(cx, floorY + 4.5, pedRx, pedRy, 0, 0, Math.PI * 2);
      ctx.fill();

      // Top turntable metallic surface
      const discGrad = ctx.createRadialGradient(cx, floorY - 2, 6, cx, floorY, pedRx);
      discGrad.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
      discGrad.addColorStop(0.62, 'rgba(15, 29, 50, 0.92)');
      discGrad.addColorStop(1, 'rgba(9, 17, 30, 0.95)');
      ctx.fillStyle = discGrad;
      ctx.beginPath();
      ctx.ellipse(cx, floorY, pedRx, pedRy, 0, 0, Math.PI * 2);
      ctx.fill();

      // Outer glowing neon ring
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(cx, floorY, pedRx, pedRy, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Animated rotating segmented tech ticks around 3D pedestal
      ctx.save();
      ctx.strokeStyle = `${cfg.accentColor}B0`;
      ctx.lineWidth = 1.4;
      for (let k = 0; k < 12; k++) {
        const a0 = (k / 12) * Math.PI * 2 + t * 0.75;
        const a1 = a0 + 0.14;
        ctx.beginPath();
        ctx.ellipse(cx, floorY, pedRx * 0.82, pedRy * 0.78, 0, a0, a1);
        ctx.stroke();
      }
      ctx.restore();

      // 4. Exact Driven Vehicle (100% authentic anime art + live engine idle purr & spinning wheels)
      const scale =
        vehicleId === 'monster' || vehicleId === 'desert_beast'
          ? Math.min(0.86, w / 235)
          : Math.min(0.98, w / 215);
      const idleBounce = Math.sin(t * 6.5) * 1.15;
      const idlePitch = Math.sin(t * 3.2) * 0.014;
      const dirSign = flippedRef.current ? -1 : 1;

      ctx.save();
      ctx.translate(cx, floorY - 26 * scale);
      ctx.scale(scale * dirSign, scale);

      // Soft contact shadow directly under the vehicle on the turntable
      ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
      ctx.beginPath();
      ctx.ellipse(0, 29, 64, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle headlight beam cone projecting across the showroom floor
      const beamGrad = ctx.createLinearGradient(44, -4, 128, 12);
      beamGrad.addColorStop(0, 'rgba(254, 240, 138, 0.34)');
      beamGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(46, -12);
      ctx.lineTo(132, -2);
      ctx.lineTo(126, 26);
      ctx.lineTo(46, 4);
      ctx.closePath();
      ctx.fill();

      // Animate exact body state (gentle spring purr + slow wheel roll on dyno)
      baseBody.x = 0;
      baseBody.y = -18 + idleBounce;
      baseBody.angle = idlePitch;
      baseBody.rearWheel.worldX = rearLocalX;
      baseBody.rearWheel.worldY = rearLocalY;
      baseBody.frontWheel.worldX = frontLocalX;
      baseBody.frontWheel.worldY = frontLocalY;
      baseBody.rearWheel.spinAngle = t * 2.1;
      baseBody.frontWheel.spinAngle = t * 2.1;
      baseBody.gliderDeploy = gadgetId === 'glider' ? 0.85 : 0;
      baseBody.nitroActive = false;

      // Render the exact hand-crafted cel-shaded vehicle driven in races!
      renderer.drawVehicle(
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
        lastPtrRef.current = { x: e.clientX, y: e.clientY };
        (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        const dx = e.clientX - lastPtrRef.current.x;
        const dy = e.clientY - lastPtrRef.current.y;
        lastPtrRef.current = { x: e.clientX, y: e.clientY };
        const tl = tiltRef.current;
        tl.targetY = Math.max(-26, Math.min(26, tl.targetY + dx * 0.35));
        tl.targetX = Math.max(-10, Math.min(18, tl.targetX - dy * 0.25));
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
      <div
        ref={stageRef}
        className="w-full will-change-transform"
        style={{ transformStyle: 'preserve-3d' }}
      >
        <canvas
          ref={canvasRef}
          className={`${className} cursor-grab active:cursor-grabbing`}
          aria-label={`معرض ثلاثي الأبعاد ${VEHICLES[vehicleId].name}`}
        />
      </div>

      {/* Interactive Flip Direction Button to inspect both sides of the exact car */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setFlipped((prev) => !prev);
        }}
        title="عكس اتجاه العرض"
        aria-label="عكس اتجاه العرض"
        className="absolute bottom-1 left-1.5 flex items-center gap-1 rounded bg-slate-950/75 px-1.5 py-0.5 text-[8px] font-black text-sky-300 ring-1 ring-sky-400/35 transition-all hover:bg-sky-500/20 hover:text-white active:scale-95"
      >
        <span>⇄</span>
        <span>3D</span>
      </button>
    </div>
  );
};
