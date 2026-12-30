import React, { useState } from 'react';
import { Car, Check, Crosshair, Crown, Gem, Paintbrush, Shield, ShoppingBag, Siren, Sparkles, Wrench, X } from 'lucide-react';
import { WeaponType } from '../types';
import { GUN_SHOP_ITEMS, JEWELLERY_ITEMS, Weapon3DId } from '../story';
import { ScrollIndicatorBox } from './ScrollIndicatorBox';

const PAINT_OPTIONS = [
  { label: 'Matte Black', color: '#111827' },
  { label: 'Crimson Red', color: '#dc2626' },
  { label: 'Royal Gold', color: '#eab308' },
  { label: 'Electric Blue', color: '#2563eb' },
  { label: 'Neon Green', color: '#22c55e' },
];

interface ShopModalProps {
  mode?: 'classic' | 'gun' | 'jewellery';
  cash: number;
  // Classic 2D props (optional when mode !== 'classic')
  armor?: number;
  maxArmor?: number;
  inVehicle?: boolean;
  unlockedWeapons?: WeaponType[];
  missionsCompleted?: number;
  onBuyArmor?: () => { ok: boolean; message: string };
  onBuyRepairNitro?: () => { ok: boolean; message: string };
  onBuyShotgun?: () => { ok: boolean; message: string };
  onBuyHeavyMg?: () => { ok: boolean; message: string };
  onBuySupercar?: () => { ok: boolean; message: string };
  onPaintVehicle?: (color: string, label: string) => { ok: boolean; message: string };
  onToggleNeon?: (color: string) => { ok: boolean; message: string };
  onOpenStore?: () => void;
  // 3D Gun Shop & Jewellery Shop props
  ownedWeapons3D?: Weapon3DId[];
  equippedWeapon3D?: Weapon3DId;
  ammo3D?: Record<Weapon3DId, number>;
  ownedJewellery?: string[];
  pendingJewelleryLoot?: number;
  onBuyWeapon3D?: (id: Weapon3DId) => { ok: boolean; message: string };
  onBuyAmmo3D?: (id: Weapon3DId) => { ok: boolean; message: string };
  onEquipWeapon3D?: (id: Weapon3DId) => void;
  onBuyJewellery?: (id: string) => { ok: boolean; message: string };
  onStealJewellery?: () => { ok: boolean; message: string };
  onClose: () => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  mode = 'classic',
  cash,
  armor = 0,
  maxArmor = 100,
  inVehicle = false,
  unlockedWeapons = [],
  missionsCompleted = 0,
  onBuyArmor,
  onBuyRepairNitro,
  onBuyShotgun,
  onBuyHeavyMg,
  onBuySupercar,
  onPaintVehicle,
  onToggleNeon,
  onOpenStore,
  ownedWeapons3D = ['unarmed', 'pistol'],
  equippedWeapon3D = 'pistol',
  ammo3D = { unarmed: 0, pistol: 999, smg: 0, shotgun: 0, ak47: 0, sniper: 0, rpg: 0 },
  ownedJewellery = [],
  pendingJewelleryLoot = 0,
  onBuyWeapon3D,
  onBuyAmmo3D,
  onEquipWeapon3D,
  onBuyJewellery,
  onStealJewellery,
  onClose,
}) => {
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [neonPick, setNeonPick] = useState('#06b6d4');

  const hasShotgun = unlockedWeapons.includes('shotgun');
  const hasHmg = unlockedWeapons.includes('hmg');
  const armorFull = armor >= maxArmor;

  const runPurchase = (fn: () => { ok: boolean; message: string }) => {
    const res = fn();
    setFeedback({ ok: res.ok, text: res.message });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Desi Cash Shop"
    >
      <div className="flex w-full max-w-xl max-h-[94vh] flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-900/96 p-3.5 sm:p-4 shadow-2xl">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 pb-2.5">
          <div className="flex items-center gap-2">
            {mode === 'gun' ? (
              <Crosshair className="w-5 h-5 text-orange-400" />
            ) : mode === 'jewellery' ? (
              <Gem className="w-5 h-5 text-fuchsia-400" />
            ) : (
              <ShoppingBag className="w-5 h-5 text-amber-400" />
            )}
            <div>
              <h2 className="font-display text-2xl font-extrabold tracking-wide text-white leading-none">
                {mode === 'gun'
                  ? 'Gun Shop (Hathiyar)'
                  : mode === 'jewellery'
                    ? 'Royal Jewellers'
                    : 'Cash Shop & Garage'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {mode === 'gun'
                  ? 'Buy heavy weapons & ammo · Saved offline'
                  : mode === 'jewellery'
                    ? 'Buy luxury gold/diamonds OR steal & escape 3★!'
                    : `Missions done: ${missionsCompleted} · Auto-saved offline`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            {mode === 'classic' && onOpenStore && (
              <button
                type="button"
                onClick={onOpenStore}
                className="flex h-8 items-center gap-1 rounded-lg border border-amber-300/60 bg-amber-500/20 px-2.5 text-[11px] font-extrabold text-amber-300 hover:bg-amber-500/30 active:scale-95 transition cursor-pointer whitespace-nowrap"
              >
                <Crown className="w-3.5 h-3.5" />
                Store / VIP
              </button>
            )}
            <span className="font-mono-num rounded-lg bg-emerald-950/80 border border-emerald-500/35 px-2.5 py-1 text-xs sm:text-sm font-bold text-emerald-400">
              ₹{cash.toLocaleString('en-IN')}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-white hover:bg-slate-700 cursor-pointer"
              aria-label="Close shop"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`mt-2.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              feedback.ok
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <ScrollIndicatorBox contentClassName="pb-6 pr-0.5" label="Scroll shop">
          {mode === 'gun' ? (
            <div className="mt-3 flex flex-col gap-2">
              {GUN_SHOP_ITEMS.map((w) => {
                const owned = ownedWeapons3D.includes(w.id);
                const equipped = equippedWeapon3D === w.id;
                const count = ammo3D[w.id] ?? 0;
                return (
                  <div
                    key={w.id}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border p-2.5 ${
                      equipped
                        ? 'border-amber-400/70 bg-amber-950/30'
                        : 'border-white/10 bg-slate-800/85'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <Crosshair className={`w-4 h-4 mt-0.5 shrink-0 ${equipped ? 'text-amber-300' : 'text-orange-400'}`} />
                      <div>
                        <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5">
                          {w.label}
                          {equipped && (
                            <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black text-amber-300">
                              EQUIPPED
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400">{w.desc}</div>
                        {owned && w.id !== 'unarmed' && (
                          <div className="mt-0.5 font-mono text-[10px] font-bold text-emerald-300">
                            Ammo: {w.id === 'pistol' ? '∞' : count}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!owned ? (
                        <button
                          type="button"
                          disabled={cash < w.price}
                          onClick={() => onBuyWeapon3D && runPurchase(() => onBuyWeapon3D(w.id))}
                          className="rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-45 cursor-pointer"
                        >
                          Buy ₹{w.price.toLocaleString('en-IN')}
                        </button>
                      ) : (
                        <>
                          {!equipped && onEquipWeapon3D && (
                            <button
                              type="button"
                              onClick={() => {
                                onEquipWeapon3D(w.id);
                                setFeedback({ ok: true, text: `${w.shortLabel} equipped!` });
                              }}
                              className="rounded-lg border border-amber-300/60 bg-amber-500/20 px-2.5 py-1.5 text-[10px] font-extrabold text-amber-200 hover:bg-amber-500/30 cursor-pointer"
                            >
                              Equip
                            </button>
                          )}
                          {w.id !== 'pistol' && w.id !== 'unarmed' && onBuyAmmo3D && (
                            <button
                              type="button"
                              disabled={cash < w.ammoPackPrice}
                              onClick={() => runPurchase(() => onBuyAmmo3D(w.id))}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[10px] font-extrabold text-white hover:bg-emerald-500 disabled:opacity-45 cursor-pointer"
                            >
                              +{w.ammoPackSize} Ammo (₹{w.ammoPackPrice})
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : mode === 'jewellery' ? (
            <div className="mt-3 flex flex-col gap-2.5">
              {/* High-risk STEAL / ROB Banner */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-rose-400/55 bg-rose-950/45 p-3">
                <div className="flex items-start gap-2">
                  <Siren className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs sm:text-sm font-black text-rose-200">
                      Steal / Rob Display Cases (High Risk!)
                    </div>
                    <div className="text-[10px] text-rose-200/80">
                      Triggers instant 3★ alarm · Lose the police to cash ₹25,000–₹40,000!
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={pendingJewelleryLoot > 0}
                  onClick={() => onStealJewellery && runPurchase(() => onStealJewellery())}
                  className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-black uppercase text-white hover:bg-rose-500 disabled:opacity-45 active:scale-95 cursor-pointer shrink-0"
                >
                  {pendingJewelleryLoot > 0 ? 'Escaping...' : 'Steal Loot'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {JEWELLERY_ITEMS.map((item) => {
                  const owned = ownedJewellery.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={owned || cash < item.price}
                      onClick={() => onBuyJewellery && runPurchase(() => onBuyJewellery(item.id))}
                      className="flex flex-col justify-between gap-1.5 rounded-xl border border-white/10 bg-slate-800/85 p-2.5 text-left hover:bg-slate-800 disabled:opacity-55 active:scale-[0.98] transition cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <Gem className="w-4 h-4 shrink-0" style={{ color: item.accentHex }} />
                        <div>
                          <div className="text-xs sm:text-sm font-bold text-white">{item.label}</div>
                          <div className="text-[10px] text-slate-400">{item.desc}</div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="font-mono-num text-emerald-400">
                          {owned ? 'OWNED' : `₹${item.price.toLocaleString('en-IN')}`}
                        </span>
                        {owned && <Check className="w-4 h-4 text-emerald-400" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {/* 1. Full Armor Vest */}
            <button
              type="button"
              disabled={armorFull || cash < 1500}
              onClick={() => onBuyArmor && runPurchase(onBuyArmor)}
              className="flex flex-col justify-between gap-1.5 rounded-xl border border-white/10 bg-slate-800/85 p-2.5 text-left hover:bg-slate-800 disabled:opacity-50 active:scale-[0.98] transition cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-sky-400 shrink-0" />
                <div>
                  <div className="text-xs sm:text-sm font-bold text-white">Full Armor Vest</div>
                  <div className="text-[10px] text-slate-400">+100 Shield ({armor}/{maxArmor})</div>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="font-mono-num text-emerald-400">{armorFull ? 'FULL' : '₹1,500'}</span>
                {armorFull && <Check className="w-4 h-4 text-emerald-400" />}
              </div>
            </button>

            {/* 2. Repair & Nitro Tune */}
            <button
              type="button"
              disabled={!inVehicle || cash < 900}
              onClick={() => onBuyRepairNitro && runPurchase(onBuyRepairNitro)}
              className="flex flex-col justify-between gap-1.5 rounded-xl border border-white/10 bg-slate-800/85 p-2.5 text-left hover:bg-slate-800 disabled:opacity-50 active:scale-[0.98] transition cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-amber-400 shrink-0" />
                <div>
                  <div className="text-xs sm:text-sm font-bold text-white">Repair & Nitro Tune</div>
                  <div className="text-[10px] text-slate-400">
                    {inVehicle ? 'Fix HP + instant turbo boost' : 'Enter a vehicle first'}
                  </div>
                </div>
              </div>
              <span className="font-mono-num text-xs font-bold text-emerald-400">₹900</span>
            </button>

            {/* 3. Desi Shotgun */}
            <button
              type="button"
              disabled={hasShotgun || cash < 3200}
              onClick={() => onBuyShotgun && runPurchase(onBuyShotgun)}
              className="flex flex-col justify-between gap-1.5 rounded-xl border border-white/10 bg-slate-800/85 p-2.5 text-left hover:bg-slate-800 disabled:opacity-50 active:scale-[0.98] transition cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Crosshair className="w-4 h-4 text-amber-400 shrink-0" />
                <div>
                  <div className="text-xs sm:text-sm font-bold text-white">Desi Shotgun</div>
                  <div className="text-[10px] text-slate-400">5-pellet spread · Cheat 404</div>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="font-mono-num text-emerald-400">{hasShotgun ? 'OWNED' : '₹3,200'}</span>
                {hasShotgun && <Check className="w-4 h-4 text-emerald-400" />}
              </div>
            </button>

            {/* 4. Unlock Heavy MG Permanently */}
            <button
              type="button"
              disabled={hasHmg || cash < 6500}
              onClick={() => onBuyHeavyMg && runPurchase(onBuyHeavyMg)}
              className="flex flex-col justify-between gap-1.5 rounded-xl border border-white/10 bg-slate-800/85 p-2.5 text-left hover:bg-slate-800 disabled:opacity-50 active:scale-[0.98] transition cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Crosshair className="w-4 h-4 text-orange-400 shrink-0" />
                <div>
                  <div className="text-xs sm:text-sm font-bold text-white">Unlock Heavy MG</div>
                  <div className="text-[10px] text-slate-400">Explosive rounds · Saved offline</div>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="font-mono-num text-emerald-400">{hasHmg ? 'OWNED' : '₹6,500'}</span>
                {hasHmg && <Check className="w-4 h-4 text-emerald-400" />}
              </div>
            </button>

            {/* 5. Buy Supercar Delivery */}
            <button
              type="button"
              disabled={cash < 4500}
              onClick={() => onBuySupercar && runPurchase(onBuySupercar)}
              className="sm:col-span-2 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-800/85 p-2.5 text-left hover:bg-slate-800 disabled:opacity-50 active:scale-[0.98] transition cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Car className="w-4 h-4 text-cyan-400 shrink-0" />
                <div>
                  <div className="text-xs sm:text-sm font-bold text-white">Supercar Delivery</div>
                  <div className="text-[10px] text-slate-400">Spawns neon sports car right beside you</div>
                </div>
              </div>
              <span className="font-mono-num text-xs font-bold text-emerald-400 shrink-0">₹4,500</span>
            </button>
          </div>

          {/* PAINT & NEON GARAGE */}
          <div className="mt-3 rounded-xl border border-cyan-400/20 bg-slate-950/70 p-2.5 sm:p-3">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                <Paintbrush className="w-3.5 h-3.5 text-cyan-400" />
                <span>Paint & Neon Garage</span>
              </div>
              <span className="text-[10px] text-slate-400">
                {inVehicle ? 'Paint ₹750 · Neon ₹800' : 'Enter a vehicle to customize'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {PAINT_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  disabled={!inVehicle || cash < 750}
                  onClick={() => {
                    setNeonPick(opt.color === '#111827' ? '#06b6d4' : opt.color);
                    if (onPaintVehicle) runPurchase(() => onPaintVehicle(opt.color, opt.label));
                  }}
                  className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-800/90 px-2 py-1 text-[10px] font-semibold text-slate-100 hover:bg-slate-700 disabled:opacity-45 active:scale-95 transition cursor-pointer whitespace-nowrap"
                  title={`Paint ${opt.label} (₹750)`}
                >
                  <span
                    className="h-3 w-3 rounded-full border border-white/40 shrink-0"
                    style={{ backgroundColor: opt.color }}
                  />
                  {opt.label}
                </button>
              ))}

              <button
                type="button"
                disabled={!inVehicle}
                onClick={() => onToggleNeon && runPurchase(() => onToggleNeon(neonPick))}
                className="ml-auto flex items-center gap-1 rounded-lg border border-cyan-400/50 bg-cyan-500/20 px-2.5 py-1 text-[10px] font-bold text-cyan-300 hover:bg-cyan-500/30 disabled:opacity-45 active:scale-95 transition cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3 h-3" />
                Neon Underglow (₹800)
              </button>
            </div>
          </div>
            </>
          )}
        </ScrollIndicatorBox>
      </div>
    </div>
  );
};
