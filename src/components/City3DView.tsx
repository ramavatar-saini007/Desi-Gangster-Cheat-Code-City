import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CarFront,
  Check,
  Clock,
  CloudRain,
  Crosshair,
  Home,
  Layers,
  Minus,
  Moon,
  Move,
  Pause,
  Phone,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Save,
  Star,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
  Warehouse,
  Zap,
} from 'lucide-react';
import { AudioManager } from '../audio';
import {
  City3DEngine,
  City3DHudSnapshot,
  GraphicsQuality,
  TimeMode,
  VehicleKind,
  World3DMapSnapshot,
} from '../city3d/engine3d';
import {
  clampPlacement,
  HUD_CONTROL_LABELS,
  HudControlId,
  HudControlPlacement,
  HudLayout,
  MAX_HUD_SCALE,
  MIN_HUD_SCALE,
} from '../hudLayout';
import { getStoryMission3DTarget, getWeapon3DSpec, StoryMission } from '../story';
import { CheatPhone3D } from './CheatPhone3D';
import { ShopModal } from './ShopModal';
import { WeaponWheel3D } from './WeaponWheel';
import { MiniMap3D, WorldMap3DModal } from './WorldMap3DModal';

const RealisticStreetDemo = React.lazy(() =>
  import('./RealisticStreetDemo').then((m) => ({ default: m.RealisticStreetDemo }))
);

interface City3DViewProps {
  audio: AudioManager;
  cash: number;
  activeStoryMission: StoryMission | null;
  completedStoryCount: number;
  hudLayout: HudLayout;
  onUpdateHudLayout: (id: HudControlId, patch: Partial<HudControlPlacement>) => void;
  onResetHudLayout: () => void;
  onOpenStory: () => void;
  onStoryMissionReached: (mission: StoryMission) => void;
  onExit: () => void;
  onSwitchTo2D: () => void;
  externalOverlayOpen?: boolean;
}

const INITIAL_3D_HUD: City3DHudSnapshot = {
  hp: 100,
  wantedStars: 0,
  inVehicle: false,
  vehicleKind: null,
  vehicleLabel: null,
  nearVehicleLabel: null,
  speedKmh: 0,
  altitudeM: 0,
  zoneName: 'City Center',
  timeMode: 'auto',
  isNight: false,
  atSafeHouseGarage: false,
  savedVehicles: ['sports', 'bike'],
  toastText: null,
  toastColor: '#fde047',
  muted: false,
  contextLost: false,
  slowMoActive: false,
  glbLoaded: false,
  rainEnabled: false,
  graphicsQuality: 'high',
  equippedWeapon: 'pistol',
  ownedWeapons: ['unarmed', 'pistol'],
  ammo: { unarmed: 0, pistol: 999, smg: 0, shotgun: 0, ak47: 0, sniper: 0, rpg: 0 },
  ownedJewellery: [],
  isFiring: false,
  aimTargetHit: false,
  crosshairRecoil: 0,
  adsActive: false,
};

const VEHICLE_SHORT_LABELS: Record<VehicleKind, string> = {
  sports: 'Sports Car',
  bike: 'Bike',
  auto: 'Auto',
  sedan: 'Sedan',
  hatch: 'Hatchback',
  police: 'Police SUV',
  tank: 'Army Tank',
  jeep: 'Army Jeep',
  jet: 'Fighter Jet',
  heli: 'Attack Heli',
};

function renderTimeIcon(mode: TimeMode) {
  if (mode === 'day') return <Sun className="h-4 w-4 text-amber-300" />;
  if (mode === 'sunset') return <Sunset className="h-4 w-4 text-orange-300" />;
  if (mode === 'night') return <Moon className="h-4 w-4 text-sky-300" />;
  return <Clock className="h-4 w-4 text-emerald-300" />;
}

