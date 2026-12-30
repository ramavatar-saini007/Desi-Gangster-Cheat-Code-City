import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Shirt, Zap } from 'lucide-react';
import {
  IconBoost,
  IconCar,
  IconCompass,
  IconCrosshair,
  IconFlag,
  IconFlame,
  IconHorn,
  IconPause,
  IconPhone,
  IconRadio,
  IconShield,
  IconShopBag,
  IconSmartphone,
  IconSpeakerOff,
  IconSpeakerOn,
  IconStar,
} from './DesiIcons';
import {
  clampPlacement,
  HUD_CONTROL_LABELS,
  HudControlId,
  HudLayout,
  MAX_HUD_SCALE,
  MIN_HUD_SCALE,
} from '../hudLayout';
import { HudSnapshot, PLAYER_OUTFITS, WeaponType } from '../types';

interface GameHUDProps {
  hud: HudSnapshot;
  minimapRef: React.RefObject<HTMLCanvasElement | null>;
  hudLayout: HudLayout;
  editLayoutMode: boolean;
  onUpdateHudLayout: (id: HudControlId, patch: Partial<{ dx: number; dy: number; scale: number }>) => void;
  onResetHudLayout: () => void;
  onDoneEditLayout: () => void;
  onJoystickChange: (x: number, y: number) => void;
  onFireChange: (firing: boolean) => void;
  onHandbrakeChange: (active: boolean) => void;
  onEnterExit: () => void;
  onBoostJump: () => void;
  onTriggerSpecial: () => void;
  onOpenWeaponWheel: () => void;
  onCycleOutfit: () => void;
  onHorn: () => void;
  onToggleRadio: () => void;
  onOpenPhone: () => void;
  onOpenMap: () => void;
  onOpenShop: () => void;
  onStartMission: () => void;
  onOpenPause: () => void;
  onToggleMute: () => void;
}

const WEAPON_DISPLAY: Record<WeaponType, string> = {
  pistol: 'Pistol',
  shotgun: 'Shotgun',
  hmg: 'Heavy MG',
  laser: 'Laser',
};

