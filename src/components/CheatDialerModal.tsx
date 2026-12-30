import React, { useCallback, useEffect, useState } from 'react';
import { Delete, Lock, PhoneCall, Unlock, X } from 'lucide-react';
import { CHEAT_CODES } from '../types';
import { ScrollIndicatorBox } from './ScrollIndicatorBox';

interface CheatDialerModalProps {
  isVipUnlocked: boolean;
  onDialDigit: (digit: string) => void;
  onSubmitCode: (code: string) => { ok: boolean; message: string; needsVip?: boolean };
  onClose: () => void;
  onRequestVip: (code: string) => void;
}

const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

export const CheatDialerModal: React.FC<CheatDialerModalProps> = ({
  isVipUnlocked,
  onDialDigit,
  onSubmitCode,
  onClose,
  onRequestVip,
}) => {
  const [digits, setDigits] = useState('');
  const [tab, setTab] = useState<'dial' | 'list'>('dial');
  const [feedback, setFeedback] = useState<{ text: string; ok: boolean } | null>(null);

  const pressKey = useCallback(
    (key: string) => {
      if (key === '*' || key === '#') {
        onDialDigit('0');
        return;
      }
      onDialDigit(key);
      setDigits((prev) => (prev.length >= 6 ? prev : prev + key));
      setFeedback(null);
    },
    [onDialDigit]
  );

  const handleClear = useCallback(() => {
    setDigits('');
    setFeedback(null);
    onDialDigit('0');
  }, [onDialDigit]);

  const handleCall = useCallback(() => {
    if (!digits) return;
    const res = onSubmitCode(digits);
    if (res.needsVip) {
      onRequestVip(digits);
      return;
    }
    setFeedback({ text: res.message, ok: res.ok });
    if (res.ok) {
      setTimeout(() => {
        setDigits('');
        onClose();
      }, 650);
    }
  }, [digits, onSubmitCode, onRequestVip, onClose]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        setTab('dial');
        pressKey(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setDigits((prev) => prev.slice(0, -1));
        setFeedback(null);
      } else if (e.key === 'Enter' && digits.length > 0) {
        e.preventDefault();
        handleCall();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [digits, pressKey, handleCall]);

  const quickDial = (code: string) => {
    setDigits(code);
    setTab('dial');
    setFeedback(null);
    onDialDigit(code[0] ?? '0');
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Magic Phone Cheat Dialer"
    >
      <div className="relative flex w-full max-w-[320px] max-h-[94vh] flex-col overflow-hidden rounded-[28px] border-4 border-slate-700 bg-slate-900 shadow-2xl">
        {/* Top Phone Speaker & Status Bar */}
        <div className="flex items-center justify-between bg-slate-950 px-5 py-2 text-[11px] text-slate-300 shrink-0">
          <span className="font-mono-num font-semibold">Magic Phone</span>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-800 text-slate-200 hover:bg-slate-700 transition cursor-pointer"
            aria-label="Close phone"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-1 bg-slate-950/60 p-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setTab('dial')}
            className={`rounded-lg py-1.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
              tab === 'dial' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            Dial Pad
          </button>
          <button
            type="button"
            onClick={() => setTab('list')}
            className={`rounded-lg py-1.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
              tab === 'list' ? 'bg-amber-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            Cheat List
          </button>
        </div>

        {tab === 'dial' ? (
          <div className="flex flex-1 flex-col justify-between gap-2.5 p-4 overflow-y-auto">
            {/* Number Display */}
            <div className="flex min-h-[60px] flex-col items-center justify-center rounded-2xl bg-slate-950 px-3 py-2 border border-white/10">
              <div className="font-mono-num text-3xl font-bold tracking-[0.2em] text-emerald-400">
                {digits || '---'}
              </div>
              {feedback ? (
                <p className={`mt-0.5 text-center text-[11px] font-semibold ${feedback.ok ? 'text-emerald-300' : 'text-rose-400'}`}>
                  {feedback.text}
                </p>
              ) : (
                <p className="mt-0.5 text-[11px] text-slate-500">Enter 3-digit code & tap Call</p>
              )}
            </div>

            {/* Numeric Keypad */}
            <div className="grid grid-cols-3 gap-2">
              {KEYPAD.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => pressKey(key)}
                  className="flex h-12 items-center justify-center rounded-xl bg-slate-800 font-mono-num text-xl font-bold text-white border border-white/5 hover:bg-slate-700 active:scale-95 transition cursor-pointer"
                >
                  {key}
                </button>
              ))}
            </div>

            {/* Action Row: Clear + Call/Activate */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleClear}
                className="flex h-12 w-14 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700 active:scale-95 transition cursor-pointer"
                aria-label="Clear digits"
              >
                <Delete className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={handleCall}
                disabled={!digits}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 font-semibold text-sm text-white hover:bg-emerald-500 disabled:opacity-45 active:scale-95 transition cursor-pointer whitespace-nowrap"
              >
                <PhoneCall className="w-4 h-4" />
                Activate Cheat
              </button>
            </div>
          </div>
        ) : (
          <ScrollIndicatorBox contentClassName="p-3 pb-7 space-y-1.5" label="More codes">
            {CHEAT_CODES.map((c) => {
              const locked = c.vip && !isVipUnlocked;
              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => quickDial(c.code)}
                  className="flex w-full items-center justify-between gap-2 rounded-xl bg-slate-800/85 px-3 py-2 text-left hover:bg-slate-700/90 transition cursor-pointer border border-white/5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono-num text-sm font-bold text-amber-400">{c.code}</span>
                      <span className="text-xs font-semibold text-white truncate">{c.title}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 truncate">{c.description}</p>
                  </div>
                  {c.vip ? (
                    locked ? (
                      <Lock className="w-4 h-4 shrink-0 text-amber-400" />
                    ) : (
                      <Unlock className="w-4 h-4 shrink-0 text-emerald-400" />
                    )
                  ) : null}
                </button>
              );
            })}
          </ScrollIndicatorBox>
        )}
      </div>
    </div>
  );
};
