import React from 'react';

interface LoadingScreenProps {
  logoUrl: string;
  progress: number;
  label: string;
  visible: boolean;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  logoUrl,
  progress,
  label,
  visible,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div
      className={`fixed inset-0 z-[90] flex flex-col items-center justify-center bg-[#120e0a] p-4 transition-opacity duration-200 ${
        visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
      aria-hidden={!visible}
      role="status"
      aria-live="polite"
    >
      <div className="desi-plate desi-trim-top flex w-full max-w-xs flex-col items-center gap-2.5 rounded-xl px-5 py-4 text-center">
        <div className="overflow-hidden rounded-xl border-2 border-[#d4a85a]/80 bg-[#1a1612]">
          <img
            src={logoUrl}
            alt="Desi Gangster: Cheat Code City"
            loading="eager"
            decoding="async"
            className="block h-24 w-24 sm:h-28 sm:w-28 object-cover"
          />
        </div>

        <div>
          <h1 className="font-display text-2xl font-extrabold uppercase tracking-wide text-amber-300 leading-none">
            Desi Gangster
          </h1>
          <p className="mt-0.5 text-[9.5px] font-bold uppercase tracking-[0.22em] text-amber-100/75">
            Cheat Code City
          </p>
        </div>

        <div className="w-full">
          <div className="desi-bar-track h-2 w-full overflow-hidden rounded-[4px]">
            <div
              className="h-full bg-gradient-to-r from-amber-600 via-amber-400 to-yellow-200 transition-[width] duration-150 will-change-[width]"
              style={{ width: `${clamped}%` }}
            />
          </div>
          <div className="mt-1 flex items-center justify-between text-[10px] font-bold text-amber-100/80">
            <span className="truncate">{label}</span>
            <span className="font-mono-num text-amber-300">{clamped}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};