function formatVipTime(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  minimapRef,
  hudLayout,
  editLayoutMode,
  onUpdateHudLayout,
  onResetHudLayout,
  onDoneEditLayout,
  onJoystickChange,
  onFireChange,
  onHandbrakeChange,
  onEnterExit,
  onBoostJump,
  onTriggerSpecial,
  onOpenWeaponWheel,
  onCycleOutfit,
  onHorn,
  onToggleRadio,
  onOpenPhone,
  onOpenMap,
  onOpenShop,
  onStartMission,
  onOpenPause,
  onToggleMute,
}) => {
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyTouchIdRef = useRef<number | null>(null);
  const joyMouseDownRef = useRef(false);
  const fireTouchIdsRef = useRef<Set<number>>(new Set());
  const fireMouseDownRef = useRef(false);
  const driftTouchIdsRef = useRef<Set<number>>(new Set());
  const driftMouseDownRef = useRef(false);

  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [fireActive, setFireActive] = useState(false);
  const [driftActive, setDriftActive] = useState(false);
  const [selectedControl, setSelectedControl] = useState<HudControlId>('fire');
  const dragRef = useRef<{
    id: HudControlId;
    pointerId: number;
    startX: number;
    startY: number;
    origDx: number;
    origDy: number;
    origScale: number;
  } | null>(null);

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
          // Ignore browsers that reject synthetic pointer capture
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
            // Ignore release errors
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

  useEffect(() => {
    if (!editLayoutMode) {
      dragRef.current = null;
    }
  }, [editLayoutMode]);

  const updateJoystickFromPoint = useCallback(
    (clientX: number, clientY: number) => {
      const base = joyBaseRef.current;
      if (!base) return;
      const rect = base.getBoundingClientRect();
      const maxRadius = Math.max(20, rect.width * 0.36);
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRadius) {
        dx = (dx / dist) * maxRadius;
        dy = (dy / dist) * maxRadius;
      }
      setKnobOffset({ x: dx, y: dy });
      onJoystickChange(dx / maxRadius, dy / maxRadius);
    },
    [onJoystickChange]
  );

  const resetJoystick = useCallback(() => {
    joyTouchIdRef.current = null;
    joyMouseDownRef.current = false;
    setKnobOffset({ x: 0, y: 0 });
    onJoystickChange(0, 0);
  }, [onJoystickChange]);

  const resetFire = useCallback(() => {
    fireTouchIdsRef.current.clear();
    fireMouseDownRef.current = false;
    setFireActive(false);
    onFireChange(false);
  }, [onFireChange]);

  const resetDrift = useCallback(() => {
    driftTouchIdsRef.current.clear();
    driftMouseDownRef.current = false;
    setDriftActive(false);
    onHandbrakeChange(false);
  }, [onHandbrakeChange]);

  // Global touch/window safety listeners so joystick, fire & drift never stick
  useEffect(() => {
    const onGlobalTouchMove = (e: TouchEvent) => {
      if (joyTouchIdRef.current === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === joyTouchIdRef.current) {
          updateJoystickFromPoint(t.clientX, t.clientY);
          break;
        }
      }
    };

    const onGlobalTouchEndOrCancel = (e: TouchEvent) => {
      if (joyTouchIdRef.current !== null) {
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === joyTouchIdRef.current) {
            resetJoystick();
            break;
          }
        }
      }
      if (fireTouchIdsRef.current.size > 0) {
        let changed = false;
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (fireTouchIdsRef.current.delete(e.changedTouches[i].identifier)) changed = true;
        }
        if (changed && fireTouchIdsRef.current.size === 0 && !fireMouseDownRef.current) {
          setFireActive(false);
          onFireChange(false);
        }
      }
      if (driftTouchIdsRef.current.size > 0) {
        let changed = false;
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (driftTouchIdsRef.current.delete(e.changedTouches[i].identifier)) changed = true;
        }
        if (changed && driftTouchIdsRef.current.size === 0 && !driftMouseDownRef.current) {
          setDriftActive(false);
          onHandbrakeChange(false);
        }
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!joyMouseDownRef.current) return;
      updateJoystickFromPoint(e.clientX, e.clientY);
    };

    const onMouseUp = () => {
      if (joyMouseDownRef.current) resetJoystick();
      if (fireMouseDownRef.current) {
        fireMouseDownRef.current = false;
        if (fireTouchIdsRef.current.size === 0) {
          setFireActive(false);
          onFireChange(false);
        }
      }
      if (driftMouseDownRef.current) {
        driftMouseDownRef.current = false;
        if (driftTouchIdsRef.current.size === 0) {
          setDriftActive(false);
          onHandbrakeChange(false);
        }
      }
    };

    const onBlurOrHide = () => {
      resetJoystick();
      resetFire();
      resetDrift();
    };

    window.addEventListener('touchmove', onGlobalTouchMove, { passive: true });
    window.addEventListener('touchend', onGlobalTouchEndOrCancel, { passive: true });
    window.addEventListener('touchcancel', onGlobalTouchEndOrCancel, { passive: true });
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('blur', onBlurOrHide);
    document.addEventListener('visibilitychange', onBlurOrHide);

    return () => {
      window.removeEventListener('touchmove', onGlobalTouchMove);
      window.removeEventListener('touchend', onGlobalTouchEndOrCancel);
      window.removeEventListener('touchcancel', onGlobalTouchEndOrCancel);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('blur', onBlurOrHide);
      document.removeEventListener('visibilitychange', onBlurOrHide);
    };
  }, [updateJoystickFromPoint, resetJoystick, resetFire, resetDrift, onFireChange, onHandbrakeChange]);

  const handleJoyTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (editLayoutMode) return;
    e.stopPropagation();
    if (joyTouchIdRef.current !== null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    joyTouchIdRef.current = touch.identifier;
    updateJoystickFromPoint(touch.clientX, touch.clientY);
  };

  const handleFireTouchStart = (e: React.TouchEvent<HTMLButtonElement>) => {
    if (editLayoutMode) return;
    e.stopPropagation();
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      fireTouchIdsRef.current.add(e.changedTouches[i].identifier);
    }
    setFireActive(true);
    onFireChange(true);
  };

  const handleDriftTouchStart = (e: React.TouchEvent<HTMLButtonElement>) => {
    if (editLayoutMode) return;
    e.stopPropagation();
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      driftTouchIdsRef.current.add(e.changedTouches[i].identifier);
    }
    setDriftActive(true);
    onHandbrakeChange(true);
  };

  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const armorPct = Math.max(0, Math.min(100, (hud.armor / Math.max(1, hud.maxArmor)) * 100));
  const specialPct = Math.max(0, Math.min(100, hud.specialEnergy));
  const vehHpPct = Math.max(0, Math.min(100, (hud.vehicleHp / hud.vehicleMaxHp) * 100));
  const currentOutfit = PLAYER_OUTFITS.find((o) => o.id === hud.outfitId) ?? PLAYER_OUTFITS[0];

  const firePointerAction = (action: () => void) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (editLayoutMode) return;
    e.stopPropagation();
    e.preventDefault();
    action();
  };

  const innerBtnEditCls = editLayoutMode ? 'pointer-events-none' : '';

  const controlEditRing = (id: HudControlId) =>
    editLayoutMode
      ? selectedControl === id
        ? 'z-[55] ring-2 ring-amber-300 ring-offset-1 ring-offset-black/75 cursor-move'
        : 'z-[52] ring-1 ring-dashed ring-amber-200/70 cursor-move opacity-95'
      : '';

  const selectedLabel =
    selectedControl === 'boost'
      ? hud.inVehicle
        ? hud.vehicleType === 'helicopter'
          ? 'TURBO'
          : 'BOOST'
        : 'JUMP'
      : selectedControl === 'ride'
        ? hud.inVehicle
          ? hud.vehicleType === 'helicopter'
            ? 'LAND'
            : 'EXIT'
          : 'RIDE'
        : HUD_CONTROL_LABELS[selectedControl];

  const selectedScale = hudLayout[selectedControl].scale;
  const nudgeSelectedScale = (delta: number) => {
    const next = Math.max(MIN_HUD_SCALE, Math.min(MAX_HUD_SCALE, Number((selectedScale + delta).toFixed(2))));
    onUpdateHudLayout(selectedControl, { scale: next });
  };

  return (
    <div
      className={`pointer-events-none fixed inset-0 flex flex-col justify-between p-1.5 sm:p-2.5 ${
        editLayoutMode ? 'z-50 bg-[#0d0a07]/45' : 'z-20'
      }`}
    >
      {/* Dynamic center aim reticle (expands & flashes red while firing) */}
      {!editLayoutMode && !hud.weaponWheelOpen && (
        <div
          className="pointer-events-none fixed left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2"
          aria-hidden="true"
        >
          <div
            className="relative flex items-center justify-center rounded-full border-[1.5px] transition-all duration-75"
            style={{
              width: fireActive ? '34px' : '24px',
              height: fireActive ? '34px' : '24px',
              borderColor: fireActive ? 'rgba(239,68,68,0.9)' : 'rgba(255,255,255,0.45)',
            }}
          >
            <span
              className="absolute left-1/2 -top-1.5 h-[5px] w-[1.5px] -translate-x-1/2 rounded-full"
              style={{ backgroundColor: fireActive ? '#ef4444' : 'rgba(255,255,255,0.75)' }}
            />
            <span
              className="absolute left-1/2 -bottom-1.5 h-[5px] w-[1.5px] -translate-x-1/2 rounded-full"
              style={{ backgroundColor: fireActive ? '#ef4444' : 'rgba(255,255,255,0.75)' }}
            />
            <span
              className="absolute top-1/2 -left-1.5 h-[1.5px] w-[5px] -translate-y-1/2 rounded-full"
              style={{ backgroundColor: fireActive ? '#ef4444' : 'rgba(255,255,255,0.75)' }}
            />
            <span
              className="absolute top-1/2 -right-1.5 h-[1.5px] w-[5px] -translate-y-1/2 rounded-full"
              style={{ backgroundColor: fireActive ? '#ef4444' : 'rgba(255,255,255,0.75)' }}
            />
            <span
              className="h-[3px] w-[3px] rounded-full"
              style={{ backgroundColor: fireActive ? '#ef4444' : 'rgba(255,255,255,0.85)' }}
            />
          </div>
        </div>
      )}

      {/* EDIT LAYOUT TOOLBAR */}
      {editLayoutMode && (
        <div className="pointer-events-auto fixed left-1/2 top-2 z-[60] flex max-w-[96vw] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-xl border border-amber-300/65 bg-[#19130d]/95 px-2.5 py-1.5 shadow-2xl">
          <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-amber-300 whitespace-nowrap">
            DRAG: {selectedLabel}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => nudgeSelectedScale(-0.1)}
              className="desi-btn-metal desi-btn-slate h-7 w-7 rounded-md text-sm font-extrabold leading-none cursor-pointer"
              aria-label="Shrink selected button"
            >
              −
            </button>
            <span className="font-mono-num min-w-[38px] text-center text-[10px] font-bold text-white">
              {Math.round(selectedScale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => nudgeSelectedScale(0.1)}
              className="desi-btn-metal desi-btn-slate h-7 w-7 rounded-md text-sm font-extrabold leading-none cursor-pointer"
              aria-label="Enlarge selected button"
            >
              +
            </button>
          </div>
          <button
            type="button"
            onClick={onResetHudLayout}
            className="desi-btn-metal desi-btn-slate h-7 rounded-md px-2 text-[10px] font-bold uppercase cursor-pointer whitespace-nowrap"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={onDoneEditLayout}
            className="desi-btn-metal desi-btn-green h-7 rounded-md px-2.5 text-[10px] font-extrabold uppercase cursor-pointer whitespace-nowrap"
          >
            Save
          </button>
        </div>
      )}

      {/* TOP ROW: Quick utility cluster (Left) | Mission/Toast/Busted (Center) | GTA 5 Cash, Flashing Wanted Stars & Weapon (Right) */}
      <div className="flex items-start justify-between gap-1.5 sm:gap-2.5">
        {/* TOP-LEFT: Compact editable quick buttons (Outfit, Mission, Shop, Mute, Pause) + Zone badge */}
        <div className="pointer-events-auto flex flex-col items-start gap-1">
          <div className="flex items-center gap-1">
            <div
              style={getControlStyle('pause')}
              {...getDragHandlers('pause')}
              className={`rounded-[5px] touch-none select-none ${controlEditRing('pause')}`}
            >
              <button
                type="button"
                tabIndex={editLayoutMode ? -1 : 0}
                onPointerDown={firePointerAction(onOpenPause)}
                className={`desi-btn-metal desi-btn-slate flex h-6 w-6 sm:h-8 sm:w-8 items-center justify-center rounded-[5px] cursor-pointer touch-none ${innerBtnEditCls}`}
                aria-label="Pause game"
              >
                <IconPause className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#fcd34d]" />
              </button>
            </div>
            <div
              style={getControlStyle('mission')}
              {...getDragHandlers('mission')}
              className={`rounded-[5px] touch-none select-none ${controlEditRing('mission')}`}
            >
              <button
                type="button"
                tabIndex={editLayoutMode ? -1 : 0}
                onPointerDown={firePointerAction(onStartMission)}
                className={`desi-btn-metal desi-btn-amber flex h-6 w-6 sm:h-8 sm:w-8 items-center justify-center rounded-[5px] cursor-pointer touch-none ${innerBtnEditCls}`}
                aria-label="Start next side mission"
                title="Start Side Mission"
              >
                <IconFlag className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            </div>
            <div
              style={getControlStyle('shop')}
              {...getDragHandlers('shop')}
              className={`rounded-[5px] touch-none select-none ${controlEditRing('shop')}`}
            >
              <button
                type="button"
                tabIndex={editLayoutMode ? -1 : 0}
                onPointerDown={firePointerAction(onOpenShop)}
                className={`desi-btn-metal desi-btn-green flex h-6 w-6 sm:h-8 sm:w-8 items-center justify-center rounded-[5px] cursor-pointer touch-none ${innerBtnEditCls}`}
                aria-label="Open Cash Shop"
                title="Cash Shop"
              >
                <IconShopBag className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            </div>
            <div
              style={getControlStyle('outfit')}
              {...getDragHandlers('outfit')}
              className={`rounded-[5px] touch-none select-none ${controlEditRing('outfit')}`}
            >
              <button
                type="button"
                tabIndex={editLayoutMode ? -1 : 0}
                onPointerDown={firePointerAction(onCycleOutfit)}
                className={`desi-btn-metal desi-btn-slate relative flex h-6 sm:h-8 items-center gap-1 rounded-[5px] px-1.5 sm:px-2 cursor-pointer touch-none ${innerBtnEditCls}`}
                aria-label="Switch outfit look"
                title="Change Outfit (U)"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full border border-white/70 shrink-0"
                  style={{ backgroundColor: currentOutfit.swatch }}
                />
                <Shirt className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-200 hidden sm:block" />
                <span className="text-[7px] sm:text-[9px] font-extrabold uppercase tracking-wide text-amber-100 leading-none">
                  {currentOutfit.shortLabel}
                </span>
              </button>
            </div>
            <div
              style={getControlStyle('mute')}
              {...getDragHandlers('mute')}
              className={`rounded-[5px] touch-none select-none ${controlEditRing('mute')}`}
            >
              <button
                type="button"
                tabIndex={editLayoutMode ? -1 : 0}
                onPointerDown={firePointerAction(onToggleMute)}
                className={`desi-btn-metal desi-btn-slate flex h-6 w-6 sm:h-8 sm:w-8 items-center justify-center rounded-[5px] cursor-pointer touch-none ${innerBtnEditCls}`}
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              >
                {hud.muted ? (
                  <IconSpeakerOff className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-300" />
                ) : (
                  <IconSpeakerOn className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-300" />
                )}
              </button>
            </div>
          </div>

          <div className={`flex items-center gap-1 ${editLayoutMode ? 'opacity-25 pointer-events-none' : ''}`}>
            <span className="rounded-[3px] bg-[#141821]/78 px-1.5 py-0.5 text-[7px] sm:text-[9px] font-bold tracking-wider uppercase text-[#fcd34d] border border-[#c29b5c]/45 whitespace-nowrap max-w-[128px] truncate leading-none">
              {hud.zoneName}
            </span>
            {hud.hasWaypoint && (
              <span className="inline-flex items-center gap-0.5 rounded-[3px] bg-[#0e2030]/80 border border-sky-400/40 px-1.5 py-0.5 text-[7px] sm:text-[9px] text-[#7dd3fc] font-mono-num font-bold leading-none whitespace-nowrap">
                <IconCompass className="w-2.5 h-2.5 shrink-0" />
                {hud.gpsDistanceM}m
              </span>
            )}
          </div>
        </div>

        {/* CENTER: Active Mission Tracker + Busted Warning + Chaos Combo / Drift + Toast */}
        <div className={`flex flex-1 flex-col items-center gap-1 min-w-0 px-1 ${editLayoutMode ? 'opacity-20 pointer-events-none' : ''}`}>
          {hud.bustedProgress > 0.05 && (
            <div className="flex flex-col items-center rounded-md border border-blue-400/80 bg-[#0b152a]/90 px-2.5 py-1 shadow-lg">
              <span className="font-display text-[10px] sm:text-xs font-extrabold uppercase tracking-widest animate-siren-star leading-none">
                GETTING BUSTED!
              </span>
              <div className="mt-1 h-1.5 w-24 sm:w-32 overflow-hidden rounded-full bg-black/75">
                <div
                  className="h-full bg-gradient-to-r from-blue-500 to-red-500 transition-all duration-75"
                  style={{ width: `${Math.round(hud.bustedProgress * 100)}%` }}
                />
              </div>
            </div>
          )}

          {hud.activeMission && (
            <div
              className="desi-plate-amber desi-trim-top relative flex flex-col items-center rounded-md px-2 pt-1.5 pb-0.5 sm:px-3 sm:pt-2 sm:pb-1 max-w-full"
              role="status"
            >
              <div className="flex items-center gap-1.5 text-[9px] sm:text-[11px] font-bold text-[#fde68a] whitespace-nowrap leading-tight">
                <IconFlag className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0 text-[#fbbf24]" />
                <span className="truncate max-w-[115px] sm:max-w-none uppercase tracking-wide font-display">
                  {hud.activeMission.title}
                </span>
                <span className="font-mono-num text-white">
                  {hud.activeMission.progress}/{hud.activeMission.target}
                </span>
                {hud.activeMission.timeLeft !== null && (
                  <span
                    className={`font-mono-num ${
                      hud.activeMission.timeLeft <= 10 ? 'text-rose-300 animate-pulse' : 'text-sky-200'
                    }`}
                  >
                    {hud.activeMission.timeLeft}s
                  </span>
                )}
              </div>
              <span className="text-[8px] sm:text-[10px] text-[#f5e7c9] truncate max-w-[165px] sm:max-w-[300px] leading-tight">
                {hud.activeMission.objective}
              </span>
            </div>
          )}

          {/* Animated Chaos Combo Badge + Live Drift Cash Strip */}
          {(hud.comboMultiplier > 1 || hud.activeDriftCash > 0) && (
            <div className="flex items-center gap-1">
              {hud.comboMultiplier > 1 && (
                <div className="flex flex-col items-center rounded-[4px] bg-[#3f160c]/82 px-2 py-0.5 border border-[#f59e0b]/75 shadow-md">
                  <div className="flex items-center gap-0.5 text-[9px] sm:text-[11px] font-extrabold text-[#fde047] whitespace-nowrap leading-none">
                    <IconFlame className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-[#fb923c] animate-pulse" />
                    <span className="font-mono-num">{hud.comboMultiplier}x</span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-[2px] bg-black/70 mt-0.5">
                    <div
                      className="h-full bg-gradient-to-r from-orange-600 to-amber-300 transition-all duration-100"
                      style={{ width: `${Math.round(hud.comboProgress * 100)}%` }}
                    />
                  </div>
                </div>
              )}
              {hud.activeDriftCash > 0 && (
                <div className="rounded-[4px] bg-[#0b2a34]/82 px-2 py-0.5 border border-cyan-300/70 shadow-md text-[9px] sm:text-[11px] font-extrabold text-[#a5f3fc] font-mono-num whitespace-nowrap leading-none">
                  DRIFT +₹{hud.activeDriftCash}
                </div>
              )}
            </div>
          )}

          {hud.toastText && (
            <div
              className="hidden sm:flex desi-plate items-center justify-center rounded-md px-3.5 py-1"
              role="status"
            >
              <span
                className="font-display text-base font-extrabold tracking-wider uppercase whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
                style={{ color: hud.toastColor }}
              >
                {hud.toastText}
              </span>
            </div>
          )}
        </div>

        {/* TOP-RIGHT: GTA 5 Style Wanted Stars (Red/Blue Flash) + Cash + Speedometer + Editable Weapon Wheel Trigger */}
        <div className={`pointer-events-auto flex flex-col items-end gap-1 ${editLayoutMode ? 'opacity-90' : ''}`}>
          {/* Wanted Stars Row */}
          <div className="flex items-center gap-1 rounded-[4px] bg-[#0c1118]/72 border border-white/10 px-1.5 py-0.5">
            {(hud.godMode || hud.isLifetimeVip || hud.vipRemainingMs !== null) && (
              <div className="flex items-center gap-0.5 text-[8px] sm:text-[9px] font-bold text-[#fde047] mr-0.5 whitespace-nowrap leading-none">
                {hud.godMode && <IconShield className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-[#fde047]" />}
                {hud.isLifetimeVip && <span>VIP</span>}
                {!hud.isLifetimeVip && hud.vipRemainingMs !== null && (
                  <span className="font-mono-num">{formatVipTime(hud.vipRemainingMs)}</span>
                )}
              </div>
            )}
            <div className="flex items-center gap-0.5" aria-label={`Wanted level ${hud.wantedStars} of 5`}>
              {[1, 2, 3, 4, 5].map((star) => {
                const active = star <= hud.wantedStars;
                return (
                  <IconStar
                    key={star}
                    filled={active}
                    className={`w-3.5 h-3.5 sm:w-4 sm:h-4 transition-all ${
                      active
                        ? hud.wantedCooling
                          ? 'animate-siren-evade'
                          : 'animate-siren-star'
                        : 'text-slate-600/65'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Evade bar when hiding outside blue/red radar circles */}
          {hud.wantedStars > 0 && hud.wantedCooling && (
            <div className="flex items-center gap-1 rounded-[3px] bg-[#0c182c]/82 border border-sky-400/40 px-1.5 py-0.5 text-[7px] sm:text-[8px] text-sky-200 leading-none">
              <span className="uppercase tracking-wider font-extrabold">Evading</span>
              <div className="h-1 w-12 sm:w-16 overflow-hidden rounded-full bg-black/75">
                <div
                  className="h-full bg-sky-300 transition-all duration-100"
                  style={{ width: `${Math.round(hud.wantedCooldownProgress * 100)}%` }}
                />
              </div>
            </div>
          )}

          {/* GTA 5 Cash readout */}
          <div className="rounded-[4px] bg-[#0c1118]/72 border border-emerald-400/30 px-2 py-0.5 font-mono-num font-extrabold text-[#4ade80] text-xs sm:text-base tracking-tight leading-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
            ₹{hud.cash.toLocaleString('en-IN')}
          </div>

          {/* Editable Weapon Wheel Trigger */}
          <div
            style={getControlStyle('weapon')}
            {...getDragHandlers('weapon')}
            className={`rounded-[5px] touch-none select-none ${controlEditRing('weapon')}`}
          >
            <button
              type="button"
              tabIndex={editLayoutMode ? -1 : 0}
              onPointerDown={firePointerAction(onOpenWeaponWheel)}
              className={`desi-btn-metal desi-btn-slate flex items-center gap-1 rounded-[5px] px-2 py-0.5 sm:px-2.5 sm:py-1 cursor-pointer touch-none ${innerBtnEditCls}`}
              title="Open Weapon Wheel (Q)"
              aria-label="Open Weapon Wheel"
            >
              <span className="font-display text-[10px] sm:text-xs font-extrabold uppercase tracking-wide text-[#fde047] leading-none">
                {WEAPON_DISPLAY[hud.weapon]}
              </span>
              <span className="text-[8px] sm:text-[9px] text-amber-200/80 leading-none">◎</span>
            </button>
          </div>

          {/* Vehicle HP & speed readout when driving */}
          {hud.inVehicle && (
            <div className="flex items-center gap-1.5 rounded-[4px] bg-[#0c1118]/72 border border-amber-400/30 px-1.5 py-0.5 text-[8px] sm:text-[10px] text-amber-200">
              <div className="h-1.5 w-12 sm:w-16 overflow-hidden rounded-[2px] bg-black/75">
                <div
                  className="h-full bg-gradient-to-r from-amber-700 to-amber-300 transition-all duration-150"
                  style={{ width: `${vehHpPct}%` }}
                />
              </div>
              <span className="font-mono-num whitespace-nowrap leading-none font-bold">{hud.speedKmh} km/h</span>
            </div>
          )}
        </div>
      </div>

      {/* MOBILE TOAST */}
      {hud.toastText && (
        <div className="sm:hidden desi-plate self-center rounded-[4px] px-2.5 py-0.5 -mt-1">
          <span
            className="font-display text-xs font-extrabold tracking-wider uppercase whitespace-nowrap"
            style={{ color: hud.toastColor }}
          >
            {hud.toastText}
          </span>
        </div>
      )}

      {/* BOTTOM ROW: GTA 5 Bottom-Left Radar + Bars & Joystick (Left) | Compact Action Controls (Right) */}
      <div className="flex items-end justify-between pb-0.5 gap-2">
        {/* BOTTOM-LEFT CLUSTER: GTA 5 Framed Radar with Health/Armor/Special bars + Movement Joystick */}
        <div className="pointer-events-auto flex items-end gap-1.5 sm:gap-2.5">
          {/* GTA 5 Square/Rounded Radar + Fused Green Health / Blue Armor / Yellow Special Bars */}
          <div
            style={getControlStyle('map')}
            {...getDragHandlers('map')}
            className={`gta-radar-frame rounded-[6px] p-1 touch-none select-none ${controlEditRing('map')}`}
          >
            <button
              type="button"
              tabIndex={editLayoutMode ? -1 : 0}
              onPointerDown={firePointerAction(onOpenMap)}
              className={`group relative block overflow-hidden rounded-[3px] cursor-pointer touch-none ${innerBtnEditCls}`}
              aria-label="Open full-screen City Map and GPS"
              title="Tap or press M / Tab to open City Map"
            >
              <canvas
                ref={minimapRef}
                width={136}
                height={104}
                className="block w-[78px] h-[58px] sm:w-[116px] sm:h-[82px]"
              />
              <span className="absolute top-0.5 right-0.5 rounded-[2px] bg-[#0b1019]/82 px-1 py-px text-[6px] sm:text-[7.5px] font-extrabold tracking-widest text-amber-200 leading-none uppercase">
                MAP
              </span>
            </button>

            {/* Fused GTA 5 3-bar strip directly beneath the radar */}
            <div className="mt-1 flex flex-col gap-[2px]">
              {/* Health (Green) */}
              <div className="flex items-center gap-0.5">
                <div className="h-[5px] sm:h-[6px] flex-1 overflow-hidden rounded-[1px] bg-black/80">
                  <div
                    className="h-full transition-all duration-150"
                    style={{
                      width: `${hpPct}%`,
                      background: hud.godMode
                        ? '#facc15'
                        : hpPct > 35
                          ? '#22c55e'
                          : '#ef4444',
                    }}
                  />
                </div>
              </div>
              {/* Armor (Blue) + Special Ability (Yellow) side-by-side just like GTA 5 */}
              <div className="flex items-center gap-[3px]">
                <div className="h-[4px] sm:h-[5px] flex-1 overflow-hidden rounded-[1px] bg-black/80" title={`Armor ${hud.armor}`}>
                  <div
                    className="h-full bg-[#38bdf8] transition-all duration-150"
                    style={{ width: `${armorPct}%` }}
                  />
                </div>
                <div className="h-[4px] sm:h-[5px] flex-1 overflow-hidden rounded-[1px] bg-black/80" title={`Special ${hud.specialEnergy}%`}>
                  <div
                    className={`h-full transition-all duration-100 ${hud.specialActive ? 'bg-[#fef08a] animate-pulse' : 'bg-[#facc15]'}`}
                    style={{ width: `${specialPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Movement Joystick */}
          <div
            style={getControlStyle('joystick')}
            {...getDragHandlers('joystick')}
            className={`pointer-events-auto rounded-full touch-none select-none ${controlEditRing('joystick')}`}
          >
            <div
              ref={joyBaseRef}
              onTouchStart={handleJoyTouchStart}
              onMouseDown={(e) => {
                if (editLayoutMode) return;
                e.preventDefault();
                joyMouseDownRef.current = true;
                updateJoystickFromPoint(e.clientX, e.clientY);
              }}
              className={`desi-tyre-ring relative flex h-[70px] w-[70px] sm:h-[92px] sm:w-[92px] items-center justify-center rounded-full touch-none cursor-grab active:cursor-grabbing ${innerBtnEditCls}`}
              aria-label="Movement Joystick"
            >
              <div className="absolute top-1.5 h-1 w-1 rounded-full bg-[#e6c27a]/60" />
              <div className="absolute bottom-1.5 h-1 w-1 rounded-full bg-[#e6c27a]/60" />
              <div className="absolute left-1.5 h-1 w-1 rounded-full bg-[#e6c27a]/60" />
              <div className="absolute right-1.5 h-1 w-1 rounded-full bg-[#e6c27a]/60" />

              <div
                className="desi-tyre-knob h-7 w-7 sm:h-10 sm:w-10 rounded-full will-change-transform flex items-center justify-center"
                style={{
                  transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
                }}
              >
                <div className="h-2 w-2 sm:h-3 sm:w-3 rounded-full border border-[#fff7dc]/65 bg-[#7c2d12]/45" />
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM-RIGHT: Ergonomic Non-Overlapping Radial Arc Cluster */}
        <div className="pointer-events-auto relative h-[176px] w-[204px] sm:h-[208px] sm:w-[238px] shrink-0">
          {/* PRIMARY FIRE — bottom-right anchor */}
          <div
            style={getControlStyle('fire')}
            {...getDragHandlers('fire')}
            className={`absolute right-[2px] bottom-[2px] rounded-full touch-none select-none ${controlEditRing('fire')}`}
          >
            <button
              type="button"
              tabIndex={editLayoutMode ? -1 : 0}
              onTouchStart={handleFireTouchStart}
              onMouseDown={(e) => {
                if (editLayoutMode) return;
                e.preventDefault();
                fireMouseDownRef.current = true;
                setFireActive(true);
                onFireChange(true);
              }}
              className={`desi-btn-metal flex h-[64px] w-[64px] sm:h-[72px] sm:w-[72px] flex-col items-center justify-center rounded-full cursor-pointer touch-none ${
                fireActive ? 'desi-btn-red-active scale-95' : 'desi-btn-red'
              } ${innerBtnEditCls}`}
              aria-label="Fire weapon"
            >
              <IconCrosshair className="w-6 h-6 sm:w-7 sm:h-7" />
              <span className="text-[7px] sm:text-[9px] font-extrabold tracking-wider leading-none mt-px uppercase">
                Fire
              </span>
            </button>
          </div>

          {/* BOOST / JUMP — inner upper-right arc */}
          <div
            style={getControlStyle('boost')}
            {...getDragHandlers('boost')}
            className={`absolute right-[6px] bottom-[80px] sm:right-[8px] sm:bottom-[90px] rounded-full touch-none select-none ${controlEditRing('boost')}`}
          >
            <button
              type="button"
              tabIndex={editLayoutMode ? -1 : 0}
              onPointerDown={firePointerAction(onBoostJump)}
              className={`desi-btn-metal desi-btn-gold flex h-[46px] w-[46px] sm:h-[52px] sm:w-[52px] flex-col items-center justify-center rounded-full cursor-pointer touch-none ${innerBtnEditCls}`}
              aria-label={hud.inVehicle ? 'Boost vehicle' : 'Jump'}
            >
              <IconBoost className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="text-[6.5px] sm:text-[7.5px] font-extrabold leading-none mt-px uppercase">
                {hud.inVehicle ? (hud.vehicleType === 'helicopter' ? 'Turbo' : 'Boost') : 'Jump'}
              </span>
            </button>
          </div>

          {/* RIDE / EXIT — inner left-of-Fire arc */}
          <div
            style={getControlStyle('ride')}
            {...getDragHandlers('ride')}
            className={`absolute right-[80px] bottom-[10px] sm:right-[92px] sm:bottom-[12px] rounded-full touch-none select-none ${controlEditRing('ride')}`}
          >
            <button
              type="button"
              tabIndex={editLayoutMode ? -1 : 0}
              onPointerDown={firePointerAction(onEnterExit)}
              className={`desi-btn-metal flex h-[46px] w-[46px] sm:h-[52px] sm:w-[52px] flex-col items-center justify-center rounded-full cursor-pointer touch-none ${
                hud.inVehicle
                  ? 'desi-btn-sky'
                  : hud.nearVehicle
                    ? 'desi-btn-gold scale-105'
                    : 'desi-btn-slate opacity-80'
              } ${innerBtnEditCls}`}
              aria-label={hud.inVehicle ? 'Exit vehicle' : hud.nearVehicleName ? `Enter ${hud.nearVehicleName}` : 'Enter vehicle'}
            >
              <IconCar className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="text-[6.5px] sm:text-[7.5px] font-extrabold leading-none mt-px whitespace-nowrap uppercase">
                {hud.inVehicle ? (hud.vehicleType === 'helicopter' ? 'Land' : 'Exit') : 'Ride'}
              </span>
            </button>
          </div>

          {/* PHONE — diagonal mid-arc */}
          <div
            style={getControlStyle('phone')}
            {...getDragHandlers('phone')}
            className={`absolute right-[70px] bottom-[74px] sm:right-[80px] sm:bottom-[86px] rounded-xl touch-none select-none ${controlEditRing('phone')}`}
          >
            <button
              type="button"
              tabIndex={editLayoutMode ? -1 : 0}
              onPointerDown={firePointerAction(onOpenPhone)}
              className={`desi-btn-metal desi-btn-green flex h-[46px] w-[46px] sm:h-[52px] sm:w-[52px] flex-col items-center justify-center rounded-xl cursor-pointer touch-none ${innerBtnEditCls}`}
              aria-label="Open Magic Phone Cheat Dialer"
            >
              <IconPhone className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="text-[6.5px] sm:text-[7.5px] font-extrabold leading-none mt-px uppercase tracking-tight">
                Phone
              </span>
            </button>
          </div>

          {/* SLOW-MO (Special Ability) — outer left-lower arc */}
          <div
            style={getControlStyle('special')}
            {...getDragHandlers('special')}
            className={`absolute right-[142px] bottom-[14px] sm:right-[162px] sm:bottom-[14px] rounded-full touch-none select-none ${controlEditRing('special')}`}
          >
            <button
              type="button"
              tabIndex={editLayoutMode ? -1 : 0}
              onPointerDown={firePointerAction(onTriggerSpecial)}
              className={`desi-btn-metal flex h-[44px] w-[44px] sm:h-[50px] sm:w-[50px] flex-col items-center justify-center rounded-full cursor-pointer touch-none ${
                hud.specialActive
                  ? 'desi-btn-gold ring-2 ring-yellow-200 animate-pulse'
                  : hud.specialEnergy >= 18
                    ? 'desi-btn-amber'
                    : 'desi-btn-slate opacity-65'
              } ${innerBtnEditCls}`}
              aria-label="Activate Slow-Motion Special Ability"
              title="Slow-Mo Bullet Time (F)"
            >
              <Zap className="w-4 h-4 sm:w-4 sm:h-4 fill-current" />
              <span className="text-[6px] sm:text-[7px] font-extrabold leading-none mt-px uppercase">
                {hud.specialActive ? 'ON' : 'SLOW'}
              </span>
            </button>
          </div>

          {/* DRIFT — outer mid arc (when driving or editing layout) */}
          {(hud.inVehicle || editLayoutMode) && (
            <div
              style={getControlStyle('drift')}
              {...getDragHandlers('drift')}
              className={`absolute right-[136px] bottom-[70px] sm:right-[156px] sm:bottom-[80px] rounded-full touch-none select-none ${controlEditRing('drift')}`}
            >
              <button
                type="button"
                tabIndex={editLayoutMode ? -1 : 0}
                onTouchStart={handleDriftTouchStart}
                onMouseDown={(e) => {
                  if (editLayoutMode) return;
                  e.preventDefault();
                  driftMouseDownRef.current = true;
                  setDriftActive(true);
                  onHandbrakeChange(true);
                }}
                className={`desi-btn-metal flex h-[44px] w-[44px] sm:h-[50px] sm:w-[50px] flex-col items-center justify-center rounded-full cursor-pointer touch-none ${
                  driftActive ? 'desi-btn-sky ring-2 ring-cyan-200 scale-95' : 'desi-btn-slate'
                } ${innerBtnEditCls}`}
                aria-label="Handbrake Drift"
                title="Hold to Handbrake Drift (C)"
              >
                <span className="text-[7px] sm:text-[8.5px] font-extrabold leading-none uppercase tracking-tight">
                  DRIFT
                </span>
              </button>
            </div>
          )}

          {/* HORN — upper-outer arc (when driving or editing layout) */}
          {(hud.inVehicle || editLayoutMode) && (
            <div
              style={getControlStyle('horn')}
              {...getDragHandlers('horn')}
              className={`absolute right-[122px] bottom-[126px] sm:right-[140px] sm:bottom-[144px] rounded-full touch-none select-none ${controlEditRing('horn')}`}
            >
              <button
                type="button"
                tabIndex={editLayoutMode ? -1 : 0}
                onPointerDown={firePointerAction(onHorn)}
                className={`desi-btn-metal desi-btn-amber flex h-[40px] w-[40px] sm:h-[44px] sm:w-[44px] flex-col items-center justify-center rounded-full cursor-pointer touch-none ${innerBtnEditCls}`}
                aria-label="Honk vehicle horn"
              >
                <IconHorn className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span className="text-[6px] sm:text-[7px] font-extrabold leading-none mt-px uppercase">Horn</span>
              </button>
            </div>
          )}

          {/* RADIO (FM) — upper-center arc (when driving or editing layout) */}
          {(hud.inVehicle || editLayoutMode) && (
            <div
              style={getControlStyle('radio')}
              {...getDragHandlers('radio')}
              className={`absolute right-[66px] bottom-[132px] sm:right-[76px] sm:bottom-[150px] rounded-full touch-none select-none ${controlEditRing('radio')}`}
            >
              <button
                type="button"
                tabIndex={editLayoutMode ? -1 : 0}
                onPointerDown={firePointerAction(onToggleRadio)}
                className={`desi-btn-metal flex h-[40px] w-[40px] sm:h-[44px] sm:w-[44px] flex-col items-center justify-center rounded-full cursor-pointer touch-none ${
                  hud.radioOn ? 'desi-btn-pink' : 'desi-btn-slate opacity-85'
                } ${innerBtnEditCls}`}
                aria-label={hud.radioOn ? 'Turn off FM 98.3 Radio' : 'Turn on FM 98.3 Radio'}
                title="Toggle FM 98.3 Desi Beats (R)"
              >
                <IconRadio className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span className="text-[6px] sm:text-[7px] font-extrabold leading-none mt-px uppercase">
                  {hud.radioOn ? 'FM' : 'OFF'}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Desktop-only keyboard legend (hidden on mobile/touch/Android WebView) */}
      <div className="desktop-hints-only pointer-events-none fixed bottom-2 left-1/2 -translate-x-1/2 items-center gap-1.5 rounded-[4px] bg-[#1a1510]/68 border border-[#c29b5c]/35 px-2.5 py-0.5 text-[10px] text-[#f5e7c9]/80">
        <span>WASD Drive</span>
        <span aria-hidden="true">·</span>
        <span>C Drift</span>
        <span aria-hidden="true">·</span>
        <span className="text-amber-300 font-semibold">Q Wheel</span>
        <span aria-hidden="true">·</span>
        <span className="text-yellow-300 font-semibold">F Slow-Mo</span>
        <span aria-hidden="true">·</span>
        <span>U Outfit</span>
        <span aria-hidden="true">·</span>
        <span>Space Fire</span>
        <span aria-hidden="true">·</span>
        <span>E Vehicle</span>
        <span aria-hidden="true">·</span>
        <span className="text-[#7dd3fc] font-semibold">M Map</span>
        <span aria-hidden="true">·</span>
        <span className="inline-flex items-center gap-0.5 text-[#6ee79c] font-semibold">
          <IconSmartphone className="w-3 h-3" />P Phone
        </span>
      </div>
    </div>
  );
};
