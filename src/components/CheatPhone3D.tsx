import { useState } from 'react';
import { Car, Delete, Heart, Phone, ShieldOff, Siren, X } from 'lucide-react';

interface CheatPhone3DProps {
  onDialDigit: (digit: string) => void;
  onExecuteCheat: (code: string) => { ok: boolean; message: string };
  onClose: () => void;
}

const QUICK_CHEATS = [
  { code: '222', label: 'Bike', icon: Car, accent: 'text-amber-300 border-amber-400/50' },
  { code: '333', label: 'Sports Car', icon: Car, accent: 'text-rose-300 border-rose-400/50' },
  { code: '444', label: 'Auto', icon: Car, accent: 'text-emerald-300 border-emerald-400/50' },
  { code: '555', label: 'Police SUV', icon: Siren, accent: 'text-sky-300 border-sky-400/50' },
  { code: '777', label: 'Army Tank', icon: Siren, accent: 'text-lime-300 border-lime-400/50' },
  { code: '888', label: 'Attack Heli', icon: Siren, accent: 'text-cyan-300 border-cyan-400/50' },
  { code: '999', label: 'Fighter Jet', icon: Siren, accent: 'text-orange-300 border-orange-400/50' },
  { code: '111', label: 'Heal', icon: Heart, accent: 'text-emerald-300 border-emerald-400/50' },
  { code: '123', label: 'Clear ★', icon: ShieldOff, accent: 'text-teal-300 border-teal-400/50' },
];

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

export function CheatPhone3D({ onDialDigit, onExecuteCheat, onClose }: CheatPhone3DProps) {
  const [code, setCode] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleDigit = (d: string) => {
    onDialDigit(d);
    if (d === '*' || d === '#') return;
    setCode((prev) => (prev.length < 4 ? prev + d : prev));
    setFeedback(null);
  };

  const handleCall = (override?: string) => {
    const target = override ?? code;
    if (!target) return;
    const res = onExecuteCheat(target);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setCode('');
      window.setTimeout(onClose, 380);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 select-none">
      <div className="flex w-full max-w-md max-h-[94vh] overflow-y-auto flex-row gap-3 rounded-2xl border-2 border-amber-400/60 bg-[#12161f] p-3 text-white shadow-2xl">
        {/* Left: Quick One-Tap Spawn Codes */}
        <div className="flex w-[44%] flex-col gap-1.5 border-r border-white/10 pr-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
            <Phone className="h-3.5 w-3.5" />
            Quick Cheats
          </div>
          <div className="mt-1 grid max-h-[210px] grid-cols-1 gap-1.5 overflow-y-auto pr-0.5">
            {QUICK_CHEATS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => handleCall(item.code)}
                  className={`flex items-center justify-between rounded-lg border bg-white/5 px-2.5 py-1.5 text-left text-[11px] font-bold active:scale-95 transition cursor-pointer ${item.accent}`}
                >
                  <span className="flex items-center gap-1.5">
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </span>
                  <span className="font-mono text-[10px] opacity-80">{item.code}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => handleCall('100')}
            className="mt-auto rounded-lg border border-rose-500/60 bg-rose-500/20 px-2 py-1.5 text-[10px] font-extrabold uppercase text-rose-200 active:scale-95 cursor-pointer"
          >
            5★ Military Alert (100)
          </button>
        </div>

        {/* Right: Smartphone Dialer */}
        <div className="flex flex-1 flex-col">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
              3D Dialer
            </span>
            <button
              type="button"
              onClick={onClose}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-slate-200 hover:bg-white/20 cursor-pointer"
              aria-label="Close cheat phone"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2 flex h-11 items-center justify-between rounded-lg border border-emerald-400/40 bg-emerald-950/50 px-3">
            <span className="font-mono text-xl font-extrabold tracking-[0.2em] text-emerald-300">
              {code || '---'}
            </span>
            <button
              type="button"
              onClick={() => setCode((c) => c.slice(0, -1))}
              className="text-slate-300 hover:text-white cursor-pointer"
              aria-label="Delete digit"
            >
              <Delete className="h-4 w-4" />
            </button>
          </div>

          {feedback && (
            <p
              className={`mt-1 text-center text-[10px] font-bold ${
                feedback.ok ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {feedback.text}
            </p>
          )}

          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {DIGITS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleDigit(d)}
                className="flex h-9 items-center justify-center rounded-lg bg-slate-800 text-sm font-extrabold text-white active:bg-amber-500 active:text-slate-950 transition cursor-pointer"
              >
                {d}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => handleCall()}
            className="mt-2 flex h-9 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 text-xs font-extrabold uppercase tracking-wider text-slate-950 active:scale-95 transition cursor-pointer"
          >
            <Phone className="h-3.5 w-3.5" />
            Dial Code
          </button>
        </div>
      </div>
    </div>
  );
}
