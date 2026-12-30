import React from 'react';
import { Lock, Unlock, X } from 'lucide-react';
import { CHEAT_CODES } from '../types';
import { ScrollIndicatorBox } from './ScrollIndicatorBox';

interface CheatGuideModalProps {
  isVipUnlocked: boolean;
  onClose: () => void;
}

export const CheatGuideModal: React.FC<CheatGuideModalProps> = ({ isVipUnlocked, onClose }) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Cheat Codes Guide"
    >
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-amber-400/30 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5 shrink-0">
          <div>
            <h2 className="font-display text-2xl font-extrabold tracking-wide text-amber-400 leading-none">
              Cheat Codes Guide
            </h2>
            <p className="mt-1 text-xs text-slate-400">Open the Magic Phone (P) during gameplay to dial any code</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
            aria-label="Close cheat codes guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ScrollIndicatorBox contentClassName="p-4 pb-8" label="More codes">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {CHEAT_CODES.map((c) => {
              const locked = c.vip && !isVipUnlocked;
              return (
                <div
                  key={c.code}
                  className="flex items-start justify-between gap-2 rounded-xl bg-slate-800/80 px-3 py-2.5 border border-white/5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-sm font-bold text-amber-400">{c.code}</span>
                      <span className="text-xs font-semibold text-white truncate">{c.title}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-300 leading-snug">{c.description}</p>
                  </div>
                  {c.vip && (
                    <span className="mt-0.5 shrink-0" title={locked ? 'VIP Locked' : 'VIP Unlocked'}>
                      {locked ? (
                        <Lock className="w-4 h-4 text-amber-400" />
                      ) : (
                        <Unlock className="w-4 h-4 text-emerald-400" />
                      )}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </ScrollIndicatorBox>

        <div className="border-t border-white/10 px-5 py-3 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-xl bg-amber-500 px-5 text-xs font-bold text-slate-950 hover:bg-amber-400 transition cursor-pointer"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};
