import React from 'react';
import { BookOpen, Box, Gauge, Home, Play, RotateCcw, ShieldAlert, Shirt, ShoppingBag, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { GraphicsQuality, PLAYER_OUTFITS, PlayerOutfitId } from '../types';

interface PauseMenuModalProps {
  muted: boolean;
  graphicsQuality: GraphicsQuality;
  outfitId: PlayerOutfitId;
  onResume: () => void;
  onOpenStory: () => void;
  onOpenShop: () => void;
  onCycleOutfit: () => void;
  onEditLayout: () => void;
  onRespawn: () => void;
  respawning?: boolean;
  onRestart: () => void;
  onMainMenu: () => void;
  onToggleMute: () => void;
  onToggleGraphics: () => void;
  onSwitchTo3D: () => void;
}

export const PauseMenuModal: React.FC<PauseMenuModalProps> = ({
  muted,
  graphicsQuality,
  outfitId,
  onResume,
  onOpenStory,
  onOpenShop,
  onCycleOutfit,
  onEditLayout,
  onRespawn,
  respawning = false,
  onRestart,
  onMainMenu,
  onToggleMute,
  onToggleGraphics,
  onSwitchTo3D,
}) => {
  const currentOutfit = PLAYER_OUTFITS.find((o) => o.id === outfitId) ?? PLAYER_OUTFITS[0];
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Game Paused"
    >
      <div className="w-full max-w-sm max-h-[94vh] overflow-y-auto rounded-2xl border border-white/15 bg-slate-900/95 p-3.5 sm:p-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white leading-none">
            Paused
          </h2>
          <button
            type="button"
            onClick={onToggleMute}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-white border border-white/10 hover:bg-slate-700 active:scale-95 transition cursor-pointer"
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>
        </div>

        <div className="mt-3 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={onResume}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 text-sm font-bold text-slate-950 hover:bg-amber-400 active:scale-[0.98] transition cursor-pointer whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            Resume
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onOpenStory}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-900/50 px-2 text-xs font-bold text-amber-200 hover:bg-amber-800/60 active:scale-[0.98] transition cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              कहानी (15)
            </button>

            <button
              type="button"
              onClick={onOpenShop}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600/90 px-2 text-xs font-bold text-white hover:bg-emerald-500 active:scale-[0.98] transition cursor-pointer whitespace-nowrap"
            >
              <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
              Cash Shop
            </button>

            <button
              type="button"
              disabled={respawning}
              onClick={onRespawn}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-sky-600/90 px-2 text-xs font-semibold text-white hover:bg-sky-500 active:scale-[0.98] transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              {respawning ? 'विज्ञापन…' : 'Respawn'}
            </button>

            <button
              type="button"
              onClick={onRestart}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-2 text-xs font-semibold text-white border border-white/10 hover:bg-slate-700 active:scale-[0.98] transition cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              Restart City
            </button>
          </div>

          <button
            type="button"
            onClick={onCycleOutfit}
            className="flex h-9 w-full items-center justify-between rounded-xl bg-slate-800/90 px-3 text-xs font-semibold text-white border border-white/10 hover:bg-slate-700 active:scale-[0.98] transition cursor-pointer whitespace-nowrap"
          >
            <span className="inline-flex items-center gap-2 text-slate-200">
              <Shirt className="w-3.5 h-3.5 text-amber-300" />
              Character Look
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-950/70 border border-white/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
              <span className="h-2.5 w-2.5 rounded-full border border-white/70" style={{ backgroundColor: currentOutfit.swatch }} />
              {currentOutfit.name}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleGraphics}
            className="flex h-9 w-full items-center justify-between rounded-xl bg-slate-800/90 px-3 text-xs font-semibold text-white border border-white/10 hover:bg-slate-700 active:scale-[0.98] transition cursor-pointer whitespace-nowrap"
          >
            <span className="inline-flex items-center gap-2 text-slate-200">
              <Gauge className="w-3.5 h-3.5 text-cyan-400" />
              Graphics Quality
            </span>
            <span
              className={`rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wider ${
                graphicsQuality === 'high'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                  : 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
              }`}
            >
              {graphicsQuality.toUpperCase()}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onSwitchTo3D}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-sky-900/60 px-2 text-xs font-semibold text-sky-200 border border-sky-400/45 hover:bg-sky-800/70 active:scale-[0.98] transition cursor-pointer whitespace-nowrap"
            >
              <Box className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              Switch 3D
            </button>

            <button
              type="button"
              onClick={onEditLayout}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-slate-800/90 px-2 text-xs font-semibold text-amber-200 border border-amber-400/35 hover:bg-slate-700 active:scale-[0.98] transition cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              Edit Layout
            </button>
          </div>

          <button
            type="button"
            onClick={onMainMenu}
            className="flex h-8 w-full items-center justify-center gap-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/5 hover:text-white transition cursor-pointer whitespace-nowrap"
          >
            <Home className="w-3.5 h-3.5" />
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};
