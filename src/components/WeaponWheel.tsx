import React from 'react';
import { Hand, Lock, X } from 'lucide-react';
import { GUN_SHOP_ITEMS, Weapon3DId } from '../story';
import { WeaponType } from '../types';

export interface WeaponWheelProps {
  open: boolean;
  equipped: WeaponType;
  unlockedWeapons: WeaponType[];
  onSelect: (w: WeaponType) => void;
  onClose: () => void;
}

export interface WeaponWheel3DProps {
  open: boolean;
  equipped: Weapon3DId;
  ownedWeapons: Weapon3DId[];
  ammo: Record<Weapon3DId, number>;
  onSelect: (w: Weapon3DId) => void;
  onClose: () => void;
}

interface WheelSlot {
  id: WeaponType;
  label: string;
  sub: string;
  hint: string;
  angleDeg: number;
}

const SLOTS_2D: WheelSlot[] = [
  { id: 'pistol', label: 'Pistol', sub: 'Sidearm', hint: 'FREE', angleDeg: -90 },
  { id: 'shotgun', label: 'Shotgun', sub: '5-Pellet', hint: 'Shop / 404', angleDeg: 0 },
  { id: 'hmg', label: 'Heavy MG', sub: 'Explosive', hint: 'Shop / 777', angleDeg: 90 },
  { id: 'laser', label: 'Laser Gun', sub: 'VIP Beam', hint: 'VIP / 555', angleDeg: 180 },
];

const SLOT_ANGLES_3D: Record<Weapon3DId, number> = {
  unarmed: -90,
  pistol: -38.5,
  smg: 12.8,
  shotgun: 64.2,
  ak47: 115.7,
  sniper: 167.1,
  rpg: 218.5,
};

