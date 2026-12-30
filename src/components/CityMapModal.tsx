import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MapPin, Navigation, RotateCcw, Trash2, X, Zap, ZoomIn, ZoomOut } from 'lucide-react';
import { ROAD_CENTERS, ROAD_WIDTH, WORLD_SIZE } from '../cityMap';
import { GpsWaypoint, MapSnapshot } from '../types';
import { ScrollIndicatorBox } from './ScrollIndicatorBox';

interface CityMapModalProps {
  snapshot: MapSnapshot;
  onSetGps: (x: number, y: number, label: string) => void;
  onFastTravel: (x: number, y: number, label: string) => void;
  onClearWaypoint: () => void;
  onClose: () => void;
}

interface QuickLandmark {
  label: string;
  x: number;
  y: number;
  dot: string;
}

export const CityMapModal: React.FC<CityMapModalProps> = ({
  snapshot,
  onSetGps,
  onFastTravel,
  onClearWaypoint,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { map } = snapshot;

  // Interactive Zoom & Pan state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  } | null>(null);

  const clampPan = useCallback((px: number, py: number, z: number) => {
    const maxOffset = Math.max(0, (z - 1) * WORLD_SIZE * 0.5);
    return {
      x: Math.max(-maxOffset, Math.min(maxOffset, px)),
      y: Math.max(-maxOffset, Math.min(maxOffset, py)),
    };
  }, []);

  const updateZoom = useCallback(
    (delta: number) => {
      setZoom((prev) => {
        const next = Math.max(1, Math.min(4, Number((prev + delta).toFixed(2))));
        setPan((p) => clampPan(p.x, p.y, next));
        return next;
      });
    },
    [clampPan]
  );

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const quickLandmarks: QuickLandmark[] = [
    ...(map.militaryBase
      ? [{ label: 'Army Base', x: map.militaryBase.gateX + 420, y: map.militaryBase.gateY, dot: '#ef4444' }]
      : []),
    ...(map.safeHouse
      ? [{ label: 'Safe House', x: map.safeHouse.garageX, y: map.safeHouse.garageY, dot: '#10b981' }]
      : []),
    { label: 'Airport', x: map.airport.heliPad.x, y: map.airport.heliPad.y, dot: '#38bdf8' },
    ...(map.bridges && map.bridges[1]
      ? [{ label: 'Bridge', x: map.bridges[1].x + map.bridges[1].w * 0.5, y: map.bridges[1].y + map.bridges[1].h * 0.5, dot: '#eab308' }]
      : []),
    ...(map.industrialZone
      ? [{ label: 'Industrial', x: map.industrialZone.x + 1200, y: map.industrialZone.y + 1000, dot: '#f97316' }]
      : []),
    ...(map.ruralZone
      ? [{ label: 'Rural Hwy', x: map.ruralZone.x + 1800, y: map.ruralZone.y + 1400, dot: '#84cc16' }]
      : []),
    { label: 'Stadium', x: map.stadium.cx, y: map.stadium.cy, dot: '#22c55e' },
    { label: 'Central Park', x: map.park.fountainX, y: map.park.fountainY, dot: '#4ade80' },
    { label: 'Police HQ', x: map.policeSpawn.x, y: map.policeSpawn.y, dot: '#3b82f6' },
    { label: 'Hospital', x: map.hospitalSpawn.x, y: map.hospitalSpawn.y, dot: '#06b6d4' },
    { label: 'Petrol #1', x: map.petrolCenter.x, y: map.petrolCenter.y, dot: '#ef4444' },
    ...snapshot.turfs.map((t) => ({
      label: t.captured ? `${t.name} ✓` : t.name,
      x: t.x + t.w * 0.5,
      y: t.y + t.h * 0.5,
      dot: t.captured ? '#22c55e' : t.bandanaColor,
    })),
  ];

  const [selectedPin, setSelectedPin] = useState<GpsWaypoint | null>(
    snapshot.waypoint ?? {
      x: map.militaryBase ? map.militaryBase.gateX + 400 : map.airport.heliPad.x,
      y: map.militaryBase ? map.militaryBase.gateY : map.airport.heliPad.y,
      label: map.militaryBase ? 'Army Cantt Base' : 'Desi Airport',
    }
  );

  // Convert world coordinates to zoomed/panned canvas coords
  const toCanvas = useCallback(
    (wx: number, wy: number, size: number) => {
      const s = (size / WORLD_SIZE) * zoom;
      const cx = size * 0.5;
      return {
        x: cx + (wx - WORLD_SIZE * 0.5 + pan.x) * s,
        y: cx + (wy - WORLD_SIZE * 0.5 + pan.y) * s,
        s,
      };
    },
    [zoom, pan]
  );

  // Draw crisp zoomed & panned 10,400x10,400 full-world map
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const baseS = (size / WORLD_SIZE) * zoom;
    const cx = size * 0.5;
    const tx = (wx: number) => cx + (wx - WORLD_SIZE * 0.5 + pan.x) * baseS;
    const ty = (wy: number) => cx + (wy - WORLD_SIZE * 0.5 + pan.y) * baseS;

    // Outer background
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(cx, cx);
    ctx.scale(zoom, zoom);
    ctx.translate(-cx + (pan.x * size) / WORLD_SIZE, -cx + (pan.y * size) / WORLD_SIZE);

    const s = size / WORLD_SIZE;

    // World base
    ctx.fillStyle = '#13202e';
    ctx.fillRect(0, 0, size, size);

    // Rural green countryside background
    if (map.ruralZone) {
      ctx.fillStyle = '#1c3322';
      ctx.fillRect(map.ruralZone.x * s, map.ruralZone.y * s, map.ruralZone.w * s, map.ruralZone.h * s);
    }

    // Industrial steel tint
    if (map.industrialZone) {
      ctx.fillStyle = '#272932';
      ctx.fillRect(map.industrialZone.x * s, map.industrialZone.y * s, map.industrialZone.w * s, map.industrialZone.h * s);
    }

    // Subtle blocks tinted by zone
    ctx.fillStyle = '#1e293b';
    for (const z of map.zones) {
      if (z.name === 'ARMY CANTT BASE' || z.name === 'RURAL HIGHWAY' || z.name === 'INDUSTRIAL ZONE') continue;
      ctx.fillRect(z.x * s, z.y * s, z.w * s, z.h * s);
    }

    // Long coastal river dividing city & expanded east zones
    if (map.river) {
      ctx.fillStyle = '#0369a1';
      ctx.fillRect(map.river.x * s, map.river.y * s, map.river.w * s, map.river.h * s);
    }

    // High-security Military Base (Army Cantt)
    if (map.militaryBase) {
      const mb = map.militaryBase;
      ctx.fillStyle = 'rgba(127, 29, 29, 0.35)';
      ctx.fillRect(mb.x * s, mb.y * s, mb.w * s, mb.h * s);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2 / zoom;
      ctx.setLineDash([6 / zoom, 4 / zoom]);
      ctx.strokeRect(mb.x * s, mb.y * s, mb.w * s, mb.h * s);
      ctx.setLineDash([]);
    }

    // Safe House Villa & Garage
    if (map.safeHouse) {
      const sh = map.safeHouse;
      ctx.fillStyle = 'rgba(16, 185, 129, 0.32)';
      ctx.fillRect(sh.x * s, sh.y * s, sh.w * s, sh.h * s);
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.5 / zoom;
      ctx.strokeRect(sh.x * s, sh.y * s, sh.w * s, sh.h * s);
    }

    // Central Park
    const pk = map.park;
    ctx.fillStyle = '#166534';
    ctx.fillRect(pk.x * s, pk.y * s, pk.w * s, pk.h * s);
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.arc(pk.fountainX * s, pk.fountainY * s, pk.fountainR * s, 0, Math.PI * 2);
    ctx.fill();

    // Lakefront Park
    const lk = map.lake;
    ctx.fillStyle = '#166534';
    ctx.fillRect(lk.x * s, lk.y * s, lk.w * s, lk.h * s);
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.ellipse(lk.cx * s, lk.cy * s, lk.rx * s, lk.ry * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cricket Stadium oval
    const st = map.stadium;
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.ellipse(st.cx * s, st.cy * s, st.rx * s, st.ry * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Airport grass & tarmac runway
    const ap = map.airport;
    ctx.fillStyle = '#365314';
    ctx.fillRect(ap.x * s, ap.y * s, ap.w * s, ap.h * s);
    ctx.fillStyle = '#475569';
    ctx.fillRect(ap.runwayX * s, ap.runwayY * s, ap.runwayW * s, ap.runwayH * s);

    // Expanded highway & city avenue grid
    ctx.fillStyle = '#334155';
    for (const pos of ROAD_CENTERS) {
      ctx.fillRect((pos - ROAD_WIDTH / 2) * s, 0, ROAD_WIDTH * s, size);
      ctx.fillRect(0, (pos - ROAD_WIDTH / 2) * s, size, ROAD_WIDTH * s);
    }

    // Highway bridge deck highlights
    if (map.bridges) {
      ctx.fillStyle = '#64748b';
      for (const br of map.bridges) {
        ctx.fillRect(br.x * s, br.y * s, br.w * s, br.h * s);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.2 / zoom;
        ctx.strokeRect(br.x * s, br.y * s, br.w * s, br.h * s);
      }
    }

    // Road divider lines
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.34)';
    ctx.lineWidth = 0.8 / zoom;
    for (const pos of ROAD_CENTERS) {
      ctx.beginPath();
      ctx.moveTo(pos * s, 0);
      ctx.lineTo(pos * s, size);
      ctx.moveTo(0, pos * s);
      ctx.lineTo(size, pos * s);
      ctx.stroke();
    }

    // Rival / Captured Gang Turf overlays
    for (const t of snapshot.turfs) {
      ctx.fillStyle = t.captured
        ? 'rgba(34, 197, 94, 0.3)'
        : t.id === 'bazaar_boys'
          ? 'rgba(249, 115, 22, 0.28)'
          : 'rgba(168, 85, 247, 0.28)';
      ctx.fillRect(t.x * s, t.y * s, t.w * s, t.h * s);
      ctx.strokeStyle = t.captured ? '#22c55e' : t.bandanaColor;
      ctx.lineWidth = 1.5 / zoom;
      ctx.strokeRect(t.x * s, t.y * s, t.w * s, t.h * s);
    }

    // Stunt & Mega Ramps
    ctx.fillStyle = '#facc15';
    for (const r of map.ramps) {
      const rx = (r.x + r.w / 2) * s;
      const ry = (r.y + r.h / 2) * s;
      ctx.fillRect(rx - 2.6 / zoom, ry - 2.6 / zoom, 5.2 / zoom, 5.2 / zoom);
    }

    ctx.restore();

    // Screen-space badges & labels (always razor crisp at any zoom level!)
    const drawBadge = (wx: number, wy: number, text: string, bg: string, fg = '#fff') => {
      const x = tx(wx);
      const y = ty(wy);
      if (x < -20 || x > size + 20 || y < -20 || y > size + 20) return;
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(x, y, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = fg;
      ctx.font = 'bold 9px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y + 0.5);
    };

    const drawLabel = (wx: number, wy: number, text: string, color = 'rgba(226,232,240,0.88)') => {
      const x = tx(wx);
      const y = ty(wy);
      if (x < -60 || x > size + 60 || y < -20 || y > size + 20) return;
      ctx.fillStyle = color;
      ctx.font = 'bold 10px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(text, x, y);
    };

    drawBadge(map.policeSpawn.x, map.policeSpawn.y, 'P', '#2563eb');
    drawBadge(map.hospitalSpawn.x, map.hospitalSpawn.y, 'H', '#0284c7');
    drawBadge(map.petrolCenter.x, map.petrolCenter.y, 'F', '#dc2626');
    drawBadge(map.airport.heliPad.x, map.airport.heliPad.y, 'A', '#0891b2');
    drawBadge(map.stadium.cx, map.stadium.cy, 'C', '#16a34a');
    if (map.militaryBase) {
      drawBadge(map.militaryBase.tankSpawn.x, map.militaryBase.tankSpawn.y, 'M', '#dc2626');
      drawLabel(map.militaryBase.x + map.militaryBase.w * 0.5, map.militaryBase.y + 380, 'ARMY CANTT (5★)', '#fca5a5');
    }
    if (map.safeHouse) {
      drawBadge(map.safeHouse.garageX, map.safeHouse.garageY, 'V', '#10b981');
      drawLabel(map.safeHouse.x + map.safeHouse.w * 0.5, map.safeHouse.y - 120, 'SAFE HOUSE', '#6ee7b7');
    }
    if (map.industrialZone) {
      drawLabel(map.industrialZone.x + map.industrialZone.w * 0.5, map.industrialZone.y + map.industrialZone.h * 0.5, 'INDUSTRIAL', '#fdba74');
    }
    if (map.ruralZone) {
      drawLabel(map.ruralZone.x + map.ruralZone.w * 0.5, map.ruralZone.y + map.ruralZone.h * 0.5, 'RURAL HIGHWAY', '#bef264');
    }
    drawLabel(pk.fountainX, pk.y - 80, 'DOWNTOWN');
    drawLabel(ap.runwayX + ap.runwayW * 0.5, ap.runwayY - 120, 'AIRPORT');

    // Police & mission markers
    for (const p of snapshot.policePositions) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(tx(p.x), ty(p.y), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const mt of snapshot.missionTargets) {
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tx(mt.x), ty(mt.y), 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Active GPS route line & selected pin
    if (selectedPin) {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.9)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(tx(snapshot.playerX), ty(snapshot.playerY));
      ctx.lineTo(tx(selectedPin.x), ty(selectedPin.y));
      ctx.stroke();
      ctx.setLineDash([]);

      const wx = tx(selectedPin.x);
      const wy = ty(selectedPin.y);
      ctx.fillStyle = 'rgba(34, 211, 238, 0.25)';
      ctx.beginPath();
      ctx.arc(wx, wy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22d3ee';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(wx, wy, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player directional arrow
    const px = tx(snapshot.playerX);
    const py = ty(snapshot.playerY);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(snapshot.playerAngle);
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6.5, -6);
    ctx.lineTo(-3.5, 0);
    ctx.lineTo(-6.5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [map, snapshot, selectedPin, zoom, pan, toCanvas]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (Math.hypot(dx, dy) > 6) d.moved = true;
    if (d.moved && zoom > 1) {
      const canvas = canvasRef.current;
      const rectW = canvas ? canvas.getBoundingClientRect().width : 480;
      const worldPerPx = WORLD_SIZE / (rectW * zoom);
      setPan(clampPan(d.origPanX + dx * worldPerPx, d.origPanY + dy * worldPerPx, zoom));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d || d.moved) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const wx = Math.round(
      Math.max(100, Math.min(WORLD_SIZE - 100, WORLD_SIZE * 0.5 - pan.x + ((nx - 0.5) * WORLD_SIZE) / zoom))
    );
    const wy = Math.round(
      Math.max(100, Math.min(WORLD_SIZE - 100, WORLD_SIZE * 0.5 - pan.y + ((ny - 0.5) * WORLD_SIZE) / zoom))
    );

    let zoneLabel = 'City Pin';
    for (const z of map.zones) {
      if (wx >= z.x && wx <= z.x + z.w && wy >= z.y && wy <= z.y + z.h) {
        zoneLabel = z.name;
        break;
      }
    }
    setSelectedPin({ x: wx, y: wy, label: zoneLabel });
  };

  const focusLandmark = (lm: QuickLandmark) => {
    setSelectedPin({ x: lm.x, y: lm.y, label: lm.label });
    if (zoom > 1) {
      setPan(clampPan(WORLD_SIZE * 0.5 - lm.x, WORLD_SIZE * 0.5 - lm.y, zoom));
    }
  };

  const distanceM = selectedPin
    ? Math.round(Math.hypot(selectedPin.x - snapshot.playerX, selectedPin.y - snapshot.playerY) / 4)
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Interactive Open-World City Map and GPS"
    >
      <div className="flex w-full max-w-4xl max-h-[96vh] flex-col sm:flex-row gap-2.5 sm:gap-4 rounded-2xl border border-white/15 bg-slate-900 p-2.5 sm:p-4 shadow-2xl overflow-hidden">
        {/* Left: Interactive Zoom/Pan 10,400x10,400 Map Canvas */}
        <div className="relative flex items-center justify-center shrink-0">
          <canvas
            ref={canvasRef}
            width={520}
            height={520}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={() => {
              dragRef.current = null;
            }}
            onWheel={(e) => {
              e.preventDefault();
              updateZoom(e.deltaY < 0 ? 0.35 : -0.35);
            }}
            className="block rounded-xl border-2 border-slate-600/80 bg-slate-950 cursor-grab active:cursor-grabbing touch-none h-[min(64vh,460px)] w-[min(64vh,460px)] sm:h-[min(82vh,490px)] sm:w-[min(82vh,490px)]"
          />

          {/* Zoom In / Out / Reset overlay controls */}
          <div className="absolute right-2.5 top-2.5 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => updateZoom(0.5)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-slate-950/85 text-white hover:bg-slate-800 cursor-pointer"
              aria-label="Zoom in map"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => updateZoom(-0.5)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-slate-950/85 text-white hover:bg-slate-800 cursor-pointer"
              aria-label="Zoom out map"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={resetView}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-slate-950/85 text-amber-300 hover:bg-slate-800 cursor-pointer"
              aria-label="Reset map zoom"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="pointer-events-none absolute left-2.5 bottom-2.5 rounded bg-slate-950/80 px-2 py-0.5 font-mono-num text-[10px] font-bold text-slate-200">
            {zoom.toFixed(1)}× · Drag to pan
          </div>
        </div>

        {/* Right: Quick Landmarks & GPS / Fast Travel Controls */}
        <ScrollIndicatorBox
          className="min-w-0"
          contentClassName="flex flex-col justify-between gap-2 pb-5 pr-0.5"
          label="Scroll down"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-white leading-none">
                  World Map & GPS
                </h2>
                <p className="text-[10px] sm:text-xs text-slate-400 mt-0.5">
                  4× expanded · Zoom, pan & tap to pin
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-slate-800 text-white hover:bg-slate-700 cursor-pointer shrink-0"
                aria-label="Close map"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-2 sm:mt-3 grid grid-cols-2 gap-1.5">
              {quickLandmarks.map((lm) => (
                <button
                  key={lm.label}
                  type="button"
                  onClick={() => focusLandmark(lm)}
                  className="flex items-center gap-1.5 rounded-lg bg-slate-800/90 px-2 py-1.5 text-[11px] font-semibold text-slate-100 border border-white/10 hover:bg-slate-700 active:scale-[0.98] transition cursor-pointer whitespace-nowrap"
                >
                  <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: lm.dot }} />
                  <span className="truncate">{lm.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-cyan-400/25 bg-slate-950/75 p-2.5 sm:p-3 flex flex-col gap-2">
            {selectedPin ? (
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  <MapPin className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span className="font-bold text-white truncate">{selectedPin.label}</span>
                </div>
                <span className="font-mono-num text-[11px] text-cyan-300 shrink-0">{distanceM}m</span>
              </div>
            ) : (
              <p className="text-xs text-slate-400">No waypoint selected.</p>
            )}

            <button
              type="button"
              disabled={!selectedPin}
              onClick={() => selectedPin && onSetGps(selectedPin.x, selectedPin.y, selectedPin.label)}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 text-xs sm:text-sm font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-40 active:scale-[0.98] transition cursor-pointer whitespace-nowrap"
            >
              <Navigation className="w-4 h-4" />
              Set GPS
            </button>

            <button
              type="button"
              disabled={!selectedPin}
              onClick={() => selectedPin && onFastTravel(selectedPin.x, selectedPin.y, selectedPin.label)}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 text-xs sm:text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40 active:scale-[0.98] transition cursor-pointer whitespace-nowrap"
            >
              <Zap className="w-4 h-4" />
              Fast Travel (Free)
            </button>

            {snapshot.waypoint && (
              <button
                type="button"
                onClick={() => {
                  onClearWaypoint();
                  setSelectedPin(null);
                }}
                className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-slate-800 text-[11px] font-semibold text-rose-300 hover:bg-slate-700 transition cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear Waypoint
              </button>
            )}
          </div>
        </ScrollIndicatorBox>
      </div>
    </div>
  );
};
