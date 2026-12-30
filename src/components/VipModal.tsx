import React, { useState } from 'react';
import { Crown, Play, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { RewardedAdResult } from '../ads';
import { PurchaseResult } from '../billing';

interface VipModalProps {
  cheatCode: string;
  adsRemoved: boolean;
  vipPrice: string;
  onWatchRewardedAd: () => Promise<RewardedAdResult>;
  onUnlockLifetime: () => Promise<PurchaseResult>;
  onClose: () => void;
}

export const VipModal: React.FC<VipModalProps> = ({
  cheatCode,
  adsRemoved,
  vipPrice,
  onWatchRewardedAd,
  onUnlockLifetime,
  onClose,
}) => {
  const [loadingAd, setLoadingAd] = useState(false);
  const [buying, setBuying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleWatchAd = async () => {
    if (loadingAd || buying) return;
    setLoadingAd(true);
    setErrorMsg(null);
    const res = await onWatchRewardedAd();
    setLoadingAd(false);
    if (!res.rewarded && res.error) {
      setErrorMsg(res.error);
    }
  };

  const handleBuyVip = async () => {
    if (buying || loadingAd) return;
    setBuying(true);
    setErrorMsg(null);
    const res = await onUnlockLifetime();
    setBuying(false);
    if (!res.ok && !res.cancelled) {
      setErrorMsg(res.error ?? 'Purchase could not be completed.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="VIP Cheat Code Unlock"
    >
      <div className="desi-plate desi-trim-top w-full max-w-md max-h-[94vh] overflow-y-auto rounded-2xl p-4 sm:p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold tracking-wide text-white leading-none">
                VIP CHEAT CODE · {cheatCode}
              </h2>
              <p className="mt-1 text-xs text-amber-100/75">
                {cheatCode === '888' ? 'Battle Tank with explosive shells' : 'Laser Gun + Super Speed Jump'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="desi-btn-metal desi-btn-slate flex h-8 w-8 items-center justify-center rounded-full cursor-pointer"
            aria-label="Close VIP dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-4 text-sm text-amber-50/90 leading-relaxed">
          {adsRemoved
            ? `No forced ads active. You can still voluntarily watch a rewarded test ad for 10 mins OR unlock Lifetime VIP (${vipPrice}).`
            : `Watch a complete rewarded test ad to unlock for 10 mins OR buy Lifetime VIP Pass (${vipPrice}).`}
        </p>

        {errorMsg && (
          <div className="mt-3 rounded-lg border border-rose-400/45 bg-rose-950/70 px-3 py-1.5 text-xs font-semibold text-rose-200">
            {errorMsg}
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2.5">
          {/* Optional Rewarded Ad always stays available even when Remove Ads is owned */}
          <button
            type="button"
            disabled={loadingAd || buying}
            onClick={handleWatchAd}
            className="desi-btn-metal desi-btn-slate flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            {loadingAd ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
                Loading Test Ad…
              </>
            ) : (
              <>
                <Play className="w-4 h-4 text-emerald-400" />
                Watch Rewarded Ad (10 min)
              </>
            )}
          </button>

          <button
            type="button"
            disabled={buying || loadingAd}
            onClick={handleBuyVip}
            className="desi-btn-metal desi-btn-gold flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-extrabold cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            {buying ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Processing…
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                Buy VIP Pass (Lifetime · {vipPrice})
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="mt-1 py-2 text-xs font-medium text-amber-100/60 hover:text-white transition cursor-pointer"
          >
            Maybe Later
          </button>
        </div>
      </div>
    </div>
  );
};
