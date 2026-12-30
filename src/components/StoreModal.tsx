import React, { useState } from 'react';
import { Banknote, Ban, Check, Crown, RefreshCw, X } from 'lucide-react';
import {
  PurchaseResult,
  RestoreResult,
  STORE_ITEMS,
  STORE_PRODUCT_IDS,
  StoreProductId,
} from '../billing';
import { ScrollIndicatorBox } from './ScrollIndicatorBox';

interface StoreModalProps {
  cash: number;
  isLifetimeVip: boolean;
  adsRemoved: boolean;
  prices: Partial<Record<StoreProductId, string>>;
  onBuyProduct: (productId: StoreProductId) => Promise<PurchaseResult>;
  onRestorePurchases: () => Promise<RestoreResult>;
  onClose: () => void;
}

export const StoreModal: React.FC<StoreModalProps> = ({
  cash,
  isLifetimeVip,
  adsRemoved,
  prices,
  onBuyProduct,
  onRestorePurchases,
  onClose,
}) => {
  const [busyId, setBusyId] = useState<StoreProductId | 'restore' | null>(null);
  const [status, setStatus] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  const handleBuy = async (id: StoreProductId, title: string) => {
    if (busyId !== null) return;
    setBusyId(id);
    setStatus(null);
    const res = await onBuyProduct(id);
    setBusyId(null);

    if (res.ok) {
      setStatus({
        kind: 'ok',
        text: res.error ?? `${title} unlocked!`,
      });
    } else if (res.cancelled) {
      setStatus({ kind: 'warn', text: 'Purchase cancelled.' });
    } else if (res.pending) {
      setStatus({ kind: 'warn', text: res.error ?? 'Payment is pending confirmation.' });
    } else {
      setStatus({ kind: 'err', text: res.error ?? 'Purchase failed. Please try again.' });
    }
  };

  const handleRestore = async () => {
    if (busyId !== null) return;
    setBusyId('restore');
    setStatus(null);
    const res = await onRestorePurchases();
    setBusyId(null);

    if (!res.supported) {
      setStatus({
        kind: 'warn',
        text: 'Restore works inside the installed Android Google Play app.',
      });
      return;
    }

    if (res.error) {
      setStatus({ kind: 'err', text: res.error });
      return;
    }

    if (res.hasVip || res.hasRemoveAds) {
      const restored: string[] = [];
      if (res.hasVip) restored.push('VIP Pass');
      if (res.hasRemoveAds) restored.push('Remove Ads');
      setStatus({ kind: 'ok', text: `Restored: ${restored.join(' & ')}` });
    } else {
      setStatus({ kind: 'warn', text: 'No previous VIP Pass or Remove Ads purchase found.' });
    }
  };

  const renderIcon = (id: StoreProductId) => {
    if (id === STORE_PRODUCT_IDS.VIP_PASS) {
      return (
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-300/60 bg-amber-500/20 text-amber-300">
          <Crown className="w-5 h-5" />
        </div>
      );
    }
    if (id === STORE_PRODUCT_IDS.CASH_50K) {
      return (
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-300/60 bg-emerald-500/20 text-emerald-300">
          <Banknote className="w-5 h-5" />
        </div>
      );
    }
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-sky-300/60 bg-sky-500/20 text-sky-300">
        <Ban className="w-5 h-5" />
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f0c09]/86 p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Store and VIP"
    >
      <div className="desi-plate desi-trim-top flex w-full max-w-2xl max-h-[94vh] flex-col overflow-hidden rounded-xl p-3.5 sm:p-5">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-amber-300/25 pb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <Crown className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-amber-300 leading-none uppercase">
                Store / VIP
              </h2>
              <p className="text-[10px] sm:text-[11px] text-amber-50/70 truncate">
                Google Play Billing · Instant reward delivery
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono-num rounded-md border border-emerald-400/45 bg-emerald-950/75 px-2 py-1 text-xs sm:text-sm font-bold text-emerald-300">
              ₹{cash.toLocaleString('en-IN')}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="desi-btn-metal desi-btn-slate flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer"
              aria-label="Close Store"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Status feedback */}
        {status && (
          <div
            className={`mt-2.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              status.kind === 'ok'
                ? 'border-emerald-400/45 bg-emerald-950/70 text-emerald-300'
                : status.kind === 'warn'
                  ? 'border-amber-400/45 bg-amber-950/60 text-amber-200'
                  : 'border-rose-400/45 bg-rose-950/70 text-rose-300'
            }`}
            role="status"
          >
            {status.text}
          </div>
        )}

        {/* 3 Play Store items */}
        <ScrollIndicatorBox contentClassName="pb-4" label="Scroll items">
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {STORE_ITEMS.map((item) => {
              const owned =
                (item.id === STORE_PRODUCT_IDS.VIP_PASS && isLifetimeVip) ||
                (item.id === STORE_PRODUCT_IDS.REMOVE_ADS && adsRemoved);
              const priceLabel = prices[item.id] ?? item.defaultPrice;
              const isBuying = busyId === item.id;
              const btnClass =
                item.id === STORE_PRODUCT_IDS.VIP_PASS
                  ? 'desi-btn-gold'
                  : item.id === STORE_PRODUCT_IDS.CASH_50K
                    ? 'desi-btn-green'
                    : 'desi-btn-sky';

              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-2.5 rounded-lg border border-amber-300/30 bg-[#18130e]/85 p-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      {renderIcon(item.id)}
                      <span className="rounded-[3px] border border-amber-300/35 bg-black/45 px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider text-amber-200">
                        {item.badge}
                      </span>
                    </div>

                    <h3 className="mt-2 font-display text-xl font-extrabold text-white leading-tight">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-[11px] leading-snug text-amber-50/75">
                      {item.subtitle}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={owned || busyId !== null}
                    onClick={() => handleBuy(item.id, item.title)}
                    className={`desi-btn-metal ${owned ? 'desi-btn-slate opacity-75' : btnClass} flex h-10 w-full items-center justify-center gap-1.5 rounded-lg text-xs font-extrabold uppercase tracking-wide cursor-pointer disabled:cursor-not-allowed`}
                  >
                    {owned ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-300" />
                        Owned
                      </>
                    ) : isBuying ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        Processing…
                      </>
                    ) : (
                      <span>Buy · {priceLabel}</span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </ScrollIndicatorBox>

        {/* Footer: Restore Purchases */}
        <div className="mt-2 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-amber-300/20 pt-2.5">
          <p className="text-[10px] text-amber-100/60">
            Already bought VIP Pass or Remove Ads on this Google account?
          </p>
          <button
            type="button"
            disabled={busyId !== null}
            onClick={handleRestore}
            className="desi-btn-metal desi-btn-slate flex h-8 items-center gap-1.5 rounded-md px-3 text-[11px] font-bold cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-amber-300 ${busyId === 'restore' ? 'animate-spin' : ''}`} />
            Restore Purchases
          </button>
        </div>
      </div>
    </div>
  );
};