function WeaponIcon({ id, className }: { id: WeaponType | Weapon3DId; className?: string }) {
  if (id === 'unarmed') {
    return <Hand className={className} />;
  }
  if (id === 'pistol') {
    return (
      <svg viewBox="0 0 48 28" className={className} fill="none">
        <path d="M8 7h28v7H21l-4 10H9l4-10H8V7z" fill="currentColor" stroke="#0f172a" strokeWidth="1.8" strokeLinejoin="round" />
        <rect x="23" y="9" width="10" height="2" rx="1" fill="#0f172a" fillOpacity="0.45" />
      </svg>
    );
  }
  if (id === 'smg') {
    return (
      <svg viewBox="0 0 54 28" className={className} fill="none">
        <rect x="10" y="7" width="29" height="8" rx="1.2" fill="currentColor" stroke="#0f172a" strokeWidth="1.5" />
        <rect x="39" y="9.5" width="9" height="3.2" rx="0.8" fill="#cbd5e1" stroke="#0f172a" strokeWidth="1.1" />
        <rect x="20" y="15" width="5.5" height="10" rx="0.8" fill="#1e293b" stroke="#0f172a" strokeWidth="1.2" />
        <rect x="11" y="15" width="5" height="7" rx="0.8" fill="currentColor" stroke="#0f172a" strokeWidth="1.2" />
        <line x1="4" y1="9" x2="10" y2="9" stroke="#cbd5e1" strokeWidth="2" />
      </svg>
    );
  }
  if (id === 'shotgun') {
    return (
      <svg viewBox="0 0 56 26" className={className} fill="none">
        <path d="M4 13l10-4h16v4h22v4H28v2H16l-6 4H4v-10z" fill="currentColor" stroke="#0f172a" strokeWidth="1.6" strokeLinejoin="round" />
        <rect x="34" y="13" width="16" height="1.8" fill="#cbd5e1" />
        <rect x="19" y="14" width="8" height="3.2" rx="1" fill="#78350f" />
      </svg>
    );
  }
  if (id === 'ak47') {
    return (
      <svg viewBox="0 0 60 28" className={className} fill="none">
        <path d="M3 13l9-2h26v4H26l-3 5h-4l1-5H12l-9 3v-5z" fill="currentColor" stroke="#0f172a" strokeWidth="1.4" strokeLinejoin="round" />
        <rect x="38" y="11" width="18" height="2.6" rx="0.6" fill="#cbd5e1" />
        <path d="M27 15h4l2 8-4 1-2-9z" fill="#1e293b" stroke="#0f172a" strokeWidth="1.2" />
        <rect x="3" y="12" width="8" height="5" rx="0.8" fill="#92400e" />
      </svg>
    );
  }
  if (id === 'sniper') {
    return (
      <svg viewBox="0 0 64 28" className={className} fill="none">
        <rect x="4" y="12" width="32" height="5" rx="1" fill="currentColor" stroke="#0f172a" strokeWidth="1.4" />
        <rect x="36" y="13" width="24" height="2.6" rx="0.6" fill="#cbd5e1" />
        <rect x="18" y="7" width="16" height="3.8" rx="1" fill="#38bdf8" stroke="#0f172a" strokeWidth="1.2" />
        <line x1="22" y1="10.8" x2="22" y2="12" stroke="#cbd5e1" strokeWidth="1.6" />
        <line x1="30" y1="10.8" x2="30" y2="12" stroke="#cbd5e1" strokeWidth="1.6" />
        <line x1="42" y1="15.5" x2="46" y2="22" stroke="#94a3b8" strokeWidth="1.5" />
      </svg>
    );
  }
  if (id === 'rpg') {
    return (
      <svg viewBox="0 0 62 28" className={className} fill="none">
        <rect x="10" y="11" width="36" height="6" rx="1.2" fill="currentColor" stroke="#0f172a" strokeWidth="1.5" />
        <path d="M10 10L4 8v12l6-2v-8z" fill="#334155" stroke="#0f172a" strokeWidth="1.2" />
        <path d="M46 9l12 5-12 5V9z" fill="#f97316" stroke="#0f172a" strokeWidth="1.4" strokeLinejoin="round" />
        <rect x="20" y="17" width="4" height="6" rx="0.8" fill="#1e293b" />
        <rect x="32" y="17" width="4" height="5" rx="0.8" fill="#1e293b" />
      </svg>
    );
  }
  if (id === 'hmg') {
    return (
      <svg viewBox="0 0 58 28" className={className} fill="none">
        <rect x="6" y="8" width="44" height="8" rx="1.5" fill="currentColor" stroke="#0f172a" strokeWidth="1.6" />
        <rect x="48" y="10" width="7" height="4" rx="1" fill="#94a3b8" stroke="#0f172a" strokeWidth="1.2" />
        <circle cx="24" cy="19" r="5.5" fill="#1e293b" stroke="#0f172a" strokeWidth="1.6" />
        <circle cx="24" cy="19" r="2.2" fill="#facc15" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 56 26" className={className} fill="none">
      <rect x="6" y="8" width="38" height="10" rx="3" fill="currentColor" stroke="#0f172a" strokeWidth="1.6" />
      <rect x="16" y="11" width="19" height="4" rx="1" fill="#38bdf8" />
      <rect x="44" y="10" width="8" height="6" rx="1" fill="#e0f2fe" stroke="#0284c7" strokeWidth="1.2" />
    </svg>
  );
}

export const WeaponWheel: React.FC<WeaponWheelProps> = ({
  open,
  equipped,
  unlockedWeapons,
  onSelect,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[48] flex items-center justify-center bg-[#070b12]/58 select-none touch-none"
      role="dialog"
      aria-modal="true"
      aria-label="Weapon Wheel"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative h-[268px] w-[268px] sm:h-[324px] sm:w-[324px]">
        <div className="absolute inset-0 rounded-full border-2 border-amber-300/45 bg-[radial-gradient(circle,rgba(15,23,42,0.18)_0%,rgba(15,23,42,0.68)_36%,rgba(2,6,23,0.9)_100%)] shadow-[0_12px_42px_rgba(0,0,0,0.75)]" />
        <div className="pointer-events-none absolute left-1/2 top-4 bottom-4 w-px -translate-x-1/2 bg-white/10 rotate-45" />
        <div className="pointer-events-none absolute left-1/2 top-4 bottom-4 w-px -translate-x-1/2 bg-white/10 -rotate-45" />

        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="absolute left-1/2 top-1/2 flex h-[78px] w-[78px] sm:h-[92px] sm:w-[92px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-2 border-amber-300/65 bg-[#121826]/95 text-center shadow-xl hover:border-white active:scale-95 transition cursor-pointer"
          aria-label="Close Weapon Wheel"
        >
          <span className="font-mono-num text-[9px] sm:text-[10px] font-extrabold tracking-widest text-amber-300">
            0.2x
          </span>
          <span className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wide text-white leading-tight">
            {SLOTS_2D.find((s) => s.id === equipped)?.label ?? equipped}
          </span>
          <span className="mt-0.5 inline-flex items-center gap-0.5 text-[9px] text-slate-300">
            <X className="w-2.5 h-2.5" /> Close
          </span>
        </button>

        {SLOTS_2D.map((slot) => {
          const unlocked = unlockedWeapons.includes(slot.id);
          const isActive = equipped === slot.id;
          const rad = (slot.angleDeg * Math.PI) / 180;
          const rPct = 36;
          const left = 50 + Math.cos(rad) * rPct;
          const top = 50 + Math.sin(rad) * rPct;

          return (
            <button
              key={slot.id}
              type="button"
              disabled={!unlocked}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (!unlocked) return;
                onSelect(slot.id);
              }}
              style={{ left: `${left}%`, top: `${top}%` }}
              className={`absolute flex h-[76px] w-[90px] sm:h-[92px] sm:w-[112px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-2xl border-2 px-1.5 text-center transition ${
                isActive
                  ? 'border-amber-300 bg-amber-500/28 text-amber-100 shadow-[0_0_20px_rgba(250,204,21,0.45)] scale-105 cursor-pointer'
                  : unlocked
                    ? 'border-white/25 bg-slate-900/88 text-white hover:border-amber-300/80 hover:bg-slate-800/95 active:scale-95 cursor-pointer'
                    : 'border-white/10 bg-slate-950/75 text-slate-500 cursor-not-allowed opacity-70'
              }`}
            >
              {unlocked ? (
                <WeaponIcon
                  id={slot.id}
                  className={`h-6 w-12 sm:h-7 sm:w-14 ${isActive ? 'text-amber-300' : 'text-slate-100'}`}
                />
              ) : (
                <Lock className="w-5 h-5 text-slate-500 mb-0.5" />
              )}
              <span className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-wide leading-tight mt-0.5">
                {slot.label}
              </span>
              <span className={`text-[8px] sm:text-[9px] font-semibold leading-none mt-0.5 ${isActive ? 'text-amber-200' : unlocked ? 'text-slate-300' : 'text-amber-400/75'}`}>
                {unlocked ? slot.sub : slot.hint}
              </span>
            </button>
          );
        })}
      </div>

      <div className="pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 rounded-md border border-amber-300/35 bg-slate-950/80 px-3 py-1 text-[10px] sm:text-xs font-bold uppercase tracking-widest text-amber-200">
        Select Weapon · Slow Motion Active
      </div>
    </div>
  );
};

