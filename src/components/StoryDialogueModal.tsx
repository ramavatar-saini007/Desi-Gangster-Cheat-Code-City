import React, { useState } from 'react';
import { BookOpen, CheckCircle2, ChevronRight, FastForward, Lock, Play, X } from 'lucide-react';
import {
  getStoryMissionReward,
  STORY_CHAPTERS,
  STORY_CHARACTERS,
  STORY_MISSIONS,
  StoryDialogueLine,
  StoryMission,
  StoryProgress,
} from '../story';
import { ScrollIndicatorBox } from './ScrollIndicatorBox';

interface StoryDialogueModalProps {
  mission: StoryMission;
  phase: 'intro' | 'outro';
  completedIds?: number[];
  onFinish: () => void;
}

export const StoryDialogueModal: React.FC<StoryDialogueModalProps> = ({
  mission,
  phase,
  completedIds = [],
  onFinish,
}) => {
  const rewardInfo = getStoryMissionReward(mission, completedIds);
  const lines: StoryDialogueLine[] = phase === 'intro' ? mission.intro : mission.outro;
  const [lineIdx, setLineIdx] = useState(0);
  const current = lines[lineIdx] ?? lines[0];
  const speaker = STORY_CHARACTERS[current.speaker];
  const isLast = lineIdx >= lines.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0f0c09]/72 p-3 sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="कहानी संवाद"
    >
      <div className="desi-plate desi-trim-top w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl p-3.5 sm:p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-amber-300/20 pb-2">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
              अध्याय {mission.chapter} · मिशन {mission.id}/15 · {phase === 'intro' ? 'शुरुआत' : 'परिणाम'}
            </p>
            <h2 className="font-display truncate text-xl sm:text-2xl font-extrabold text-white leading-tight">
              {mission.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onFinish}
            className="desi-btn-metal desi-btn-slate flex h-8 shrink-0 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold cursor-pointer"
          >
            <FastForward className="h-3.5 w-3.5 text-amber-300" />
            छोड़ें
          </button>
        </div>

        <div className="mt-3 flex items-start gap-3">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 text-lg font-black shadow-lg"
            style={{
              backgroundColor: speaker.badgeBg,
              borderColor: speaker.color,
              color: speaker.color,
            }}
          >
            {speaker.shortTag}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-sm font-extrabold" style={{ color: speaker.color }}>
                {speaker.name}
              </span>
              <span className="text-[10px] text-amber-100/60">{speaker.role}</span>
            </div>
            <p className="mt-1.5 text-sm sm:text-base font-medium leading-relaxed text-white">
              “{current.text}”
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-amber-100/60">
            संवाद {lineIdx + 1} / {lines.length}
            {phase === 'intro'
              ? rewardInfo.isReplay
                ? ` · दोबारा इनाम ₹${rewardInfo.reward.toLocaleString('en-IN')}`
                : ` · इनाम ₹${rewardInfo.reward.toLocaleString('en-IN')}`
              : ''}
          </span>

          <button
            type="button"
            onClick={() => {
              if (isLast) onFinish();
              else setLineIdx((i) => i + 1);
            }}
            className="desi-btn-metal desi-btn-gold flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-extrabold cursor-pointer"
          >
            {isLast ? (phase === 'intro' ? 'मिशन शुरू' : 'आगे बढ़ो') : 'अगला'}
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

interface StoryPanelModalProps {
  progress: StoryProgress;
  onStartMission: (mission: StoryMission) => void;
  onClose: () => void;
}

export const StoryPanelModal: React.FC<StoryPanelModalProps> = ({
  progress,
  onStartMission,
  onClose,
}) => {
  const completedSet = new Set(progress.completedIds);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f0c09]/85 p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="कहानी अभियान"
    >
      <div className="desi-plate desi-trim-top flex w-full max-w-2xl max-h-[92vh] flex-col overflow-hidden rounded-2xl p-3.5 sm:p-5 shadow-2xl">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-amber-300/25 pb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="h-5 w-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-amber-300 leading-none">
                कहानी: 3 अध्याय · 15 मिशन
              </h2>
              <p className="text-[11px] text-amber-50/75">
                प्रगति: {progress.completedIds.length} / {STORY_MISSIONS.length} पूरे
                {progress.finished ? ' · कहानी समाप्त!' : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="desi-btn-metal desi-btn-slate flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer"
            aria-label="कहानी बंद करें"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Original Cast Strip */}
        <div className="mt-2.5 grid shrink-0 grid-cols-2 sm:grid-cols-4 gap-1.5">
          {Object.values(STORY_CHARACTERS).map((c) => (
            <div
              key={c.id}
              className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/40 px-2 py-1.5"
            >
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-xs font-black"
                style={{ backgroundColor: c.badgeBg, borderColor: c.color, color: c.color }}
              >
                {c.shortTag}
              </span>
              <div className="min-w-0">
                <div className="truncate text-[11px] font-bold" style={{ color: c.color }}>
                  {c.name}
                </div>
                <div className="truncate text-[9px] text-amber-50/60">{c.role.split(' · ')[0]}</div>
              </div>
            </div>
          ))}
        </div>

        <ScrollIndicatorBox contentClassName="pb-3 mt-2.5 space-y-3" label="मिशन सूची स्क्रॉल करें">
          {STORY_CHAPTERS.map((ch) => {
            const missions = STORY_MISSIONS.filter((m) => m.chapter === ch.id);
            return (
              <div key={ch.id} className="rounded-xl border border-amber-300/20 bg-black/35 p-2.5">
                <div className="mb-2">
                  <h3 className="text-xs sm:text-sm font-extrabold text-amber-300">{ch.title}</h3>
                  <p className="text-[10px] text-amber-50/65">{ch.subtitle}</p>
                </div>

                <div className="grid grid-cols-1 gap-1.5">
                  {missions.map((m) => {
                    const done = completedSet.has(m.id);
                    const unlocked = m.id === 1 || completedSet.has(m.id - 1) || done;
                    const isNext = !done && unlocked;
                    return (
                      <div
                        key={m.id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 ${
                          isNext
                            ? 'border-amber-400/70 bg-amber-500/12'
                            : done
                              ? 'border-emerald-400/35 bg-emerald-950/25'
                              : 'border-white/10 bg-black/25 opacity-60'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {done ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            ) : !unlocked ? (
                              <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            ) : (
                              <Play className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                            )}
                            <span className="truncate text-xs font-extrabold text-white">
                              {m.id}. {m.title}
                            </span>
                            <span className="font-mono-num shrink-0 text-[10px] font-bold text-emerald-300">
                              {done
                                ? `दोबारा ₹${getStoryMissionReward(m, progress.completedIds).reward.toLocaleString('en-IN')}`
                                : `₹${m.reward.toLocaleString('en-IN')}`}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[10px] text-amber-50/70">{m.summary}</p>
                        </div>

                        <button
                          type="button"
                          disabled={!unlocked}
                          onClick={() => onStartMission(m)}
                          className={`shrink-0 rounded-md px-2.5 py-1 text-[10px] font-extrabold cursor-pointer disabled:cursor-not-allowed ${
                            isNext
                              ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                              : done
                                ? 'border border-emerald-400/40 bg-emerald-900/50 text-emerald-200 hover:bg-emerald-800/60'
                                : 'bg-slate-800 text-slate-500'
                          }`}
                        >
                          {done ? 'दोबारा' : unlocked ? 'खेलें' : 'बंद'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </ScrollIndicatorBox>
      </div>
    </div>
  );
};
