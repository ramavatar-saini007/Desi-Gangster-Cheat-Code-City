import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, SunMedium } from 'lucide-react';
import {
  RealisticStreetEngine,
  StreetDemoStatus,
  StreetShadowQuality,
} from '../streetDemo/RealisticStreetEngine';

interface RealisticStreetDemoProps {
  onClose: () => void;
}

const INITIAL_STATUS: StreetDemoStatus = {
  loading: true,
  loadedCount: 0,
  totalCount: 6,
  activeShadowMode: 'high',
  isWeakDevice: false,
  qualityPref: 'auto',
  error: null,
};

const QUALITY_ORDER: StreetShadowQuality[] = ['auto', 'high', 'light'];

export const RealisticStreetDemo: React.FC<RealisticStreetDemoProps> = ({ onClose }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RealisticStreetEngine | null>(null);
  const [status, setStatus] = useState<StreetDemoStatus>(INITIAL_STATUS);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new RealisticStreetEngine(el, setStatus);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const cycleQuality = () => {
    const next =
      QUALITY_ORDER[(QUALITY_ORDER.indexOf(status.qualityPref) + 1) % QUALITY_ORDER.length];
    engineRef.current?.applyShadowQuality(next);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-[#bfb8ac] select-none touch-none">
      <div ref={mountRef} className="absolute inset-0" />

      {/* Minimal Top HUD (no backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between p-2.5 sm:p-3">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-white/25 bg-[#1b1a18]/80 px-3 text-xs font-bold text-[#f2ece1] active:scale-95 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 text-amber-300" />
            वापस
          </button>
          <div className="rounded-lg border border-white/20 bg-[#1b1a18]/75 px-2.5 py-1.5 text-[11px] font-bold text-[#e6dfd2]">
            3D सड़क नमूना · GLB PBR
          </div>
        </div>

        <button
          type="button"
          onClick={cycleQuality}
          className="pointer-events-auto flex h-9 items-center gap-1.5 rounded-lg border border-white/25 bg-[#1b1a18]/80 px-3 text-[11px] font-bold text-[#f2ece1] active:scale-95 cursor-pointer"
          title="Shadow quality"
        >
          <SunMedium className="h-4 w-4 text-amber-300" />
          छाया: {status.qualityPref === 'auto' ? `Auto (${status.activeShadowMode === 'high' ? 'उच्च' : 'हल्की'})` : status.qualityPref === 'high' ? 'उच्च' : 'हल्की'}
        </button>
      </div>

      {/* Loading / Error State */}
      {(status.loading || status.error) && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-4">
          <div className="rounded-xl border border-white/20 bg-[#181715]/90 px-4 py-3 text-center text-xs font-semibold text-[#efeae0] shadow-xl">
            {status.error
              ? `मॉडल लोड नहीं हुए: ${status.error}`
              : `लोकल GLB मॉडल लोड हो रहे हैं… (${status.loadedCount}/${status.totalCount})`}
          </div>
        </div>
      )}

      {/* Subtle bottom drag hint */}
      {!status.loading && !status.error && (
        <div className="pointer-events-none absolute bottom-2.5 left-1/2 z-10 -translate-x-1/2 rounded bg-[#181715]/70 px-2.5 py-1 text-[10px] font-semibold text-[#e6dfd2]/90 whitespace-nowrap">
          खींचकर घुमाएँ · पिंच/स्क्रॉल से ज़ूम करें · 6 लोकल GLB मॉडल (/public/models)
        </div>
      )}
    </div>
  );
};