export const WeaponWheel3D: React.FC<WeaponWheel3DProps> = ({
  open,
  equipped,
  ownedWeapons,
  ammo,
  onSelect,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[48] flex items-center justify-center bg-[#070b12]/62 select-none touch-none"
      role="dialog"
      aria-modal="true"
      aria-label="3D Weapon Wheel"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative h-[304px] w-[304px] sm:h-[388px] sm:w-[388px]">
        <div className="absolute inset-0 rounded-full border-2 border-amber-300/45 bg-[radial-gradient(circle,rgba(15,23,42,0.16)_0%,rgba(15,23,42,0.72)_36%,rgba(2,6,23,0.92)_100%)] shadow-[0_14px_48px_rgba(0,0,0,0.8)]" />

        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="absolute left-1/2 top-1/2 flex h-[84px] w-[84px] sm:h-[104px] sm:w-[104px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-2 border-amber-300/65 bg-[#121826]/95 text-center shadow-xl hover:border-white active:scale-95 transition cursor-pointer"
          aria-label="Close 3D Weapon Wheel"
        >
          <span className="text-[9px] font-extrabold tracking-widest text-amber-300 uppercase">
            Arsenal
          </span>
          <span className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wide text-white leading-tight">
            {GUN_SHOP_ITEMS.find((w) => w.id === equipped)?.shortLabel ?? equipped}
          </span>
          <span className="mt-0.5 inline-flex items-center gap-0.5 text-[9px] text-slate-300">
            <X className="w-2.5 h-2.5" /> Close
          </span>
        </button>

        {GUN_SHOP_ITEMS.map((item) => {
          const unlocked = item.id === 'unarmed' || ownedWeapons.includes(item.id);
          const isActive = equipped === item.id;
          const rad = ((SLOT_ANGLES_3D[item.id] ?? -90) * Math.PI) / 180;
          const rPct = 38;
          const left = 50 + Math.cos(rad) * rPct;
          const top = 50 + Math.sin(rad) * rPct;
          const ammoLabel =
            item.id === 'unarmed'
              ? 'Hands'
              : item.id === 'pistol'
                ? '∞'
                : `${ammo[item.id] ?? 0}`;

          return (
            <button
              key={item.id}
              type="button"
              disabled={!unlocked}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (!unlocked) return;
                onSelect(item.id);
                onClose();
              }}
              style={{ left: `${left}%`, top: `${top}%` }}
              className={`absolute flex h-[64px] w-[78px] sm:h-[78px] sm:w-[98px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-2xl border-2 px-1 text-center transition ${
                isActive
                  ? 'border-amber-300 bg-amber-500/28 text-amber-100 shadow-[0_0_20px_rgba(250,204,21,0.45)] scale-105 cursor-pointer'
                  : unlocked
                    ? 'border-white/25 bg-slate-900/90 text-white hover:border-amber-300/80 hover:bg-slate-800 active:scale-95 cursor-pointer'
                    : 'border-white/10 bg-slate-950/80 text-slate-500 cursor-not-allowed opacity-75'
              }`}
            >
              {unlocked ? (
                <WeaponIcon
                  id={item.id}
                  className={`h-5 w-10 sm:h-6 sm:w-12 ${isActive ? 'text-amber-300' : 'text-slate-100'}`}
                />
              ) : (
                <Lock className="w-4 h-4 text-slate-500 mb-0.5" />
              )}
              <span className="font-display text-[11px] sm:text-xs font-extrabold uppercase tracking-wide leading-tight">
                {item.shortLabel}
              </span>
              <span className={`text-[8px] sm:text-[9px] font-bold leading-none mt-0.5 ${isActive ? 'text-amber-200' : unlocked ? 'text-emerald-300' : 'text-amber-400/80'}`}>
                {unlocked ? ammoLabel : `₹${(item.price / 1000).toFixed(1)}k`}
              </span>
            </button>
          );
        })}
      </div>

      <div className="pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 rounded-md border border-amber-300/35 bg-slate-950/80 px-3 py-1 text-[10px] sm:text-xs font-bold uppercase tracking-widest text-amber-200">
        Buy Guns at GUNS Shop · Tap to Equip
      </div>
    </div>
  );
};
