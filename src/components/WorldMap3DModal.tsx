import React, { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Home,
  Minus,
  Navigation,
  Plane,
  Plus,
  RotateCcw,
  ShieldAlert,
  Trees,
  Warehouse,
  X,
} from 'lucide-react';
import { WORLD3D_ZONES, World3DMapSnapshot } from '../city3d/engine3d';

interface WorldMap3DCanvasProps {
  snapshot: World3DMapSnapshot;
  width: number;
  height: number;
  zoom?: number;
  panX?: number;
  panZ?: number;
  interactive?: boolean;
  showLabels?: boolean;
}

const BRIDGE_ZS = [-122, -24, 24];
const ROAD_CENTERS = [-72, -24, 24];

export function drawWorld3DMap(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  snap: World3DMapSnapshot,
  zoom: number,
  centerX: number,
  centerZ: number,
  showLabels: boolean
) {
  const worldSpan = snap.worldLimit * 2;
  const baseScale = Math.min(w, h) / worldSpan;
  const scale = baseScale * zoom;

  const toSx = (wx: number) => w * 0.5 + (wx - centerX) * scale;
  const toSy = (wz: number) => h * 0.5 + (wz - centerZ) * scale;

  // Base terrain
  ctx.fillStyle = '#253528';
  ctx.fillRect(0, 0, w, h);

  // Subtle world boundary
  const bx1 = toSx(-snap.worldLimit);
  const by1 = toSy(-snap.worldLimit);
  const bSize = worldSpan * scale;
  ctx.fillStyle = '#2c3d2d';
  ctx.fillRect(bx1, by1, bSize, bSize);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(bx1, by1, bSize, bSize);

  const fillZone = (
    z: { xMin: number; xMax: number; zMin: number; zMax: number },
    fill: string,
    stroke?: string
  ) => {
    const x = toSx(z.xMin);
    const y = toSy(z.zMin);
    const zw = (z.xMax - z.xMin) * scale;
    const zh = (z.zMax - z.zMin) * scale;
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, zw, zh);
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.25;
      ctx.strokeRect(x, y, zw, zh);
    }
  };

  // Rural zone
  fillZone(WORLD3D_ZONES.rural, '#3d5230', 'rgba(163,230,53,0.35)');
  // City core
  fillZone(WORLD3D_ZONES.city, '#334155', 'rgba(148,163,184,0.45)');
  // Industrial area
  fillZone(WORLD3D_ZONES.industrial, '#3f3f46', 'rgba(251,146,60,0.45)');
  // Airport & Stunt Zone
  fillZone(WORLD3D_ZONES.airport, '#2d3748', 'rgba(56,189,248,0.45)');
  // Military Base (Army Cantt)
  fillZone(WORLD3D_ZONES.military, '#3b2424', 'rgba(248,113,113,0.85)');
  // Safe House Villa
  fillZone(WORLD3D_ZONES.safeHouse, '#14532d', 'rgba(74,222,128,0.85)');

  // River
  fillZone(WORLD3D_ZONES.river, '#0284c7', '#38bdf8');

  // City roads
  ctx.fillStyle = '#1e293b';
  const roadPx = Math.max(2, 14 * scale);
  for (const r of ROAD_CENTERS) {
    // North-South inside city
    ctx.fillRect(toSx(r) - roadPx * 0.5, toSy(-102), roadPx, 188 * scale);
    // East-West inside city
    ctx.fillRect(toSx(-102), toSy(r) - roadPx * 0.5, 144 * scale, roadPx);
  }
  // East Coastal Highway & South Rural Highway
  ctx.fillRect(toSx(92) - roadPx * 0.4, toSy(-178), roadPx * 0.8, 356 * scale);
  ctx.fillRect(toSx(-182), toSy(86) - roadPx * 0.4, 226 * scale, roadPx * 0.8);

  // Airport runway stripe
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(toSx(126), toSy(48), 22 * scale, 114 * scale);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = Math.max(1, 0.8 * scale);
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(toSx(137), toSy(52));
  ctx.lineTo(toSx(137), toSy(158));
  ctx.stroke();
  ctx.setLineDash([]);

  // Military runway stripe
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(toSx(110), toSy(-156), 54 * scale, 14 * scale);

  // Long Bridges over river
  ctx.fillStyle = '#64748b';
  for (const bz of BRIDGE_ZS) {
    ctx.fillRect(toSx(48), toSy(bz) - roadPx * 0.52, 46 * scale, roadPx * 1.04);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.strokeRect(toSx(48), toSy(bz) - roadPx * 0.52, 46 * scale, roadPx * 1.04);
  }

  // Vehicles
  for (const v of snap.vehicles) {
    const vx = toSx(v.x);
    const vy = toSy(v.z);
    if (vx < -6 || vx > w + 6 || vy < -6 || vy > h + 6) continue;
    const isMil = v.kind === 'tank' || v.kind === 'jet' || v.kind === 'heli' || v.kind === 'jeep';
    ctx.fillStyle = v.isPolice
      ? '#38bdf8'
      : isMil
        ? '#f97316'
        : v.kind === 'sports'
          ? '#fb7185'
          : '#facc15';
    const dot = Math.max(2, (isMil ? 3.4 : 2.3) * Math.min(1.5, zoom * 0.65));
    ctx.fillRect(vx - dot * 0.5, vy - dot * 0.5, dot, dot);
  }

  // Army soldiers inside base
  ctx.fillStyle = '#ef4444';
  for (const s of snap.soldiers) {
    const sx = toSx(s.x);
    const sy = toSy(s.z);
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(1.8, 2.2), 0, Math.PI * 2);
    ctx.fill();
  }

  // Zone Labels (full map only)
  if (showLabels) {
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const drawLabel = (text: string, wx: number, wz: number, color: string) => {
      const lx = toSx(wx);
      const ly = toSy(wz);
      ctx.fillStyle = 'rgba(2,6,23,0.72)';
      const tw = ctx.measureText(text).width + 8;
      ctx.fillRect(lx - tw * 0.5, ly - 7, tw, 14);
      ctx.fillStyle = color;
      ctx.fillText(text, lx, ly + 0.5);
    };
    drawLabel('CITY', -30, -12, '#e2e8f0');
    drawLabel('ARMY CANTT', 137, -122, '#fca5a5');
    drawLabel('INDUSTRIAL', 137, -15, '#fdba74');
    drawLabel('AIRPORT & RAMPS', 137, 105, '#7dd3fc');
    drawLabel('SAFE HOUSE', -72, 122, '#86efac');
    drawLabel('RURAL HWY', -138, 125, '#bef264');
    drawLabel('BRIDGE', 69, -24, '#e0f2fe');
  }

  // World POIs (Bank, Gun Shop, Jewellery, Local Shops, Side Missions)
  if (snap.pois) {
    for (const p of snap.pois) {
      const px0 = toSx(p.x);
      const py0 = toSy(p.z);
      if (px0 < -10 || px0 > w + 10 || py0 < -10 || py0 > h + 10) continue;
      const r = showLabels ? 6.5 : 4.2;
      ctx.save();
      ctx.fillStyle = p.cooldownRemaining > 0 ? '#64748b' : p.color;
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px0, py0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const ch =
        p.kind === 'bank' ? 'B' : p.kind === 'gunshop' ? 'G' : p.kind === 'jewellery' ? 'J' : p.kind === 'shop' ? '$' : 'M';
      ctx.font = `900 ${showLabels ? 8 : 6}px system-ui, sans-serif`;
      ctx.fillStyle = '#020617';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ch, px0, py0 + 0.5);
      ctx.restore();
    }
  }

  // Active Side Mission Beacon
  if (snap.sideTarget) {
    const sx0 = toSx(snap.sideTarget.x);
    const sy0 = toSy(snap.sideTarget.z);
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.01);
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx0, sy0, (showLabels ? 8 : 5.5) + pulse * 3.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(sx0, sy0, showLabels ? 4 : 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Story Mission Waypoint Beacon (visible on BOTH MiniMap3D & Full WorldMap3DModal!)
  if (snap.waypoint) {
    const wx = toSx(snap.waypoint.x);
    const wy = toSy(snap.waypoint.z);
    const pad = 10;
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.008);
    const inside = wx >= pad && wx <= w - pad && wy >= pad && wy <= h - pad;

    if (inside) {
      ctx.save();
      ctx.strokeStyle = '#fde047';
      ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
      ctx.lineWidth = showLabels ? 2.4 : 2;
      ctx.beginPath();
      ctx.arc(wx, wy, (showLabels ? 10 : 7) + pulse * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(wx, wy, showLabels ? 5 : 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (showLabels) {
        const text = `★ ${snap.waypoint.label}`;
        ctx.font = '800 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const tw = ctx.measureText(text).width + 10;
        const ly = Math.max(14, wy - 19);
        ctx.fillStyle = 'rgba(69,26,3,0.9)';
        ctx.fillRect(wx - tw * 0.5, ly - 8, tw, 16);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1;
        ctx.strokeRect(wx - tw * 0.5, ly - 8, tw, 16);
        ctx.fillStyle = '#fef08a';
        ctx.fillText(text, wx, ly + 0.5);
      }
      ctx.restore();
    } else if (!showLabels) {
      // Edge indicator arrow on MiniMap3D so player always sees mission direction
      const ang = Math.atan2(wy - h * 0.5, wx - w * 0.5);
      const ex = Math.max(pad, Math.min(w - pad, w * 0.5 + Math.cos(ang) * (w * 0.5 - pad)));
      const ey = Math.max(pad, Math.min(h - pad, h * 0.5 + Math.sin(ang) * (h * 0.5 - pad)));
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-4, -4.5);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-4, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // Player directional arrow
  const px = toSx(snap.playerX);
  const py = toSy(snap.playerZ);
  const heading = Math.atan2(Math.cos(snap.playerYaw), Math.sin(snap.playerYaw));
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(heading);
  const sz = showLabels ? 7.5 : 5.5;
  ctx.fillStyle = '#fde047';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(sz, 0);
  ctx.lineTo(-sz * 0.75, -sz * 0.65);
  ctx.lineTo(-sz * 0.35, 0);
  ctx.lineTo(-sz * 0.75, sz * 0.65);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function MiniMap3D({
  getSnapshot,
  onOpenFullMap,
}: {
  getSnapshot: () => World3DMapSnapshot | null;
  onOpenFullMap: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let raf = 0;
    let last = 0;
    const render = (t: number) => {
      if (t - last > 120) {
        last = t;
        const canvas = canvasRef.current;
        const snap = getSnapshot();
        if (canvas && snap) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            // Follow player closely at 2.1x zoom
            drawWorld3DMap(ctx, canvas.width, canvas.height, snap, 2.1, snap.playerX, snap.playerZ, false);
          }
        }
      }
      raf = window.requestAnimationFrame(render);
    };
    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [getSnapshot]);

  return (
    <button
      type="button"
      onClick={onOpenFullMap}
      className="group relative overflow-hidden rounded-xl border-2 border-white/30 bg-slate-950/90 shadow-lg active:scale-95 transition cursor-pointer"
      aria-label="Open full zoomable 3D world map"
    >
      <canvas ref={canvasRef} width={116} height={92} className="block h-[76px] w-[96px] sm:h-[92px] sm:w-[116px]" />
      <span className="pointer-events-none absolute bottom-1 right-1 rounded bg-slate-950/85 px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-wide text-amber-300">
        Map
      </span>
    </button>
  );
}

const FAST_TRAVEL_SPOTS = [
  { label: 'City Center', x: -24, z: -24, icon: Crosshair, color: 'border-slate-400/50 text-slate-200' },
  { label: 'Bank Heist', x: -8.5, z: -13.6, icon: Navigation, color: 'border-amber-400/70 text-amber-200' },
  { label: 'Gun Shop', x: 8.5, z: 13.6, icon: Crosshair, color: 'border-orange-400/70 text-orange-200' },
  { label: 'Jewellers', x: -8.5, z: 13.6, icon: Navigation, color: 'border-fuchsia-400/70 text-fuchsia-200' },
  { label: 'Army Cantt', x: 112, z: -122, icon: ShieldAlert, color: 'border-rose-400/60 text-rose-200' },
  { label: 'Safe House', x: -72, z: 122, icon: Home, color: 'border-emerald-400/60 text-emerald-200' },
  { label: 'Airport', x: 137, z: 72, icon: Plane, color: 'border-sky-400/60 text-sky-200' },
  { label: 'Bridge', x: 69, z: -24, icon: Navigation, color: 'border-cyan-400/60 text-cyan-200' },
  { label: 'Industrial', x: 125, z: -15, icon: Warehouse, color: 'border-orange-400/60 text-orange-200' },
  { label: 'Rural Hwy', x: -125, z: 96, icon: Trees, color: 'border-lime-400/60 text-lime-200' },
];

export function WorldMap3DModal({
  snapshot,
  onFastTravel,
  onClose,
}: {
  snapshot: World3DMapSnapshot;
  onFastTravel: (x: number, z: number, label: string) => void;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [zoom, setZoom] = useState(1.25);
  const [center, setCenter] = useState<{ x: number; z: number }>({
    x: snapshot.playerX * 0.25,
    z: snapshot.playerZ * 0.25,
  });
  const dragRef = useRef<{ id: number; lastX: number; lastY: number } | null>(null);

  const clampCenter = (cx: number, cz: number) => ({
    x: Math.max(-snapshot.worldLimit, Math.min(snapshot.worldLimit, cx)),
    z: Math.max(-snapshot.worldLimit, Math.min(snapshot.worldLimit, cz)),
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawWorld3DMap(ctx, canvas.width, canvas.height, snapshot, zoom, center.x, center.z, true);
  }, [snapshot, zoom, center]);

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
    setZoom((z) => Math.max(1, Math.min(4, z * factor)));
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY };
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const dx = e.clientX - d.lastX;
    const dy = e.clientY - d.lastY;
    d.lastX = e.clientX;
    d.lastY = e.clientY;
    const worldPerPx = (snapshot.worldLimit * 2) / (Math.min(rect.width, rect.height) * zoom);
    setCenter((prev) => clampCenter(prev.x - dx * worldPerPx, prev.z - dy * worldPerPx));
  };

  const handleUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current?.id === e.pointerId) {
      dragRef.current = null;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="3D Open-World Map"
    >
      <div className="flex w-full max-w-2xl max-h-[94vh] overflow-y-auto flex-col gap-2 rounded-2xl border border-white/20 bg-slate-900 p-2.5 sm:p-3 text-white shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-amber-300">
              Expanded 3D World Map
            </h2>
            <p className="text-[10px] text-slate-400">
              Drag to pan · Pinch or use + / − to zoom · Tap a zone to fast travel
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Number((z / 1.35).toFixed(2))))}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-slate-800 hover:bg-slate-700 cursor-pointer"
              aria-label="Zoom out"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-10 text-center font-mono text-[11px] font-bold text-slate-200">
              {zoom.toFixed(1)}×
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(4, Number((z * 1.35).toFixed(2))))}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-slate-800 hover:bg-slate-700 cursor-pointer"
              aria-label="Zoom in"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1.1);
                setCenter({ x: 0, z: 0 });
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-slate-800 hover:bg-slate-700 cursor-pointer"
              aria-label="Reset map view"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 cursor-pointer"
              aria-label="Close map"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-white/15 bg-slate-950">
          <canvas
            ref={canvasRef}
            width={640}
            height={380}
            onWheel={handleWheel}
            onPointerDown={handleDown}
            onPointerMove={handleMove}
            onPointerUp={handleUp}
            onPointerCancel={handleUp}
            className="block h-[min(52vh,280px)] w-full cursor-grab active:cursor-grabbing touch-none"
          />
          <div className="pointer-events-none absolute bottom-2 left-2 flex flex-wrap gap-2 rounded bg-slate-950/80 px-2 py-1 text-[9px] font-bold">
            <span className="text-yellow-300">● You</span>
            <span className="text-amber-300">B Bank</span>
            <span className="text-orange-400">G Guns</span>
            <span className="text-fuchsia-300">J Jewels</span>
            <span className="text-emerald-400">$ Shop</span>
            <span className="text-sky-300">M Task</span>
            <span className="text-sky-400">● Police</span>
            <span className="text-rose-400">● Soldiers</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {snapshot.waypoint && (
            <button
              type="button"
              onClick={() => {
                if (!snapshot.waypoint) return;
                onFastTravel(snapshot.waypoint.x, snapshot.waypoint.z, snapshot.waypoint.label);
                onClose();
              }}
              className="flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-400/20 px-2.5 py-1.5 text-[10px] font-extrabold text-amber-200 hover:bg-amber-400/30 active:scale-95 cursor-pointer"
            >
              <Navigation className="h-3 w-3 text-amber-300" />
              मिशन: {snapshot.waypoint.label}
            </button>
          )}
          {FAST_TRAVEL_SPOTS.map((spot) => {
            const Icon = spot.icon;
            return (
              <button
                key={spot.label}
                type="button"
                onClick={() => {
                  onFastTravel(spot.x, spot.z, spot.label);
                  onClose();
                }}
                className={`flex items-center gap-1 rounded-lg border bg-white/5 px-2.5 py-1.5 text-[10px] font-bold hover:bg-white/10 active:scale-95 cursor-pointer ${spot.color}`}
              >
                <Icon className="h-3 w-3" />
                {spot.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