export function City3DView({
  audio,
  cash,
  activeStoryMission,
  completedStoryCount,
  hudLayout,
  onUpdateHudLayout,
  onResetHudLayout,
  onOpenStory,
  onStoryMissionReached,
  onExit,
  onSwitchTo2D,
  externalOverlayOpen = false,
}: City3DViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<City3DEngine | null>(null);

  const joyPtrRef = useRef<number | null>(null);
  const joyOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const joyKnobRef = useRef<HTMLDivElement | null>(null);

  const camPtrRef = useRef<number | null>(null);
  const camLastRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const [hud, setHud] = useState<City3DHudSnapshot>(INITIAL_3D_HUD);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [editLayoutMode, setEditLayoutMode] = useState(false);
  const [selectedControl, setSelectedControl] = useState<HudControlId>('fire');
  const [streetDemoOpen, setStreetDemoOpen] = useState(false);
  const [wheelOpen, setWheelOpen] = useState(false);
  const [activeShop, setActiveShop] = useState<'gun' | 'jewellery' | null>(null);
  const [mapSnapshot, setMapSnapshot] = useState<World3DMapSnapshot | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const dragRef = useRef<{
    id: HudControlId;
    pointerId: number;
    startX: number;
    startY: number;
    origDx: number;
    origDy: number;
    origScale: number;
  } | null>(null);

  const activeMissionRef = useRef<StoryMission | null>(activeStoryMission);
  const onStoryReachedRef = useRef(onStoryMissionReached);
  activeMissionRef.current = activeStoryMission;
  onStoryReachedRef.current = onStoryMissionReached;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let engine: City3DEngine | null = null;
    try {
      engine = new City3DEngine(container, audio, (snapshot) => {
        setHud(snapshot);
      });
      engine.setStoryWaypointReachedCallback((missionId) => {
        const current = activeMissionRef.current;
        if (current && current.id === missionId) {
          onStoryReachedRef.current(current);
        }
      });
      engine.setOnOpenShop((shopType) => {
        setActiveShop(shopType);
      });
      engineRef.current = engine;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start 3D WebGL view');
    }

    return () => {
      engine?.dispose();
      engineRef.current = null;
      audio.setRainActive(false);
      audio.updateLoops(0.016, false, 0, 9999, 0, true, false);
    };
  }, [audio]);

  // Sync active story mission waypoint into the 3D scene & MiniMap3D / WorldMap3DModal
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (!activeStoryMission) {
      engine.setStoryWaypoint(null);
      return;
    }
    const target = getStoryMission3DTarget(activeStoryMission.id);
    if (!target) {
      engine.setStoryWaypoint(null);
      return;
    }
    engine.setStoryWaypoint({
      missionId: activeStoryMission.id,
      x: target.x,
      z: target.z,
      label: `${activeStoryMission.id}. ${target.label}`,
    });
  }, [activeStoryMission]);

  const handleToggleMute = useCallback(() => {
    audio.unlock();
    const muted = audio.toggleMute();
    setHud((prev) => ({ ...prev, muted }));
  }, [audio]);

  // Shared HUD Layout transform & drag handlers (Edit Layout mode)
  const getControlStyle = useCallback(
    (id: HudControlId): React.CSSProperties => {
      const p = hudLayout[id];
      return {
        transform: `translate3d(${p.dx}px, ${p.dy}px, 0) scale(${p.scale})`,
        transformOrigin: 'center center',
      };
    },
    [hudLayout]
  );

  const controlEditRing = (id: HudControlId) =>
    editLayoutMode
      ? selectedControl === id
        ? 'ring-2 ring-amber-300 ring-offset-1 ring-offset-slate-950/60 cursor-move'
        : 'ring-1 ring-white/55 border-dashed cursor-move'
      : '';

  const getDragHandlers = useCallback(
    (id: HudControlId) => ({
      onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
        if (!editLayoutMode) return;
        e.stopPropagation();
        e.preventDefault();
        setSelectedControl(id);
        const current = hudLayout[id];
        dragRef.current = {
          id,
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          origDx: current.dx,
          origDy: current.dy,
          origScale: current.scale,
        };
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore browsers rejecting synthetic pointer capture
        }
      },
      onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
        const d = dragRef.current;
        if (!editLayoutMode || !d || d.id !== id || d.pointerId !== e.pointerId) return;
        e.stopPropagation();
        e.preventDefault();
        const clamped = clampPlacement({
          dx: d.origDx + (e.clientX - d.startX),
          dy: d.origDy + (e.clientY - d.startY),
          scale: d.origScale,
        });
        onUpdateHudLayout(id, { dx: clamped.dx, dy: clamped.dy });
      },
      onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
        const d = dragRef.current;
        if (d && d.id === id && d.pointerId === e.pointerId) {
          dragRef.current = null;
          try {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          } catch {
            // ignore
          }
        }
      },
      onPointerCancel: (e: React.PointerEvent<HTMLDivElement>) => {
        const d = dragRef.current;
        if (d && d.id === id && d.pointerId === e.pointerId) {
          dragRef.current = null;
        }
      },
    }),
    [editLayoutMode, hudLayout, onUpdateHudLayout]
  );

  // Multi-touch Virtual Joystick (Left side)
  const updateJoystick = useCallback((clientX: number, clientY: number) => {
    const maxR = 42;
    let dx = clientX - joyOriginRef.current.x;
    let dy = clientY - joyOriginRef.current.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
    }
    engineRef.current?.setJoystick(dx / maxR, dy / maxR);
  }, []);

  const onJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (editLayoutMode) return;
    if (joyPtrRef.current !== null) return;
    e.stopPropagation();
    audio.unlock();
    joyPtrRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 };
    updateJoystick(e.clientX, e.clientY);
  };

  const onJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (editLayoutMode || joyPtrRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystick(e.clientX, e.clientY);
  };

  const onJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPtrRef.current !== e.pointerId) return;
    joyPtrRef.current = null;
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = 'translate(0px, 0px)';
    }
    engineRef.current?.setJoystick(0, 0);
  };

  // Dedicated 360° Camera Touch-Drag Zone (Right side of screen)
  const onCamDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 2) {
      e.preventDefault();
      return;
    }
    if (camPtrRef.current !== null) return;
    audio.unlock();
    camPtrRef.current = e.pointerId;
    camLastRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onCamMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (camPtrRef.current !== e.pointerId) return;
    const dx = e.clientX - camLastRef.current.x;
    const dy = e.clientY - camLastRef.current.y;
    camLastRef.current = { x: e.clientX, y: e.clientY };
    engineRef.current?.rotateCamera(dx, dy);
  };

  const onCamUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (camPtrRef.current !== e.pointerId) return;
    camPtrRef.current = null;
  };

  const getMapSnapshot = useCallback(() => {
    return engineRef.current?.getMapSnapshot() ?? null;
  }, []);

  const openFullMap = useCallback(() => {
    if (editLayoutMode) return;
    audio.unlock();
    const snap = engineRef.current?.getMapSnapshot();
    if (snap) setMapSnapshot(snap);
  }, [audio, editLayoutMode]);

  const handleCycleTime = useCallback(() => {
    audio.unlock();
    engineRef.current?.cycleTimeMode();
  }, [audio]);

  const handleToggleRain = useCallback(() => {
    audio.unlock();
    engineRef.current?.toggleRain();
  }, [audio]);

  const handleSelectQuality = useCallback(
    (q: GraphicsQuality) => {
      audio.unlock();
      engineRef.current?.setGraphicsQuality(q);
    },
    [audio]
  );

  const vehicleActionVisible = hud.inVehicle || Boolean(hud.nearVehicleLabel) || editLayoutMode;
  const overlayOpen =
    phoneOpen || pauseOpen || streetDemoOpen || wheelOpen || Boolean(activeShop) || Boolean(mapSnapshot) || editLayoutMode || externalOverlayOpen;
  const isAircraft = hud.vehicleKind === 'jet' || hud.vehicleKind === 'heli';
  const hasScopedGun =
    !hud.inVehicle &&
    (hud.equippedWeapon === 'sniper' || hud.equippedWeapon === 'ak47' || hud.equippedWeapon === 'rpg');
  const activeTarget = activeStoryMission ? getStoryMission3DTarget(activeStoryMission.id) : null;
  const innerEditCls = editLayoutMode ? 'pointer-events-none' : '';

  useEffect(() => {
    engineRef.current?.setPaused(overlayOpen);
  }, [overlayOpen]);

  useEffect(() => {
    if (overlayOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyV' && !e.repeat) {
        if (!hud.inVehicle && hud.equippedWeapon !== 'unarmed') {
          engineRef.current?.toggleAds();
        }
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 2) {
        const tgt = e.target as HTMLElement | null;
        if (tgt && tgt.closest('button, input, textarea, select')) return;
        if (!hud.inVehicle && hud.equippedWeapon !== 'unarmed') {
          audio.unlock();
          engineRef.current?.toggleAds();
        }
      }
    };
    const onContext = (e: MouseEvent) => {
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('contextmenu', onContext);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('contextmenu', onContext);
    };
  }, [overlayOpen, hud.inVehicle, hud.equippedWeapon, audio]);

  useEffect(() => {
    const pauseForBackground = () => {
      joyPtrRef.current = null;
      camPtrRef.current = null;
      if (joyKnobRef.current) {
        joyKnobRef.current.style.transform = 'translate(0px, 0px)';
      }
      engineRef.current?.setJoystick(0, 0);
      engineRef.current?.setFireHeld(false);
      engineRef.current?.setPaused(true);
      setPauseOpen(true);
      audio.suspendForBackground();
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        pauseForBackground();
      } else {
        audio.resumeFromBackground();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', pauseForBackground);

    let removeCapListener: (() => void) | null = null;
    if (Capacitor.isNativePlatform()) {
      CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) pauseForBackground();
        else audio.resumeFromBackground();
      })
        .then((h) => {
          removeCapListener = () => {
            h.remove().catch(() => {});
          };
        })
        .catch(() => {});
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', pauseForBackground);
      removeCapListener?.();
    };
  }, [audio]);

  return (
    <div className="fixed inset-0 z-40 overflow-hidden bg-stone-900 select-none touch-none">
      {/* Isolated Three.js WebGL Mount */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* Error / Context Lost Fallback */}
      {(errorMsg || hud.contextLost) && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/90 p-6 text-center text-white">
          <p className="font-display text-xl font-bold text-amber-300">
            {errorMsg ? '3D View Unavailable' : 'Restoring 3D View…'}
          </p>
          <p className="mt-2 max-w-sm text-xs text-slate-300">
            {errorMsg ?? 'Your device temporarily paused WebGL graphics.'}
          </p>
          <button
            type="button"
            onClick={onExit}
            className="mt-4 rounded-lg bg-amber-400 px-5 py-2 text-xs font-extrabold uppercase text-slate-950 cursor-pointer"
          >
            Back to Menu
          </button>
        </div>
      )}

      {/* Right-Side 360° Touch-Drag Camera Area */}
      {!overlayOpen && (
        <div
          onPointerDown={onCamDown}
          onPointerMove={onCamMove}
          onPointerUp={onCamUp}
          onPointerCancel={onCamUp}
          onContextMenu={(e) => e.preventDefault()}
          className="absolute inset-y-0 right-0 z-10 w-[58%] touch-none"
          aria-label="Drag to rotate 3D camera"
        />
      )}

      {/* EDIT LAYOUT TOOLBAR (top center when editing 3D button layout) */}
      {editLayoutMode && (
        <div className="fixed left-1/2 top-2 z-50 flex -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-xl border border-amber-300/60 bg-slate-950/95 px-3 py-1.5 text-white shadow-2xl max-w-[96vw]">
          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase text-amber-300">
            <Move className="h-3.5 w-3.5" />
            {HUD_CONTROL_LABELS[selectedControl]}
          </span>
          <button
            type="button"
            onClick={() =>
              onUpdateHudLayout(selectedControl, {
                scale: Math.max(MIN_HUD_SCALE, Number((hudLayout[selectedControl].scale - 0.1).toFixed(2))),
              })
            }
            className="flex h-7 w-7 items-center justify-center rounded-md border border-white/20 bg-slate-800 hover:bg-slate-700 cursor-pointer"
            aria-label="Shrink selected button"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="w-9 text-center font-mono text-[10px] font-bold">
            {Math.round(hudLayout[selectedControl].scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() =>
              onUpdateHudLayout(selectedControl, {
                scale: Math.min(MAX_HUD_SCALE, Number((hudLayout[selectedControl].scale + 0.1).toFixed(2))),
              })
            }
            className="flex h-7 w-7 items-center justify-center rounded-md border border-white/20 bg-slate-800 hover:bg-slate-700 cursor-pointer"
            aria-label="Enlarge selected button"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onResetHudLayout}
            className="flex h-7 items-center gap-1 rounded-md border border-white/20 bg-slate-800 px-2 text-[10px] font-bold hover:bg-slate-700 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
          <button
            type="button"
            onClick={() => {
              setEditLayoutMode(false);
              setPauseOpen(true);
            }}
            className="flex h-7 items-center gap-1 rounded-md bg-amber-400 px-2.5 text-[10px] font-extrabold text-slate-950 hover:bg-amber-300 cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
            Done
          </button>
        </div>
      )}

      {/* TOP HUD BAR (no backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between p-2.5 sm:p-3">
        {/* Top Left: Pause + Health + Mini-Map + Zone/Speed/Story Target */}
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div
              style={getControlStyle('pause')}
              {...getDragHandlers('pause')}
              className={`rounded-lg touch-none select-none ${controlEditRing('pause')}`}
            >
              <button
                type="button"
                onClick={() => {
                  if (editLayoutMode) return;
                  audio.unlock();
                  setPauseOpen(true);
                }}
                className={`flex h-9 items-center gap-1.5 rounded-lg border border-white/25 bg-slate-950/75 px-2.5 sm:px-3 text-xs font-bold text-white active:scale-95 cursor-pointer ${innerEditCls}`}
                aria-label="Pause 3D game"
              >
                <Pause className="h-4 w-4 text-amber-300" />
                <span className="hidden sm:inline">Pause</span>
              </button>
            </div>
            <div className="flex h-9 items-center gap-2 rounded-lg border border-white/20 bg-slate-950/75 px-2.5">
              <span className="text-[10px] font-extrabold uppercase text-emerald-300">HP</span>
              <div className="h-2.5 w-16 overflow-hidden rounded-full bg-slate-800 sm:w-24">
                <div
                  className="h-full bg-emerald-400 transition-all duration-150"
                  style={{ width: `${Math.max(0, Math.min(100, hud.hp))}%` }}
                />
              </div>
            </div>
            <div className="flex h-9 items-center rounded-lg border border-emerald-400/35 bg-slate-950/80 px-2.5 font-mono text-xs font-extrabold text-emerald-300">
              ₹{(hud.cash ?? cash).toLocaleString('en-IN')}
            </div>
            {(hud.kills ?? 0) > 0 && (
              <div className="flex h-9 items-center rounded-lg border border-rose-400/40 bg-slate-950/80 px-2 text-[11px] font-extrabold text-rose-300">
                KO {hud.kills}
              </div>
            )}
            {hud.inWater && (
              <div className="flex h-9 items-center rounded-lg border border-sky-400/50 bg-sky-950/85 px-2 text-[10px] font-extrabold uppercase text-sky-200">
                Swim
              </div>
            )}
          </div>

          <div className="flex items-start gap-2">
            <div
              style={getControlStyle('map')}
              {...getDragHandlers('map')}
              className={`rounded-xl touch-none select-none ${controlEditRing('map')}`}
            >
              <div className={innerEditCls}>
                <MiniMap3D getSnapshot={getMapSnapshot} onOpenFullMap={openFullMap} />
              </div>
            </div>
            <div className="flex flex-col gap-1 max-w-[190px] sm:max-w-[230px]">
              <div className="w-fit rounded-md border border-white/20 bg-slate-950/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-200">
                {hud.zoneName}
              </div>
              {activeStoryMission && activeTarget && (
                <button
                  type="button"
                  onClick={openFullMap}
                  className="flex w-fit items-center gap-1 rounded-md border border-amber-400/60 bg-amber-950/85 px-2 py-0.5 text-left text-[10px] font-bold text-amber-200 hover:bg-amber-900/85 cursor-pointer"
                >
                  <span className="text-amber-300">★</span>
                  <span className="truncate">
                    {activeStoryMission.id}. {activeTarget.label}
                  </span>
                </button>
              )}
              {hud.inVehicle && hud.vehicleLabel && (
                <div className="flex w-fit items-center gap-2 rounded-lg border border-amber-400/50 bg-slate-950/80 px-2.5 py-1 text-white">
                  <span className="text-[10px] font-extrabold text-amber-300">{hud.vehicleLabel}</span>
                  <span className="font-mono text-xs font-black text-white">{hud.speedKmh} KM/H</span>
                  {isAircraft && (
                    <span className="font-mono text-[10px] font-bold text-sky-300">
                      ALT {hud.altitudeM}m
                    </span>
                  )}
                </div>
              )}
              {hud.atSafeHouseGarage && hud.inVehicle && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.saveCurrentVehicleToGarage()}
                  className="flex w-fit items-center gap-1.5 rounded-lg border border-emerald-300/80 bg-emerald-600 px-2.5 py-1 text-[10px] font-extrabold uppercase text-white shadow-lg active:scale-95 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save to Garage
                </button>
              )}
              {hud.sideMission && (
                <div className="flex w-fit items-center gap-1.5 rounded-lg border border-sky-400/60 bg-sky-950/90 px-2 py-1 text-[10px] font-bold text-sky-200 shadow-lg">
                  <span className="text-sky-300 font-black">TASK:</span>
                  <span className="truncate">{hud.sideMission.title}</span>
                  <span className="rounded bg-sky-500/25 px-1 font-mono text-[9px] text-white">
                    {hud.sideMission.progressText}
                  </span>
                </div>
              )}
              {(hud.pendingJewelleryLoot ?? 0) > 0 && (
                <div className="flex w-fit items-center gap-1.5 rounded-lg border border-rose-400/80 bg-rose-950/90 px-2 py-1 text-[10px] font-black text-rose-200 animate-pulse shadow-lg">
                  ESCAPE POLICE · ₹{(hud.pendingJewelleryLoot ?? 0).toLocaleString('en-IN')} LOOT
                </div>
              )}
              {!hud.inVehicle && (
                <button
                  type="button"
                  onClick={() => setWheelOpen(true)}
                  className="flex w-fit items-center gap-1.5 rounded-lg border border-orange-300/60 bg-slate-950/85 px-2.5 py-1 text-[10px] font-extrabold text-orange-200 hover:bg-slate-900 active:scale-95 cursor-pointer"
                  title="Tap to open Weapon Wheel (or press Q)"
                >
                  <Crosshair className="h-3.5 w-3.5 text-orange-400" />
                  <span>{getWeapon3DSpec(hud.equippedWeapon).shortLabel}</span>
                  <span className="font-mono text-white">
                    {hud.equippedWeapon === 'unarmed'
                      ? '—'
                      : hud.equippedWeapon === 'pistol'
                        ? '∞'
                        : hud.ammo[hud.equippedWeapon] ?? 0}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Top Center: Toast Notification */}
        {!editLayoutMode && hud.toastText && (
          <div
            className="mx-2 hidden sm:block rounded-lg border border-white/20 bg-slate-950/85 px-3.5 py-1.5 text-center text-xs font-extrabold tracking-wide shadow-lg"
            style={{ color: hud.toastColor }}
          >
            {hud.toastText}
          </div>
        )}

        {/* Top Right: Wanted Stars + Day/Night Toggle + Mute */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <div className="flex h-9 items-center gap-0.5 rounded-lg border border-white/20 bg-slate-950/75 px-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${
                  n <= hud.wantedStars
                    ? 'animate-siren-star fill-amber-400 text-amber-300'
                    : 'text-slate-600'
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={handleCycleTime}
            className="flex h-9 items-center gap-1 rounded-lg border border-white/20 bg-slate-950/75 px-2.5 text-[10px] font-bold uppercase text-white active:scale-95 cursor-pointer"
            aria-label={`Change time of day (${hud.timeMode})`}
            title={`Time: ${hud.timeMode}`}
          >
            {renderTimeIcon(hud.timeMode)}
            <span className="hidden sm:inline">{hud.timeMode}</span>
          </button>
          <button
            type="button"
            onClick={handleToggleRain}
            className={`flex h-9 w-9 items-center justify-center rounded-lg border text-white active:scale-95 cursor-pointer ${
              hud.rainEnabled
                ? 'border-sky-300/80 bg-sky-600/85'
                : 'border-white/20 bg-slate-950/75'
            }`}
            aria-label={hud.rainEnabled ? 'Turn off rain' : 'Turn on rain'}
            title={hud.rainEnabled ? 'Rain: ON' : 'Rain: OFF'}
          >
            <CloudRain className={`h-4 w-4 ${hud.rainEnabled ? 'text-white' : 'text-sky-300'}`} />
          </button>
          <div
            style={getControlStyle('mute')}
            {...getDragHandlers('mute')}
            className={`rounded-lg touch-none select-none ${controlEditRing('mute')}`}
          >
            <button
              type="button"
              onClick={() => {
                if (!editLayoutMode) handleToggleMute();
              }}
              className={`flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-slate-950/75 text-white active:scale-95 cursor-pointer ${innerEditCls}`}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            >
              {hud.muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
            </button>
          </div>
        </div>
      </div>

      {/* ACTIVE ROBBERY PROGRESS BAR */}
      {!overlayOpen && hud.robState && (
        <div className="pointer-events-none fixed left-1/2 top-16 sm:top-20 z-30 -translate-x-1/2 w-[230px] sm:w-[290px] rounded-xl border-2 border-amber-300/90 bg-slate-950/92 p-2 shadow-2xl">
          <div className="flex items-center justify-between text-[10px] font-black uppercase text-amber-200">
            <span className="truncate">{hud.robState.label}</span>
            <span className="font-mono text-emerald-300">
              ₹{hud.robState.reward.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-100"
              style={{ width: `${Math.round(hud.robState.progress * 100)}%` }}
            />
          </div>
          <div className="mt-0.5 text-center text-[9px] font-bold text-slate-300">
            HOLD POSITION · {Math.round(hud.robState.progress * 100)}%
          </div>
        </div>
      )}

      {/* CONTEXTUAL POI INTERACT BUTTON (ROB BANK/SHOP · OPEN GUN/JEWELLERY SHOP · START SIDE MISSION) */}
      {!overlayOpen && hud.nearPoi && !hud.robState && (
        <button
          type="button"
          onClick={() => engineRef.current?.triggerPoiAction()}
          className="fixed bottom-24 sm:bottom-28 left-1/2 z-30 -translate-x-1/2 flex items-center gap-2 rounded-xl border-2 px-4 py-2 text-xs font-black uppercase tracking-wide text-slate-950 shadow-2xl active:scale-95 cursor-pointer"
          style={{
            backgroundColor: hud.nearPoi.cooldownRemaining > 0 ? '#475569' : hud.nearPoi.color,
            borderColor: '#ffffff',
            color: hud.nearPoi.cooldownRemaining > 0 ? '#e2e8f0' : '#020617',
          }}
        >
          <span>
            {hud.nearPoi.cooldownRemaining > 0
              ? `Wait ${hud.nearPoi.cooldownRemaining}s`
              : hud.nearPoi.kind === 'bank'
                ? 'ROB BANK (R)'
                : hud.nearPoi.kind === 'shop'
                  ? 'ROB SHOP (R)'
                  : hud.nearPoi.kind === 'gunshop'
                    ? 'GUN SHOP (R)'
                    : hud.nearPoi.kind === 'jewellery'
                      ? 'JEWELLERS (R)'
                      : `START: ${hud.nearPoi.shortLabel}`}
          </span>
          <span className="rounded bg-black/20 px-1.5 py-0.5 text-[10px]">
            {hud.nearPoi.label}
          </span>
        </button>
      )}

      {/* MOBILE TOAST */}
      {!editLayoutMode && hud.toastText && (
        <div
          className="pointer-events-none sm:hidden fixed left-1/2 top-14 z-20 -translate-x-1/2 rounded-lg border border-white/20 bg-slate-950/88 px-3 py-1 text-center text-[11px] font-extrabold shadow-lg whitespace-nowrap"
          style={{ color: hud.toastColor }}
        >
          {hud.toastText}
        </div>
      )}

      {/* BOTTOM LEFT: Draggable & Resizable Virtual Joystick */}
      {(!overlayOpen || editLayoutMode) && (
        <div
          style={getControlStyle('joystick')}
          {...getDragHandlers('joystick')}
          className={`absolute bottom-5 left-5 z-20 flex flex-col items-center gap-1 rounded-full touch-none select-none ${controlEditRing('joystick')}`}
        >
          <div
            onPointerDown={onJoyDown}
            onPointerMove={onJoyMove}
            onPointerUp={onJoyUp}
            onPointerCancel={onJoyUp}
            className={`relative flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-full border-2 border-white/35 bg-slate-950/45 touch-none ${innerEditCls}`}
          >
            <div
              ref={joyKnobRef}
              className="pointer-events-none h-10 w-10 sm:h-12 sm:w-12 rounded-full border-2 border-amber-300 bg-amber-400/80 shadow-lg"
            />
          </div>
          <span className="text-[9px] font-bold uppercase tracking-wider text-white/80 drop-shadow">
            Move
          </span>
        </div>
      )}

      {/* BOTTOM RIGHT: Clean Non-Overlapping Radial Arc Action Buttons (all draggable/resizable!) */}
      {(!overlayOpen || editLayoutMode) && (
        <div className="pointer-events-none absolute bottom-4 right-4 z-20 h-[168px] w-[228px] sm:h-[188px] sm:w-[252px]">
          {/* Primary FIRE (bottom-right anchor) */}
          <div
            style={getControlStyle('fire')}
            {...getDragHandlers('fire')}
            className={`pointer-events-auto absolute right-[2px] bottom-[2px] rounded-full touch-none select-none ${controlEditRing('fire')}`}
          >
            <button
              type="button"
              onPointerDown={(e) => {
                if (editLayoutMode) return;
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                engineRef.current?.setFireHeld(true);
              }}
              onPointerUp={(e) => {
                if (editLayoutMode) return;
                e.stopPropagation();
                engineRef.current?.setFireHeld(false);
              }}
              onPointerCancel={() => engineRef.current?.setFireHeld(false)}
              className={`flex h-[66px] w-[66px] sm:h-[70px] sm:w-[70px] flex-col items-center justify-center rounded-full border-2 border-amber-200 bg-rose-600/90 text-white shadow-xl active:scale-90 cursor-pointer ${innerEditCls}`}
              aria-label="Fire"
            >
              <Crosshair className="h-6 w-6" />
              <span className="text-[9.5px] font-black uppercase">Fire</span>
            </button>
          </div>

          {/* JUMP (upper-right arc) */}
          {(!hud.inVehicle || editLayoutMode) && (
            <div
              style={getControlStyle('boost')}
              {...getDragHandlers('boost')}
              className={`pointer-events-auto absolute right-[8px] bottom-[84px] rounded-full touch-none select-none ${controlEditRing('boost')}`}
            >
              <button
                type="button"
                onPointerDown={(e) => {
                  if (editLayoutMode) return;
                  e.stopPropagation();
                  engineRef.current?.triggerJump();
                }}
                className={`flex h-[50px] w-[50px] flex-col items-center justify-center rounded-full border-2 border-sky-200/80 bg-sky-600/85 text-white shadow-lg active:scale-90 cursor-pointer ${innerEditCls}`}
                aria-label="Jump"
              >
                <ArrowUp className="h-5 w-5" />
                <span className="text-[8.5px] font-black uppercase leading-none">Jump</span>
              </button>
            </div>
          )}

          {/* PHONE (diagonal mid-arc) */}
          <div
            style={getControlStyle('phone')}
            {...getDragHandlers('phone')}
            className={`pointer-events-auto absolute right-[76px] bottom-[78px] rounded-xl touch-none select-none ${controlEditRing('phone')}`}
          >
            <button
              type="button"
              onClick={() => {
                if (editLayoutMode) return;
                audio.unlock();
                audio.playDialBeep('5');
                setPhoneOpen(true);
              }}
              className={`flex h-[50px] w-[50px] flex-col items-center justify-center rounded-xl border-2 border-emerald-300/80 bg-emerald-600/90 text-white shadow-lg active:scale-95 cursor-pointer ${innerEditCls}`}
              aria-label="Open cheat phone"
            >
              <Phone className="h-4 w-4" />
              <span className="text-[8px] font-black uppercase mt-0.5 leading-none">Phone</span>
            </button>
          </div>

          {/* ENTER / EXIT VEHICLE (inner left-of-Fire arc) */}
          {vehicleActionVisible && (
            <div
              style={getControlStyle('ride')}
              {...getDragHandlers('ride')}
              className={`pointer-events-auto absolute right-[86px] bottom-[8px] rounded-xl touch-none select-none ${controlEditRing('ride')}`}
            >
              <button
                type="button"
                onClick={() => {
                  if (!editLayoutMode) engineRef.current?.triggerEnterExitVehicle();
                }}
                className={`flex h-[52px] min-w-[54px] flex-col items-center justify-center rounded-xl border-2 px-2 text-[8.5px] font-extrabold uppercase tracking-wide shadow-lg active:scale-95 cursor-pointer ${
                  hud.inVehicle
                    ? hud.speedKmh > 20
                      ? 'border-orange-300 bg-rose-700/95 text-amber-100 animate-pulse'
                      : 'border-rose-300 bg-rose-600/90 text-white'
                    : 'border-amber-300 bg-amber-400 text-slate-950'
                } ${innerEditCls}`}
              >
                <CarFront className="h-4 w-4" />
                <span className="leading-none mt-0.5">
                  {hud.inVehicle ? (hud.speedKmh > 20 ? 'Bail' : 'Exit') : 'Ride'}
                </span>
              </button>
            </div>
          )}

          {/* SLOW-MO (outer left-lower arc — smooth 0.35x bullet time) */}
          <div
            style={getControlStyle('special')}
            {...getDragHandlers('special')}
            className={`pointer-events-auto absolute right-[154px] bottom-[10px] rounded-full touch-none select-none ${controlEditRing('special')}`}
          >
            <button
              type="button"
              onClick={() => {
                if (!editLayoutMode) engineRef.current?.toggleSlowMo();
              }}
              className={`flex h-[48px] w-[48px] flex-col items-center justify-center rounded-full border-2 shadow-lg active:scale-90 cursor-pointer ${
                hud.slowMoActive
                  ? 'border-yellow-100 bg-amber-400 text-slate-950 ring-2 ring-yellow-200 animate-pulse'
                  : 'border-amber-300/70 bg-amber-600/85 text-white'
              } ${innerEditCls}`}
              aria-label="Toggle Slow Motion"
              title="Slow-Mo Bullet Time (0.35×)"
            >
              <Zap className="h-4 w-4 fill-current" />
              <span className="text-[8px] font-black uppercase leading-none mt-0.5">
                {hud.slowMoActive ? 'ON' : 'Slow'}
              </span>
            </button>
          </div>
          {/* CROUCH & RELOAD BUTTONS (on foot) */}
          {!hud.inVehicle && !editLayoutMode && (
            <div className="pointer-events-auto absolute right-[68px] bottom-[148px] flex items-center gap-1.5 touch-none select-none">
              <button
                type="button"
                onClick={() => {
                  audio.unlock();
                  engineRef.current?.toggleCrouch();
                }}
                className={`flex h-[46px] min-w-[48px] flex-col items-center justify-center rounded-xl border-2 px-1.5 shadow-lg active:scale-90 cursor-pointer transition-colors ${
                  hud.crouching
                    ? 'border-amber-200 bg-amber-500 text-slate-950'
                    : 'border-slate-300/60 bg-slate-950/85 text-slate-100'
                }`}
                aria-label="Toggle Crouch"
                title="Crouch (C / Ctrl)"
              >
                <ArrowDown className="h-4 w-4" />
                <span className="text-[7.5px] font-black uppercase leading-none mt-0.5">
                  {hud.crouching ? 'Stand' : 'Crouch'}
                </span>
              </button>
              {hud.equippedWeapon !== 'unarmed' && (
                <button
                  type="button"
                  onClick={() => {
                    audio.unlock();
                    engineRef.current?.triggerReload();
                  }}
                  className={`flex h-[46px] min-w-[48px] flex-col items-center justify-center rounded-xl border-2 px-1.5 shadow-lg active:scale-90 cursor-pointer transition-colors ${
                    hud.reloading
                      ? 'border-sky-200 bg-sky-500 text-slate-950'
                      : 'border-sky-300/70 bg-slate-950/85 text-sky-200'
                  }`}
                  aria-label="Reload Weapon"
                  title="Reload (R)"
                >
                  <RotateCw className={`h-4 w-4 ${hud.reloading ? 'animate-spin' : ''}`} />
                  <span className="text-[7.5px] font-black uppercase leading-none mt-0.5">
                    {hud.reloading ? '...' : 'Reload'}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* SCOPE / ADS BUTTON (shown when Sniper / AK-47 / RPG is equipped on foot) */}
          {hasScopedGun && !editLayoutMode && (
            <div className="pointer-events-auto absolute right-[4px] bottom-[152px] touch-none select-none">
              <button
                type="button"
                onClick={() => {
                  audio.unlock();
                  engineRef.current?.toggleAds();
                }}
                className={`flex h-[50px] min-w-[56px] flex-col items-center justify-center rounded-xl border-2 px-2 shadow-lg active:scale-90 cursor-pointer transition-colors ${
                  hud.adsActive
                    ? 'border-emerald-200 bg-emerald-500 text-slate-950 ring-2 ring-emerald-200/80'
                    : 'border-cyan-300/80 bg-slate-950/85 text-cyan-200'
                }`}
                aria-label="Toggle Scope / ADS View"
                title="Scope / ADS Zoom (Right Click or V)"
              >
                <Crosshair className="h-4 w-4" />
                <span className="text-[8px] font-black uppercase leading-none mt-0.5">
                  {hud.adsActive ? 'Exit' : 'Scope'}
                </span>
              </button>
            </div>
          )}

          {/* ROLL LEFT / ROLL RIGHT (aircraft quaternion stunts — shown only in Jet/Heli!) */}
          {isAircraft && !editLayoutMode && (
            <div className="pointer-events-auto absolute right-[4px] bottom-[144px] flex items-center gap-2 touch-none select-none">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  engineRef.current?.setRollInput(-1);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  engineRef.current?.setRollInput(0);
                }}
                onPointerCancel={() => engineRef.current?.setRollInput(0)}
                onPointerLeave={() => engineRef.current?.setRollInput(0)}
                className="flex h-[44px] w-[52px] flex-col items-center justify-center rounded-xl border-2 border-cyan-300/80 bg-cyan-900/85 text-cyan-100 shadow-lg active:scale-90 cursor-pointer"
                aria-label="Roll Left"
              >
                <RotateCcw className="h-4 w-4" />
                <span className="text-[7.5px] font-black uppercase leading-none mt-0.5">Roll L</span>
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  engineRef.current?.setRollInput(1);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  engineRef.current?.setRollInput(0);
                }}
                onPointerCancel={() => engineRef.current?.setRollInput(0)}
                onPointerLeave={() => engineRef.current?.setRollInput(0)}
                className="flex h-[44px] w-[52px] flex-col items-center justify-center rounded-xl border-2 border-cyan-300/80 bg-cyan-900/85 text-cyan-100 shadow-lg active:scale-90 cursor-pointer"
                aria-label="Roll Right"
              >
                <RotateCw className="h-4 w-4" />
                <span className="text-[7.5px] font-black uppercase leading-none mt-0.5">Roll R</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Sniper Scope / Tactical Optic Overlay (scope_overlay.png) */}
      {!overlayOpen && !hud.inVehicle && hud.adsActive && hasScopedGun && (
        <div
          className={`pointer-events-none fixed inset-0 z-10 flex items-center justify-center overflow-hidden ${
            hud.equippedWeapon === 'sniper' ? 'bg-black' : 'bg-black/25'
          }`}
          aria-hidden="true"
        >
          <img
            src="/scope_overlay.png"
            alt=""
            draggable={false}
            className={`h-screen w-screen max-w-none object-contain select-none ${
              hud.equippedWeapon === 'sniper' ? 'scale-[1.12] opacity-100' : 'scale-[1.48] opacity-85'
            }`}
          />
          {hud.equippedWeapon === 'sniper' && (
            <div className="absolute bottom-[10%] left-1/2 -translate-x-1/2 rounded border border-emerald-400/40 bg-black/65 px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-widest text-emerald-300 uppercase">
              {hud.aimTargetHit ? 'TARGET LOCKED · 4X' : 'OPTIC 4X · RMB/SCOPE EXIT'}
            </div>
          )}
        </div>
      )}

      {/* Dynamic Center Crosshair / Aim Reticle */}
      {!overlayOpen && !(hud.adsActive && hasScopedGun) && (() => {
        const armedOnFoot = !hud.inVehicle && hud.equippedWeapon !== 'unarmed';
        const armedInVehicle = hud.inVehicle && (hud.vehicleKind === 'tank' || hud.vehicleKind === 'jet' || hud.vehicleKind === 'heli');
        const showReticle = armedOnFoot || armedInVehicle;
        const hitTarget = Boolean(hud.aimTargetHit) && armedOnFoot;
        const recoilPx = Math.round((hud.crosshairRecoil ?? 0) * 10 + (hud.isFiring ? 3 : 0));
        const ringColor = hitTarget ? '#ef4444' : 'rgba(255,255,255,0.92)';
        const ringSize = (hud.adsActive ? 20 : 26) + recoilPx * 2;
        if (!showReticle) {
          return (
            <div className="pointer-events-none fixed left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
              <div className="h-1.5 w-1.5 rounded-full bg-white/75 shadow-[0_0_4px_rgba(0,0,0,0.85)]" />
            </div>
          );
        }
        return (
          <div
            className="pointer-events-none fixed left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 transition-transform duration-75"
            aria-hidden="true"
          >
            <div
              className="relative flex items-center justify-center rounded-full border-[1.5px] transition-all duration-75"
              style={{
                width: `${ringSize}px`,
                height: `${ringSize}px`,
                borderColor: hitTarget ? 'rgba(239,68,68,0.92)' : 'rgba(255,255,255,0.72)',
                boxShadow: hitTarget ? '0 0 8px rgba(239,68,68,0.55)' : '0 0 4px rgba(0,0,0,0.65)',
              }}
            >
              {/* Top tick */}
              <span
                className="absolute left-1/2 w-[2px] h-[7px] -translate-x-1/2 rounded-full"
                style={{ top: `-${4 + recoilPx * 0.4}px`, backgroundColor: ringColor }}
              />
              {/* Bottom tick */}
              <span
                className="absolute left-1/2 w-[2px] h-[7px] -translate-x-1/2 rounded-full"
                style={{ bottom: `-${4 + recoilPx * 0.4}px`, backgroundColor: ringColor }}
              />
              {/* Left tick */}
              <span
                className="absolute top-1/2 h-[2px] w-[7px] -translate-y-1/2 rounded-full"
                style={{ left: `-${4 + recoilPx * 0.4}px`, backgroundColor: ringColor }}
              />
              {/* Right tick */}
              <span
                className="absolute top-1/2 h-[2px] w-[7px] -translate-y-1/2 rounded-full"
                style={{ right: `-${4 + recoilPx * 0.4}px`, backgroundColor: ringColor }}
              />
              {/* Center dot */}
              <span
                className="h-[3.5px] w-[3.5px] rounded-full"
                style={{ backgroundColor: ringColor }}
              />
            </div>
          </div>
        );
      })()}

      {/* Desktop-only Keyboard Hint Bar (hidden on mobile/touch/Android WebView) */}
      {!overlayOpen && (
        <div className="desktop-hints-only pointer-events-none absolute bottom-2 left-1/2 z-10 -translate-x-1/2 rounded bg-slate-950/65 px-2.5 py-0.5 text-[10px] font-semibold text-white/85 whitespace-nowrap">
          {isAircraft
            ? 'Drag right side: Camera · WASD: Fly/Pitch · Q/C: Roll · E: Exit · F: Fire'
            : 'Drag right side: 360° Camera · WASD + Space + E + Q (Gun) + F (Fire)'}
        </div>
      )}

      {/* 3D PAUSE MENU (contains Story, Edit Layout, Safe House Garage & 2D/3D Switch) */}
      {pauseOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-2.5 sm:p-4" role="dialog" aria-modal="true" aria-label="3D Game Paused">
          <div className="w-full max-w-xs max-h-[94vh] overflow-y-auto rounded-2xl border border-white/15 bg-slate-900 p-4 text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-3xl font-extrabold tracking-wide text-white">Paused</h2>
              <button
                type="button"
                onClick={handleToggleMute}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-slate-800 hover:bg-slate-700 cursor-pointer"
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              >
                {hud.muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setPauseOpen(false)}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 text-sm font-bold text-slate-950 hover:bg-amber-400 active:scale-[0.98] cursor-pointer"
              >
                <Play className="h-4 w-4 fill-slate-950" />
                Resume 3D
              </button>

              <button
                type="button"
                onClick={() => {
                  setPauseOpen(false);
                  onOpenStory();
                }}
                className="flex h-10 w-full items-center justify-between rounded-xl border border-amber-400/45 bg-amber-500/15 px-3.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-amber-300" />
                  कहानी मिशन
                </span>
                <span className="font-mono text-[10px] font-bold text-amber-300">
                  {completedStoryCount}/15
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPauseOpen(false);
                  setEditLayoutMode(true);
                }}
                className="flex h-10 w-full items-center justify-between rounded-xl border border-white/15 bg-slate-800 px-3.5 text-xs font-semibold text-white hover:bg-slate-700 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Move className="h-4 w-4 text-sky-300" />
                  Edit Layout (बटन सेट करें)
                </span>
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-slate-300">
                  DRAG
                </span>
              </button>

              {/* Graphics Quality & Weather Controls */}
              <div className="rounded-xl border border-white/15 bg-slate-800/80 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-slate-300">
                    Graphics Quality
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleRain}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                      hud.rainEnabled
                        ? 'border-sky-300/70 bg-sky-600/80 text-white'
                        : 'border-white/15 bg-slate-900/70 text-sky-200'
                    }`}
                  >
                    <CloudRain className="h-3 w-3" />
                    {hud.rainEnabled ? 'Rain ON' : 'Rain OFF'}
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => {
                    const active = hud.graphicsQuality === q;
                    return (
                      <button
                        key={q}
                        type="button"
                        onClick={() => handleSelectQuality(q)}
                        className={`rounded-lg border py-1.5 text-[10px] font-extrabold uppercase cursor-pointer transition-colors ${
                          active
                            ? 'border-amber-300 bg-amber-400 text-slate-950'
                            : 'border-white/10 bg-slate-900/70 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {q === 'medium' ? 'Med' : q}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Safe House Garage Saved Vehicles */}
              <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/40 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-emerald-300">
                    <Warehouse className="h-3.5 w-3.5" />
                    Villa Garage
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      engineRef.current?.fastTravelTo(-72, 122, 'Safe House Villa');
                      setPauseOpen(false);
                    }}
                    className="text-[10px] font-bold text-emerald-200 underline hover:text-white cursor-pointer"
                  >
                    Go to Villa
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {hud.savedVehicles.map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => {
                        engineRef.current?.spawnFromGarage(kind);
                        engineRef.current?.fastTravelTo(-62, 114, 'Villa Garage');
                        setPauseOpen(false);
                      }}
                      className="rounded-lg border border-emerald-400/30 bg-slate-900/70 px-2 py-1 text-[10px] font-bold text-emerald-100 hover:bg-emerald-800/60 cursor-pointer"
                    >
                      {VEHICLE_SHORT_LABELS[kind] ?? kind}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setPauseOpen(false);
                  setStreetDemoOpen(true);
                }}
                className="flex h-10 w-full items-center justify-between rounded-xl border border-amber-300/45 bg-amber-950/60 px-3.5 text-xs font-semibold text-white hover:bg-amber-900/70 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 text-amber-200">
                  <Sun className="h-4 w-4 text-amber-300" />
                  सड़क नमूना
                </span>
                <span className="rounded-md border border-amber-300/50 bg-amber-500/25 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                  GLB PBR
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPauseOpen(false);
                  onSwitchTo2D();
                }}
                className="flex h-10 w-full items-center justify-between rounded-xl border border-sky-400/45 bg-sky-900/60 px-3.5 text-xs font-semibold text-white hover:bg-sky-800/70 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 text-sky-200">
                  <Layers className="h-4 w-4 text-sky-300" />
                  Camera View
                </span>
                <span className="rounded-md border border-sky-300/50 bg-sky-500/25 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                  SWITCH TO 2D
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPauseOpen(false);
                  onExit();
                }}
                className="mt-1 flex h-10 w-full items-center justify-center gap-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/5 hover:text-white cursor-pointer"
              >
                <Home className="h-3.5 w-3.5" />
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Zoomable & Pannable 3D World Map Modal */}
      {mapSnapshot && (
        <WorldMap3DModal
          snapshot={mapSnapshot}
          onFastTravel={(x, z, label) => engineRef.current?.fastTravelTo(x, z, label)}
          onClose={() => setMapSnapshot(null)}
        />
      )}

      {/* 3D Cheat Code Phone Overlay */}
      {phoneOpen && (
        <CheatPhone3D
          onDialDigit={(d) => audio.playDialBeep(d)}
          onExecuteCheat={(code) => engineRef.current?.executeCheat(code) ?? { ok: false, message: 'Not ready' }}
          onClose={() => setPhoneOpen(false)}
        />
      )}

      {/* 3D Gun Shop & Jewellery Shop Modal */}
      {activeShop && (
        <ShopModal
          mode={activeShop}
          cash={hud.cash ?? cash}
          ownedWeapons3D={hud.ownedWeapons}
          equippedWeapon3D={hud.equippedWeapon}
          ammo3D={hud.ammo}
          ownedJewellery={hud.ownedJewellery}
          pendingJewelleryLoot={hud.pendingJewelleryLoot ?? 0}
          onBuyWeapon3D={(id) => engineRef.current?.buyWeaponItem(id) ?? { ok: false, message: 'Not ready' }}
          onBuyAmmo3D={(id) => engineRef.current?.buyAmmoPack(id) ?? { ok: false, message: 'Not ready' }}
          onEquipWeapon3D={(id) => engineRef.current?.setWeapon(id)}
          onBuyJewellery={(id) => engineRef.current?.buyJewelleryItem(id) ?? { ok: false, message: 'Not ready' }}
          onStealJewellery={() => engineRef.current?.stealJewellery() ?? { ok: false, message: 'Not ready' }}
          onClose={() => setActiveShop(null)}
        />
      )}

      {/* 3D Radial Weapon Wheel (Unarmed + 6 Guns) */}
      {wheelOpen && (
        <WeaponWheel3D
          open={wheelOpen}
          equipped={hud.equippedWeapon}
          ownedWeapons={hud.ownedWeapons}
          ammo={hud.ammo}
          onSelect={(w) => engineRef.current?.setWeapon(w)}
          onClose={() => setWheelOpen(false)}
        />
      )}

      {/* Standalone Realistic PBR GLB Street Demo (lazy-loaded on demand) */}
      {streetDemoOpen && (
        <Suspense fallback={null}>
          <RealisticStreetDemo
            onClose={() => {
              setStreetDemoOpen(false);
              setPauseOpen(true);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
