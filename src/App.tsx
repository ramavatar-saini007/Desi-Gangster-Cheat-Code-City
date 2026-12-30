import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { BookOpen, Box, Crown, Gift, Phone, Play, RefreshCw, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import {
  initAdMob,
  RewardedAdResult,
  showInterstitialTestAd,
  showRewardedTestAd,
  syncBannerAd,
} from './ads';
import { AudioManager } from './audio';
import {
  fetchStorePrices,
  loadAdsRemoved,
  PurchaseResult,
  purchaseStoreItem,
  RestoreResult,
  restoreOwnedEntitlements,
  saveAdsRemoved,
  STORE_PRODUCT_IDS,
  StoreProductId,
  subscribeToPurchaseUpdates,
} from './billing';
import { CheatDialerModal } from './components/CheatDialerModal';
import { CheatGuideModal } from './components/CheatGuideModal';
import { City3DView } from './components/City3DView';
import { LoadingScreen } from './components/LoadingScreen';
import { PauseMenuModal } from './components/PauseMenuModal';
import { ShopModal } from './components/ShopModal';
import { StoreModal } from './components/StoreModal';
import { StoryDialogueModal, StoryPanelModal } from './components/StoryDialogueModal';
import { VipModal } from './components/VipModal';
import type { GameEngine } from './gameEngine';

const CityMapModal = lazy(() =>
  import('./components/CityMapModal').then((m) => ({ default: m.CityMapModal }))
);
const GameHUD = lazy(() =>
  import('./components/GameHUD').then((m) => ({ default: m.GameHUD }))
);
const WeaponWheel = lazy(() =>
  import('./components/WeaponWheel').then((m) => ({ default: m.WeaponWheel }))
);
import {
  clampPlacement,
  HudControlId,
  HudControlPlacement,
  HudLayout,
  loadHudLayout,
  resetHudLayout,
  saveHudLayout,
} from './hudLayout';
import {
  addSharedCash,
  getNextStoryMission,
  getStoryMissionReward,
  loadSharedCash,
  loadStoryProgress,
  markStoryMissionComplete,
  STORY_MISSIONS,
  StoryMission,
  StoryProgress,
} from './story';
import { GameMode, HudSnapshot, VipState } from './types';

const VIP_STORAGE_KEY = 'desi_gangster_vip_v1';
const DAILY_STORAGE_KEY = 'desi_gangster_daily_v1';
const GAME_LOGO_URL = '/logo.webp';

function tryLockLandscape(): void {
  try {
    const orient = window.screen?.orientation as (ScreenOrientation & { lock?: (mode: string) => Promise<void> }) | undefined;
    if (orient && typeof orient.lock === 'function') {
      orient.lock('landscape').catch(() => {
        // Browsers outside fullscreen/TWA may reject orientation lock
      });
    }
  } catch {
    // Ignore unsupported orientation API errors
  }
}

interface DailyBonusState {
  lastClaimDate: string;
  streak: number;
}

function getTodayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getYesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function loadDailyBonusInfo(): { available: boolean; nextStreak: number; isVipDay: boolean } {
  try {
    const today = getTodayKey();
    const yesterday = getYesterdayKey();
    const raw = window.localStorage.getItem(DAILY_STORAGE_KEY);
    if (!raw) {
      return { available: true, nextStreak: 1, isVipDay: false };
    }
    const parsed = JSON.parse(raw) as Partial<DailyBonusState>;
    if (parsed.lastClaimDate === today) {
      return { available: false, nextStreak: parsed.streak ?? 1, isVipDay: false };
    }
    const prevStreak = typeof parsed.streak === 'number' ? parsed.streak : 0;
    const nextStreak = parsed.lastClaimDate === yesterday ? prevStreak + 1 : 1;
    return { available: true, nextStreak, isVipDay: nextStreak % 3 === 0 };
  } catch {
    return { available: false, nextStreak: 1, isVipDay: false };
  }
}

const INITIAL_HUD: HudSnapshot = {
  hp: 100,
  maxHp: 100,
  armor: 0,
  maxArmor: 100,
  specialEnergy: 100,
  specialActive: false,
  weaponWheelOpen: false,
  outfitId: 'red_jacket',
  bustedProgress: 0,
  cash: 500,
  weapon: 'pistol',
  unlockedWeapons: ['pistol'],
  wantedStars: 0,
  wantedHeat: 0,
  wantedCooling: false,
  wantedCooldownProgress: 0,
  inVehicle: false,
  vehicleType: null,
  vehicleHp: 0,
  vehicleMaxHp: 1,
  speedKmh: 0,
  nearVehicle: false,
  nearVehicleName: null,
  weather: 'day',
  godMode: false,
  superJump: false,
  muted: false,
  toastText: null,
  toastColor: '#facc15',
  vipRemainingMs: null,
  isLifetimeVip: false,
  zoneName: 'CENTRAL PARK',
  hasWaypoint: false,
  waypointLabel: null,
  gpsDistanceM: 0,
  activeMission: null,
  missionsCompleted: 0,
  radioOn: true,
  comboMultiplier: 1,
  comboProgress: 0,
  activeDriftCash: 0,
  graphicsQuality: 'high',
  capturedTurfs: [],
};

function loadVipState(): VipState {
  try {
    const raw = window.localStorage.getItem(VIP_STORAGE_KEY);
    if (!raw) return { lifetime: false, tempExpiresAt: 0 };
    const parsed = JSON.parse(raw) as Partial<VipState>;
    return {
      lifetime: Boolean(parsed.lifetime),
      tempExpiresAt: typeof parsed.tempExpiresAt === 'number' ? parsed.tempExpiresAt : 0,
    };
  } catch {
    return { lifetime: false, tempExpiresAt: 0 };
  }
}

function saveVipState(vip: VipState): void {
  try {
    window.localStorage.setItem(VIP_STORAGE_KEY, JSON.stringify(vip));
  } catch {
    // Ignore storage errors in restricted WebViews
  }
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<AudioManager | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const keysRef = useRef<Set<string>>(new Set());
  const joyVecRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const touchFireRef = useRef(false);
  const keyFireRef = useRef(false);

  const [mode, setMode] = useState<GameMode>('TITLE_MENU');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [storeOpen, setStoreOpen] = useState(false);
  const [pauseMenuOpen, setPauseMenuOpen] = useState(false);
  const [cheatGuideOpen, setCheatGuideOpen] = useState(false);
  const [vipCodePrompt, setVipCodePrompt] = useState<string | null>(null);
  const [vipState, setVipState] = useState<VipState>(() => loadVipState());
  const [adsRemoved, setAdsRemoved] = useState<boolean>(() => loadAdsRemoved());
  const [storePrices, setStorePrices] = useState<Partial<Record<StoreProductId, string>>>({});
  const [dailyBonus, setDailyBonus] = useState(() => loadDailyBonusInfo());
  const [hudLayout, setHudLayout] = useState<HudLayout>(() => loadHudLayout());
  const [editLayoutMode, setEditLayoutMode] = useState(false);
  const [city3dOpen, setCity3dOpen] = useState(false);
  const [sharedCash, setSharedCash] = useState<number>(() => loadSharedCash());
  const [active3DStoryMission, setActive3DStoryMission] = useState<StoryMission | null>(null);
  const [loading2DEngine, setLoading2DEngine] = useState(false);
  const [storyProgress, setStoryProgress] = useState<StoryProgress>(() => loadStoryProgress());
  const [storyPanelOpen, setStoryPanelOpen] = useState(false);
  const [activeDialogue, setActiveDialogue] = useState<{
    mission: StoryMission;
    phase: 'intro' | 'outro';
    source: '2d' | '3d';
  } | null>(null);
  const [failedStoryMission, setFailedStoryMission] = useState<{
    mission: StoryMission;
    reason: string;
  } | null>(null);
  const [playChoiceOpen, setPlayChoiceOpen] = useState(false);
  const [switchConfirm, setSwitchConfirm] = useState<'to3d' | 'to2d' | null>(null);
  const [isRespawning, setIsRespawning] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [portraitDismissed, setPortraitDismissed] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(20);
  const [loadingLabel, setLoadingLabel] = useState('Starting city engine…');
  const shopFromPauseRef = useRef(false);
  const storeFromShopRef = useRef(false);
  const storyFromPauseRef = useRef(false);
  const hasActive2DSessionRef = useRef(false);
  const respawningRef = useRef(false);
  const engineInitPromiseRef = useRef<Promise<GameEngine | null> | null>(null);
  const vipStateRef = useRef<VipState>(vipState);
  vipStateRef.current = vipState;
  const storyProgressRef = useRef<StoryProgress>(storyProgress);
  storyProgressRef.current = storyProgress;

  const clearInputs = useCallback(() => {
    keyFireRef.current = false;
    touchFireRef.current = false;
    keysRef.current.clear();
    joyVecRef.current = { x: 0, y: 0 };
    engineRef.current?.setInput({ moveX: 0, moveY: 0, fire: false, boost: false, handbrake: false });
  }, []);

  const syncCombinedInput = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const keys = keysRef.current;
    let kx = 0;
    let ky = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) kx += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) ky -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) ky += 1;

    const kLen = Math.hypot(kx, ky);
    if (kLen > 1) {
      kx /= kLen;
      ky /= kLen;
    }

    const useJoy = Math.abs(joyVecRef.current.x) > 0.05 || Math.abs(joyVecRef.current.y) > 0.05;
    engine.setInput({
      moveX: useJoy ? joyVecRef.current.x : kx,
      moveY: useJoy ? joyVecRef.current.y : ky,
      fire: touchFireRef.current || keyFireRef.current,
    });
  }, []);

  // Lightweight startup: do NOT eagerly bundle/instantiate heavy 2D GameEngine
  useEffect(() => {
    let alive = true;
    const audio = new AudioManager();
    audioRef.current = audio;

    setLoadingProgress(55);
    setLoadingLabel('Preparing Cheat Code City…');

    const finishLoading = () => {
      if (!alive) return;
      setLoadingProgress(100);
      setLoadingLabel('Ready!');
      window.setTimeout(() => {
        if (alive) setIsLoading(false);
      }, 100);
    };

    const img = new Image();
    img.onload = finishLoading;
    img.onerror = finishLoading;
    img.src = GAME_LOGO_URL;
    const fallbackTimer = window.setTimeout(finishLoading, 650);

    const handleResize = () => engineRef.current?.resize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    tryLockLandscape();

    return () => {
      alive = false;
      window.clearTimeout(fallbackTimer);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, []);

  // Lazy dynamic loader for heavy 2D engine (splits gameEngine + spriteCache + cityArt into a separate chunk!)
  const ensure2DEngine = useCallback(async (): Promise<GameEngine | null> => {
    if (engineRef.current) return engineRef.current;
    if (engineInitPromiseRef.current) return engineInitPromiseRef.current;

    const canvas = canvasRef.current;
    const audio = audioRef.current;
    if (!canvas || !audio) return null;

    setLoading2DEngine(true);
    const p = import('./gameEngine')
      .then(({ GameEngine: GameEngineCtor }) => {
        const engine = new GameEngineCtor(
          canvas,
          audio,
          (snapshot) => {
            setHud(snapshot);
            setSharedCash(snapshot.cash);
          },
          (nextMode) => setMode(nextMode)
        );
        engine.setVipState(vipStateRef.current);
        engine.setMinimapCanvas(minimapRef.current);
        engine.setStoryCompleteCallback((missionId) => {
          setFailedStoryMission(null);
          setStoryProgress((prev) => markStoryMissionComplete(prev, missionId));
          const mission = STORY_MISSIONS.find((m) => m.id === missionId);
          if (mission) {
            clearInputs();
            engine.setMode('PAUSED');
            setActiveDialogue({ mission, phase: 'outro', source: '2d' });
          }
        });
        engine.setStoryFailCallback((missionId, _title, reason) => {
          const mission = STORY_MISSIONS.find((m) => m.id === missionId);
          if (mission) {
            setFailedStoryMission({ mission, reason });
          }
        });
        engine.start();
        engineRef.current = engine;
        return engine;
      })
      .catch(() => null)
      .finally(() => {
        engineInitPromiseRef.current = null;
        setLoading2DEngine(false);
      });

    engineInitPromiseRef.current = p;
    return p;
  }, [clearInputs]);

  useEffect(() => {
    engineRef.current?.setMinimapCanvas(minimapRef.current);
  }, [mode]);

  useEffect(() => {
    engineRef.current?.setVipState(vipState);
  }, [vipState]);

  const openStoryPanel = useCallback((fromPause = false) => {
    audioRef.current?.unlock();
    clearInputs();
    storyFromPauseRef.current = fromPause;
    if (fromPause) {
      setPauseMenuOpen(false);
    } else if (engineRef.current?.getMode() === 'PLAYING') {
      engineRef.current.setMode('PAUSED');
    }
    setStoryPanelOpen(true);
  }, [clearInputs]);

  const closeStoryPanel = useCallback(() => {
    setStoryPanelOpen(false);
    if (storyFromPauseRef.current) {
      storyFromPauseRef.current = false;
      setPauseMenuOpen(true);
      return;
    }
    const engine = engineRef.current;
    if (engine && engine.getMode() === 'PAUSED' && !pauseMenuOpen && !phoneOpen && !mapOpen && !shopOpen && !storeOpen && !activeDialogue) {
      engine.setMode('PLAYING');
    }
  }, [pauseMenuOpen, phoneOpen, mapOpen, shopOpen, storeOpen, activeDialogue]);

  const handleSelectStoryMission = useCallback(async (mission: StoryMission) => {
    audioRef.current?.unlock();
    clearInputs();
    storyFromPauseRef.current = false;
    setStoryPanelOpen(false);
    setPauseMenuOpen(false);
    setFailedStoryMission(null);

    if (city3dOpen) {
      setActive3DStoryMission(mission);
      setActiveDialogue({ mission, phase: 'intro', source: '3d' });
      return;
    }

    const engine = await ensure2DEngine();
    if (engine) {
      if (engine.getMode() === 'TITLE_MENU') {
        engine.resetWorld();
      }
      engine.setMode('PAUSED');
    }
    setActiveDialogue({ mission, phase: 'intro', source: '2d' });
  }, [clearInputs, city3dOpen, ensure2DEngine]);

  const handleStoryMissionReachedIn3D = useCallback((mission: StoryMission) => {
    const { reward } = getStoryMissionReward(mission, storyProgressRef.current.completedIds);
    const updatedCash = addSharedCash(reward);
    setSharedCash(updatedCash);
    setHud((prev) => ({ ...prev, cash: updatedCash }));
    setStoryProgress((prev) => {
      const next = markStoryMissionComplete(prev, mission.id);
      setActive3DStoryMission(getNextStoryMission(next));
      return next;
    });
    setActiveDialogue({ mission, phase: 'outro', source: '3d' });
  }, []);

  const handleFinishDialogue = useCallback(() => {
    const dlg = activeDialogue;
    setActiveDialogue(null);
    if (!dlg) return;
    if (dlg.source === '3d') {
      return;
    }
    const engine = engineRef.current;
    if (!engine) return;
    if (dlg.phase === 'intro') {
      setFailedStoryMission(null);
      hasActive2DSessionRef.current = true;
      const { reward, isReplay } = getStoryMissionReward(dlg.mission, storyProgress.completedIds);
      engine.setMode('PLAYING');
      engine.startStoryMission({
        id: dlg.mission.id,
        title: isReplay ? `${dlg.mission.title} (दोबारा)` : dlg.mission.title,
        kind: dlg.mission.kind,
        targetCount: dlg.mission.targetCount,
        timeLimitSec: dlg.mission.timeLimitSec,
        requiredStars: dlg.mission.requiredStars,
        reward,
      });
    } else {
      engine.setMode('PLAYING');
    }
  }, [activeDialogue, storyProgress.completedIds]);

  const applyPurchaseReward = useCallback((productId: StoreProductId) => {
    if (productId === STORE_PRODUCT_IDS.VIP_PASS) {
      const next: VipState = { lifetime: true, tempExpiresAt: 0 };
      setVipState(next);
      saveVipState(next);
      engineRef.current?.setVipState(next);
      audioRef.current?.playCheatSuccess();
    } else if (productId === STORE_PRODUCT_IDS.CASH_50K) {
      if (engineRef.current) {
        engineRef.current.grantStoreCash(50000);
      } else {
        const nextCash = addSharedCash(50000);
        setSharedCash(nextCash);
        setHud((prev) => ({ ...prev, cash: nextCash }));
      }
    } else if (productId === STORE_PRODUCT_IDS.REMOVE_ADS) {
      setAdsRemoved(true);
      saveAdsRemoved(true);
      audioRef.current?.playCheatSuccess();
    }
  }, []);

  const handleRestorePurchases = useCallback(async (): Promise<RestoreResult> => {
    const res = await restoreOwnedEntitlements(true);
    if (res.hasVip) {
      const next: VipState = { lifetime: true, tempExpiresAt: 0 };
      setVipState(next);
      saveVipState(next);
      engineRef.current?.setVipState(next);
    }
    if (res.hasRemoveAds) {
      setAdsRemoved(true);
      saveAdsRemoved(true);
    }
    return res;
  }, []);

  // Initialize AdMob (test ads only) and keep forced banner synced with Remove Ads
  useEffect(() => {
    void initAdMob();
  }, []);

  useEffect(() => {
    const showBanner = !city3dOpen && mode === 'TITLE_MENU';
    void syncBannerAd(adsRemoved, showBanner);
  }, [adsRemoved, city3dOpen, mode]);

  // Pause game and stop audio whenever the app goes to background
  useEffect(() => {
    const handleBackground = () => {
      clearInputs();
      audioRef.current?.suspendForBackground();
      const engine = engineRef.current;
      if (engine && engine.getMode() === 'PLAYING' && !city3dOpen) {
        engine.setMode('PAUSED');
        setPauseMenuOpen(true);
      }
    };

    const handleForeground = () => {
      audioRef.current?.resumeFromBackground();
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') handleBackground();
      else handleForeground();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', handleBackground);

    let removeCapListener: (() => void) | null = null;
    if (Capacitor.isNativePlatform()) {
      CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) handleBackground();
        else handleForeground();
      })
        .then((h) => {
          removeCapListener = () => {
            h.remove().catch(() => {});
          };
        })
        .catch(() => {});
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', handleBackground);
      removeCapListener?.();
    };
  }, [clearInputs, city3dOpen]);

  // Automatically restore previous Google Play purchases (vip_pass, remove_ads) on startup
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | null = null;

    (async () => {
      const [restored, prices] = await Promise.all([
        restoreOwnedEntitlements(true),
        fetchStorePrices(),
      ]);
      if (!active) return;
      if (Object.keys(prices).length > 0) {
        setStorePrices(prices);
      }
      if (restored.hasVip) {
        const next: VipState = { lifetime: true, tempExpiresAt: 0 };
        setVipState(next);
        saveVipState(next);
        engineRef.current?.setVipState(next);
      }
      if (restored.hasRemoveAds) {
        setAdsRemoved(true);
        saveAdsRemoved(true);
      }
      unsubscribe = await subscribeToPurchaseUpdates((productId) => {
        if (!active) return;
        applyPurchaseReward(productId);
      });
    })();

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [applyPurchaseReward]);

  const toggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.unlock();
    const muted = audio.toggleMute();
    setHud((prev) => ({ ...prev, muted }));
  }, []);

  const openPhone = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || engine.getMode() !== 'PLAYING') return;
    audioRef.current?.unlock();
    audioRef.current?.playDialBeep('5');
    clearInputs();
    setPauseMenuOpen(false);
    setMapOpen(false);
    setShopOpen(false);
    engine.setMode('PAUSED');
    setPhoneOpen(true);
  }, [clearInputs]);

  const closePhone = useCallback(() => {
    setPhoneOpen(false);
    setVipCodePrompt(null);
    const engine = engineRef.current;
    if (engine && engine.getMode() === 'PAUSED' && !pauseMenuOpen && !mapOpen && !shopOpen) {
      engine.setMode('PLAYING');
    }
  }, [pauseMenuOpen, mapOpen, shopOpen]);

  const openMap = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || engine.getMode() !== 'PLAYING') return;
    audioRef.current?.unlock();
    clearInputs();
    setPauseMenuOpen(false);
    setPhoneOpen(false);
    setShopOpen(false);
    engine.setMode('PAUSED');
    setMapOpen(true);
  }, [clearInputs]);

  const closeMap = useCallback(() => {
    setMapOpen(false);
    const engine = engineRef.current;
    if (engine && engine.getMode() === 'PAUSED' && !pauseMenuOpen && !phoneOpen && !shopOpen) {
      engine.setMode('PLAYING');
    }
  }, [pauseMenuOpen, phoneOpen, shopOpen]);

  const openShop = useCallback((fromPause = false) => {
    const engine = engineRef.current;
    if (!engine) return;
    const modeNow = engine.getMode();
    if (!fromPause && modeNow !== 'PLAYING') return;
    audioRef.current?.unlock();
    clearInputs();
    shopFromPauseRef.current = fromPause;
    setPauseMenuOpen(false);
    setPhoneOpen(false);
    setMapOpen(false);
    engine.setMode('PAUSED');
    setShopOpen(true);
  }, [clearInputs]);

  const closeShop = useCallback(() => {
    setShopOpen(false);
    if (shopFromPauseRef.current) {
      shopFromPauseRef.current = false;
      setPauseMenuOpen(true);
      return;
    }
    const engine = engineRef.current;
    if (engine && engine.getMode() === 'PAUSED' && !pauseMenuOpen && !phoneOpen && !mapOpen && !storeOpen) {
      engine.setMode('PLAYING');
    }
  }, [pauseMenuOpen, phoneOpen, mapOpen, storeOpen]);

  const openStore = useCallback((fromShop = false) => {
    audioRef.current?.unlock();
    clearInputs();
    storeFromShopRef.current = fromShop;
    if (fromShop) {
      setShopOpen(false);
    } else if (engineRef.current?.getMode() === 'PLAYING') {
      engineRef.current.setMode('PAUSED');
    }
    setStoreOpen(true);
  }, [clearInputs]);

  const closeStore = useCallback(() => {
    setStoreOpen(false);
    if (storeFromShopRef.current) {
      storeFromShopRef.current = false;
      setShopOpen(true);
      return;
    }
    const engine = engineRef.current;
    if (engine && engine.getMode() === 'PAUSED' && !pauseMenuOpen && !phoneOpen && !mapOpen && !shopOpen) {
      engine.setMode('PLAYING');
    }
  }, [pauseMenuOpen, phoneOpen, mapOpen, shopOpen]);

  const openPause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || engine.getMode() !== 'PLAYING') return;
    audioRef.current?.unlock();
    clearInputs();
    setPhoneOpen(false);
    setMapOpen(false);
    setShopOpen(false);
    setVipCodePrompt(null);
    engine.setMode('PAUSED');
    setPauseMenuOpen(true);
  }, [clearInputs]);

  const resumeGame = useCallback(() => {
    shopFromPauseRef.current = false;
    setPauseMenuOpen(false);
    setPhoneOpen(false);
    setMapOpen(false);
    setShopOpen(false);
    setVipCodePrompt(null);
    const engine = engineRef.current;
    if (engine && engine.getMode() === 'PAUSED') {
      engine.setMode('PLAYING');
    }
  }, []);

  const restartGame = useCallback(() => {
    audioRef.current?.unlock();
    clearInputs();
    shopFromPauseRef.current = false;
    setPauseMenuOpen(false);
    setPhoneOpen(false);
    setMapOpen(false);
    setShopOpen(false);
    setVipCodePrompt(null);
    engineRef.current?.resetWorld();
    engineRef.current?.setMode('PLAYING');
  }, [clearInputs]);

  const handleUpdateHudLayout = useCallback(
    (id: HudControlId, patch: Partial<HudControlPlacement>) => {
      setHudLayout((prev) => {
        const next: HudLayout = {
          ...prev,
          [id]: clampPlacement({ ...prev[id], ...patch }),
        };
        saveHudLayout(next);
        return next;
      });
    },
    []
  );

  const handleResetHudLayout = useCallback(() => {
    setHudLayout(resetHudLayout());
  }, []);

  const handleOpenEditLayout = useCallback(() => {
    clearInputs();
    setPauseMenuOpen(false);
    setEditLayoutMode(true);
    engineRef.current?.setMode('PAUSED');
  }, [clearInputs]);

  const handleDoneEditLayout = useCallback(() => {
    setHudLayout((prev) => {
      saveHudLayout(prev);
      return prev;
    });
    setEditLayoutMode(false);
    setPauseMenuOpen(true);
  }, []);

  const goToMainMenu = useCallback(() => {
    clearInputs();
    shopFromPauseRef.current = false;
    setEditLayoutMode(false);
    setPauseMenuOpen(false);
    setPhoneOpen(false);
    setMapOpen(false);
    setShopOpen(false);
    setVipCodePrompt(null);
    engineRef.current?.setMode('TITLE_MENU');
  }, [clearInputs]);

  // Desktop keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) {
        e.preventDefault();
      }
      if (
        e.repeat &&
        ['KeyE', 'KeyP', 'KeyQ', 'KeyF', 'KeyU', 'KeyM', 'KeyN', 'KeyR', 'Tab', 'KeyH', 'Escape', 'ShiftLeft', 'ShiftRight', 'KeyJ'].includes(e.code)
      ) {
        return;
      }

      if (e.code === 'Escape') {
        if (hud.weaponWheelOpen) {
          engineRef.current?.setWeaponWheelOpen(false);
        } else if (editLayoutMode) {
          handleDoneEditLayout();
        } else if (vipCodePrompt) {
          setVipCodePrompt(null);
        } else if (storeOpen) {
          closeStore();
        } else if (cheatGuideOpen) {
          setCheatGuideOpen(false);
        } else if (mapOpen) {
          closeMap();
        } else if (shopOpen) {
          closeShop();
        } else if (phoneOpen) {
          closePhone();
        } else if (pauseMenuOpen) {
          resumeGame();
        } else if (engineRef.current?.getMode() === 'PLAYING') {
          openPause();
        }
        return;
      }

      if (editLayoutMode) return;

      if (e.code === 'Tab' || e.code === 'KeyM') {
        if (mapOpen) {
          closeMap();
        } else if (!phoneOpen && !pauseMenuOpen && !shopOpen && !storeOpen && !vipCodePrompt && !cheatGuideOpen) {
          openMap();
        }
        return;
      }

      if (e.code === 'KeyP') {
        if (phoneOpen) {
          closePhone();
        } else if (!pauseMenuOpen && !cheatGuideOpen && !mapOpen && !shopOpen && !storeOpen) {
          openPhone();
        }
        return;
      }

      if (e.code === 'KeyN') {
        toggleMute();
        return;
      }

      if (phoneOpen || pauseMenuOpen || mapOpen || shopOpen || storeOpen || vipCodePrompt || cheatGuideOpen) return;

      const engine = engineRef.current;
      if (!engine || engine.getMode() !== 'PLAYING') return;

      audioRef.current?.unlock();
      keysRef.current.add(e.code);

      if (e.code === 'Space') {
        keyFireRef.current = true;
      } else if (e.code === 'KeyE') {
        engine.triggerEnterExitVehicle();
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyJ') {
        engine.triggerBoostJump();
      } else if (e.code === 'KeyQ') {
        engine.setWeaponWheelOpen(!hud.weaponWheelOpen);
      } else if (e.code === 'KeyF') {
        engine.triggerSpecialAbility();
      } else if (e.code === 'KeyU') {
        engine.cycleOutfit();
      } else if (e.code === 'KeyC') {
        engine.setHandbrake(true);
      } else if (e.code === 'KeyH') {
        engine.triggerHorn();
      } else if (e.code === 'KeyR') {
        engine.toggleRadio();
      }

      syncCombinedInput();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      if (e.code === 'Space') {
        keyFireRef.current = false;
      } else if (e.code === 'KeyC') {
        engineRef.current?.setHandbrake(false);
      }
      syncCombinedInput();
    };

    const onBlur = () => {
      clearInputs();
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    phoneOpen,
    mapOpen,
    shopOpen,
    storeOpen,
    pauseMenuOpen,
    editLayoutMode,
    hud.weaponWheelOpen,
    vipCodePrompt,
    cheatGuideOpen,
    openPhone,
    closePhone,
    openMap,
    closeMap,
    closeShop,
    closeStore,
    openPause,
    resumeGame,
    handleDoneEditLayout,
    toggleMute,
    clearInputs,
    syncCombinedInput,
  ]);

  const handleStartGame = () => {
    audioRef.current?.unlock();
    tryLockLandscape();
    clearInputs();
    setCheatGuideOpen(false);
    setPauseMenuOpen(false);
    setPlayChoiceOpen(true);
  };

  const handleChooseStoryMode = useCallback(() => {
    setPlayChoiceOpen(false);
    const nextMission = getNextStoryMission(storyProgress);
    if (nextMission) {
      handleSelectStoryMission(nextMission);
    } else {
      openStoryPanel(false);
    }
  }, [storyProgress, handleSelectStoryMission, openStoryPanel]);

  const handleChoose3DFreeRoam = useCallback(() => {
    setPlayChoiceOpen(false);
    setCheatGuideOpen(false);
    setPauseMenuOpen(false);
    setSharedCash(loadSharedCash());
    setActive3DStoryMission(getNextStoryMission(storyProgressRef.current));
    setCity3dOpen(true);
  }, []);

  const handleSwitchTo2DClassic = useCallback(() => {
    setSwitchConfirm('to2d');
  }, []);

  const handleSwitchTo3DView = useCallback(() => {
    setSwitchConfirm('to3d');
  }, []);

  const confirmViewSwitch = useCallback(async () => {
    const target = switchConfirm;
    setSwitchConfirm(null);
    if (!target) return;
    audioRef.current?.unlock();
    tryLockLandscape();
    clearInputs();
    setPauseMenuOpen(false);
    setPhoneOpen(false);
    setMapOpen(false);
    setShopOpen(false);
    setCheatGuideOpen(false);
    if (target === 'to3d') {
      // Keep 2D engine state paused (NOT reset / NOT TITLE_MENU) so cash, mission & position survive!
      if (engineRef.current && engineRef.current.getMode() !== 'TITLE_MENU') {
        hasActive2DSessionRef.current = true;
        engineRef.current.setMode('PAUSED');
      }
      setSharedCash(loadSharedCash());
      setActive3DStoryMission(getNextStoryMission(storyProgressRef.current));
      setCity3dOpen(true);
    } else {
      setCity3dOpen(false);
      const engine = await ensure2DEngine();
      if (!engine) return;
      if (!hasActive2DSessionRef.current) {
        engine.resetWorld();
        hasActive2DSessionRef.current = true;
      }
      engine.setMode('PLAYING');
    }
  }, [switchConfirm, clearInputs, ensure2DEngine]);

  const handleRespawn = async () => {
    if (respawningRef.current) return;
    respawningRef.current = true;
    setIsRespawning(true);
    audioRef.current?.unlock();
    clearInputs();
    setPauseMenuOpen(false);
    try {
      // Forced interstitial test ad is automatically skipped when Remove Ads is owned
      if (!adsRemoved) {
        audioRef.current?.suspendForBackground();
        try {
          await showInterstitialTestAd(adsRemoved);
        } finally {
          audioRef.current?.resumeFromBackground();
        }
      }
      engineRef.current?.respawnAtHospital();
    } finally {
      respawningRef.current = false;
      setIsRespawning(false);
    }
  };

  const handleJoystickChange = useCallback(
    (x: number, y: number) => {
      joyVecRef.current = { x, y };
      syncCombinedInput();
    },
    [syncCombinedInput]
  );

  const handleFireChange = useCallback(
    (firing: boolean) => {
      touchFireRef.current = firing;
      syncCombinedInput();
    },
    [syncCombinedInput]
  );

  const handleWatchRewardedAd = useCallback(async (): Promise<RewardedAdResult> => {
    audioRef.current?.suspendForBackground();
    const res = await showRewardedTestAd();
    audioRef.current?.resumeFromBackground();
    if (res.rewarded) {
      const next: VipState = {
        ...vipState,
        tempExpiresAt: Date.now() + 10 * 60 * 1000,
      };
      setVipState(next);
      saveVipState(next);
      engineRef.current?.setVipState(next);
      const code = vipCodePrompt;
      setVipCodePrompt(null);
      setPhoneOpen(false);
      engineRef.current?.setMode('PLAYING');
      if (code) {
        engineRef.current?.executeCheatCode(code);
      }
    }
    return res;
  }, [vipState, vipCodePrompt]);

  const handleBuyStoreProduct = useCallback(async (productId: StoreProductId): Promise<PurchaseResult> => {
    audioRef.current?.unlock();
    const res = await purchaseStoreItem(productId);
    if (res.ok) {
      applyPurchaseReward(productId);
    }
    return res;
  }, [applyPurchaseReward]);

  const handleUnlockLifetimeVip = useCallback(async (): Promise<PurchaseResult> => {
    const res = await handleBuyStoreProduct(STORE_PRODUCT_IDS.VIP_PASS);
    if (res.ok) {
      const code = vipCodePrompt;
      setVipCodePrompt(null);
      setPhoneOpen(false);
      engineRef.current?.setMode('PLAYING');
      if (code) {
        engineRef.current?.executeCheatCode(code);
      }
    }
    return res;
  }, [handleBuyStoreProduct, vipCodePrompt]);

  const handleClaimDailyBonus = useCallback(() => {
    if (!dailyBonus.available) return;
    audioRef.current?.unlock();
    const state: DailyBonusState = {
      lastClaimDate: getTodayKey(),
      streak: dailyBonus.nextStreak,
    };
    try {
      window.localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage errors
    }
    if (dailyBonus.isVipDay) {
      const nextVip: VipState = {
        ...vipState,
        tempExpiresAt: Math.max(vipState.tempExpiresAt, Date.now()) + 5 * 60 * 1000,
      };
      setVipState(nextVip);
      saveVipState(nextVip);
      engineRef.current?.setVipState(nextVip);
      audioRef.current?.playCheatSuccess();
    } else {
      engineRef.current?.grantDailyCash(1000);
    }
    setDailyBonus({ available: false, nextStreak: dailyBonus.nextStreak, isVipDay: false });
  }, [dailyBonus, vipState]);

  const handleToggleGraphics = useCallback(() => {
    const next = hud.graphicsQuality === 'high' ? 'low' : 'high';
    engineRef.current?.setGraphicsQuality(next);
  }, [hud.graphicsQuality]);

  const isVipUnlocked = vipState.lifetime || vipState.tempExpiresAt > Date.now();

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950 select-none touch-none">
      {/* Full-Viewport Open-World Canvas (lightweight dark stylized backdrop until 2D engine lazy-loads) */}
      <canvas ref={canvasRef} className="block h-full w-full bg-[radial-gradient(circle_at_28%_45%,#3b2618_0%,#14100d_52%,#090807_100%)]" />

      {/* MAIN MENU OVERLAY */}
      {mode === 'TITLE_MENU' && !city3dOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-gradient-to-t from-[#120e0a]/92 via-[#17120d]/62 to-[#120e0a]/72 p-2.5 sm:p-5 overflow-y-auto">
          <div className="flex w-full max-w-3xl max-h-[96vh] flex-row items-center justify-center gap-3 sm:gap-7">
            {/* New Game Logo Poster */}
            <div className="shrink-0 overflow-hidden rounded-xl border-2 border-[#d4a85a]/80 bg-[#1a1612] shadow-[0_12px_36px_rgba(0,0,0,0.75)]">
              <img
                src={GAME_LOGO_URL}
                alt="Desi Gangster: Cheat Code City"
                className="block h-[165px] w-[165px] sm:h-[245px] sm:w-[245px] object-cover"
              />
            </div>

            <div className="flex min-w-0 flex-col items-center sm:items-start text-center sm:text-left">
              <p className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.22em] text-amber-400">
                Open-World Action · 100% Offline
              </p>
              <h1 className="mt-1 font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.85)] leading-[0.94]">
                Desi Gangster:
                <span className="block text-amber-400">Cheat Code City</span>
              </h1>
              <p className="mt-2 max-w-sm text-[11px] sm:text-sm text-amber-50/85">
                Hijack bikes and SUVs, hit stunt ramps, escape police chases, and dial cheats on your Magic Phone.
              </p>

              {/* Primary Main Menu Actions */}
              <div className="mt-3.5 sm:mt-4 flex flex-wrap items-center justify-center sm:justify-start gap-2 sm:gap-2.5">
                <button
                  type="button"
                  onClick={handleStartGame}
                  className="desi-btn-metal desi-btn-gold flex h-10 sm:h-12 items-center gap-1.5 rounded-lg px-5 sm:px-7 font-display text-lg sm:text-xl font-extrabold tracking-wide cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-[#1c1308]" />
                  शुरू करें
                </button>

                <button
                  type="button"
                  onClick={() => openStoryPanel(false)}
                  className="desi-btn-metal desi-btn-slate flex h-10 sm:h-12 items-center gap-1.5 rounded-lg px-3.5 sm:px-4 text-xs sm:text-sm font-extrabold text-amber-200 cursor-pointer whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4 text-amber-300" />
                  कहानी ({storyProgress.completedIds.length}/15)
                </button>

                <button
                  type="button"
                  onClick={() => openStore(false)}
                  className="desi-btn-metal desi-btn-amber flex h-10 sm:h-12 items-center gap-1.5 rounded-lg px-3.5 sm:px-4 text-xs sm:text-sm font-extrabold cursor-pointer whitespace-nowrap"
                >
                  <Crown className="w-4 h-4 text-amber-200" />
                  Store / VIP
                </button>

                <button
                  type="button"
                  onClick={() => setCheatGuideOpen(true)}
                  className="desi-btn-metal desi-btn-slate flex h-10 sm:h-12 items-center gap-1.5 rounded-lg px-3.5 sm:px-4 text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4 text-emerald-400" />
                  Cheat Codes
                </button>

                <button
                  type="button"
                  onClick={toggleMute}
                  className="desi-btn-metal desi-btn-slate flex h-10 sm:h-12 items-center gap-1.5 rounded-lg px-3 text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
                  aria-label={hud.muted ? 'Turn sound on' : 'Turn sound off'}
                >
                  {hud.muted ? (
                    <>
                      <VolumeX className="w-4 h-4 text-rose-400" />
                      <span className="hidden sm:inline">Sound Off</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4 text-emerald-400" />
                      <span className="hidden sm:inline">Sound On</span>
                    </>
                  )}
                </button>
              </div>

              {dailyBonus.available && (
                <button
                  type="button"
                  onClick={handleClaimDailyBonus}
                  className="mt-2.5 flex items-center gap-2 rounded-lg border border-amber-300/60 bg-amber-500/20 px-3.5 py-1.5 text-[11px] sm:text-xs font-bold text-amber-200 hover:bg-amber-500/30 active:scale-95 transition cursor-pointer whitespace-nowrap shadow-lg"
                >
                  <Gift className="w-3.5 h-3.5 text-amber-300 animate-bounce" />
                  {dailyBonus.isVipDay
                    ? `Day ${dailyBonus.nextStreak} Bonus: Claim 5m Free VIP!`
                    : `Day ${dailyBonus.nextStreak} Bonus: Claim +₹1,000`}
                </button>
              )}

              <div className="desktop-hints-only mt-2.5 flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-amber-100/75">
                <span>WASD / Joystick</span>
                <span aria-hidden="true">·</span>
                <span>Space / Fire</span>
                <span aria-hidden="true">·</span>
                <span>E Vehicle</span>
                <span aria-hidden="true">·</span>
                <span>R Radio</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                  <Phone className="w-3 h-3" />P Phone
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CHEAT CODES GUIDE MODAL (from Main Menu) */}
      {cheatGuideOpen && (
        <CheatGuideModal isVipUnlocked={isVipUnlocked} onClose={() => setCheatGuideOpen(false)} />
      )}

      {/* ACTIVE HUD + MULTI-TOUCH CONTROLS (2D only, lazy-loaded) */}
      {(mode === 'PLAYING' || mode === 'PAUSED') && (
        <Suspense fallback={null}>
          <GameHUD
            hud={hud}
            minimapRef={minimapRef}
            hudLayout={hudLayout}
            editLayoutMode={editLayoutMode}
            onUpdateHudLayout={handleUpdateHudLayout}
            onResetHudLayout={handleResetHudLayout}
            onDoneEditLayout={handleDoneEditLayout}
            onJoystickChange={handleJoystickChange}
            onFireChange={handleFireChange}
            onHandbrakeChange={(active) => engineRef.current?.setHandbrake(active)}
            onEnterExit={() => engineRef.current?.triggerEnterExitVehicle()}
            onBoostJump={() => engineRef.current?.triggerBoostJump()}
            onTriggerSpecial={() => engineRef.current?.triggerSpecialAbility()}
            onOpenWeaponWheel={() => {
              clearInputs();
              engineRef.current?.setWeaponWheelOpen(true);
            }}
            onCycleOutfit={() => engineRef.current?.cycleOutfit()}
            onHorn={() => engineRef.current?.triggerHorn()}
            onToggleRadio={() => engineRef.current?.toggleRadio()}
            onOpenPhone={openPhone}
            onOpenMap={openMap}
            onOpenShop={() => openShop(false)}
            onStartMission={() => engineRef.current?.startNextMission()}
            onOpenPause={openPause}
            onToggleMute={toggleMute}
          />
        </Suspense>
      )}

      {/* GTA 5 STYLE RADIAL WEAPON WHEEL (0.2x Slow Motion, lazy-loaded) */}
      {mode === 'PLAYING' && hud.weaponWheelOpen && (
        <Suspense fallback={null}>
          <WeaponWheel
            open={hud.weaponWheelOpen}
            equipped={hud.weapon}
            unlockedWeapons={hud.unlockedWeapons}
            onSelect={(w) => engineRef.current?.selectWeapon(w)}
            onClose={() => engineRef.current?.setWeaponWheelOpen(false)}
          />
        </Suspense>
      )}

      {/* PAUSE MENU */}
      {pauseMenuOpen && (
        <PauseMenuModal
          muted={hud.muted}
          graphicsQuality={hud.graphicsQuality}
          outfitId={hud.outfitId}
          onResume={resumeGame}
          onOpenStory={() => openStoryPanel(true)}
          onOpenShop={() => openShop(true)}
          onCycleOutfit={() => engineRef.current?.cycleOutfit()}
          onEditLayout={handleOpenEditLayout}
          onRespawn={handleRespawn}
          respawning={isRespawning}
          onRestart={restartGame}
          onMainMenu={goToMainMenu}
          onToggleMute={toggleMute}
          onToggleGraphics={handleToggleGraphics}
          onSwitchTo3D={handleSwitchTo3DView}
        />
      )}

      {/* INTERACTIVE FULL-SCREEN CITY MAP & GPS (2D only, lazy-loaded) */}
      {mapOpen && engineRef.current && (
        <Suspense fallback={null}>
          <CityMapModal
            snapshot={engineRef.current.getMapSnapshot()}
            onSetGps={(x, y, label) => {
              engineRef.current?.setGpsWaypoint(x, y, label, false);
              closeMap();
            }}
            onFastTravel={(x, y, label) => {
              engineRef.current?.fastTravelTo(x, y, label);
              closeMap();
            }}
            onClearWaypoint={() => {
              engineRef.current?.clearGpsWaypoint();
            }}
            onClose={closeMap}
          />
        </Suspense>
      )}

      {/* OFFLINE CASH SHOP & GARAGE */}
      {shopOpen && (
        <ShopModal
          cash={hud.cash}
          armor={hud.armor}
          maxArmor={hud.maxArmor}
          inVehicle={hud.inVehicle}
          unlockedWeapons={hud.unlockedWeapons}
          missionsCompleted={hud.missionsCompleted}
          onBuyArmor={() => engineRef.current?.buyArmor() ?? { ok: false, message: 'Game not ready' }}
          onBuyRepairNitro={() => engineRef.current?.buyRepairAndNitro() ?? { ok: false, message: 'Game not ready' }}
          onBuyShotgun={() => engineRef.current?.buyShotgun() ?? { ok: false, message: 'Game not ready' }}
          onBuyHeavyMg={() => engineRef.current?.buyHeavyMg() ?? { ok: false, message: 'Game not ready' }}
          onBuySupercar={() => engineRef.current?.buySupercarDelivery() ?? { ok: false, message: 'Game not ready' }}
          onPaintVehicle={(color, label) =>
            engineRef.current?.paintCurrentVehicle(color, label) ?? { ok: false, message: 'Game not ready' }
          }
          onToggleNeon={(color) =>
            engineRef.current?.toggleVehicleNeon(color) ?? { ok: false, message: 'Game not ready' }
          }
          onOpenStore={() => openStore(true)}
          onClose={closeShop}
        />
      )}

      {/* GOOGLE PLAY IN-APP PURCHASE STORE / VIP */}
      {storeOpen && (
        <StoreModal
          cash={hud.cash}
          isLifetimeVip={vipState.lifetime}
          adsRemoved={adsRemoved}
          prices={storePrices}
          onBuyProduct={handleBuyStoreProduct}
          onRestorePurchases={handleRestorePurchases}
          onClose={closeStore}
        />
      )}

      {/* MAGIC PHONE CHEAT DIALER */}
      {phoneOpen && !vipCodePrompt && (
        <CheatDialerModal
          isVipUnlocked={isVipUnlocked}
          onDialDigit={(d) => audioRef.current?.playDialBeep(d)}
          onSubmitCode={(code) => engineRef.current?.executeCheatCode(code) ?? { ok: false, message: 'Game not ready' }}
          onClose={closePhone}
          onRequestVip={(code) => setVipCodePrompt(code)}
        />
      )}

      {/* VIP MONETIZATION MODAL */}
      {vipCodePrompt && (
        <VipModal
          cheatCode={vipCodePrompt}
          adsRemoved={adsRemoved}
          vipPrice={storePrices[STORE_PRODUCT_IDS.VIP_PASS] ?? '₹49'}
          onWatchRewardedAd={handleWatchRewardedAd}
          onUnlockLifetime={handleUnlockLifetimeVip}
          onClose={() => setVipCodePrompt(null)}
        />
      )}

      {/* WASTED / BUSTED SLOW-MOTION CINEMATIC OVERLAY */}
      {(mode === 'WASTED' || mode === 'BUSTED') && (
        <div
          className={`fixed inset-0 z-40 flex items-center justify-center p-4 ${
            mode === 'BUSTED' ? 'bg-slate-950/65' : 'bg-black/55'
          }`}
        >
          <div className="flex w-full max-w-md flex-col items-center text-center">
            <div className="w-full bg-gradient-to-r from-transparent via-black/75 to-transparent py-4 sm:py-5">
              <h2
                className={`animate-wasted-stamp font-display text-6xl sm:text-8xl font-extrabold uppercase tracking-[0.14em] drop-shadow-[0_6px_28px_rgba(0,0,0,0.95)] ${
                  mode === 'BUSTED' ? 'text-sky-400' : 'text-rose-500'
                }`}
              >
                {mode === 'BUSTED' ? 'BUSTED' : 'WASTED'}
              </h2>
            </div>
            <p className="mt-2 text-sm sm:text-base text-slate-100 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
              {mode === 'BUSTED' ? 'Bail paid · Cash left: ' : 'Hospital bill · Cash saved: '}
              <span className="font-mono-num font-bold text-emerald-300">
                ₹{hud.cash.toLocaleString('en-IN')}
              </span>
            </p>
            <button
              type="button"
              disabled={isRespawning}
              onClick={handleRespawn}
              className={`mt-5 flex h-11 sm:h-12 items-center gap-2 rounded-xl px-7 text-sm font-extrabold uppercase tracking-wide shadow-2xl active:scale-95 transition cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed whitespace-nowrap ${
                mode === 'BUSTED'
                  ? 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                  : 'bg-white text-slate-950 hover:bg-slate-100'
              }`}
            >
              {isRespawning ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  विज्ञापन चल रहा है…
                </>
              ) : (
                <>
                  <RotateCcw className="w-4 h-4" />
                  {mode === 'BUSTED' ? 'Pay Bail & Continue' : 'Respawn at Hospital'}
                </>
              )}
            </button>
          </div>
        </div>
      )}
      {/* PORTRAIT-MODE LANDSCAPE LOCK OVERLAY */}
      {!portraitDismissed && (
        <div className="portrait-lock-overlay fixed inset-0 z-[100] flex-col items-center justify-center gap-4 bg-[#14100c] p-6 text-center">
          <img
            src={GAME_LOGO_URL}
            alt="Desi Gangster: Cheat Code City"
            className="h-32 w-32 rounded-xl border-2 border-[#d4a85a]/80 object-cover shadow-2xl"
          />
          <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-amber-400/70 bg-amber-500/15 text-amber-300">
            <svg viewBox="0 0 24 24" className="w-6 h-6 animate-pulse" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="7" width="16" height="10" rx="2" />
              <path d="M16 12h.01" />
            </svg>
          </div>
          <div>
            <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-amber-300">
              Landscape Mode Only
            </h2>
            <p className="mt-1 max-w-xs text-xs text-amber-50/80">
              Please rotate your phone sideways to play Desi Gangster: Cheat Code City.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              tryLockLandscape();
              setPortraitDismissed(true);
            }}
            className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/15 px-4 py-2 text-xs font-bold uppercase tracking-wide text-amber-200 hover:bg-amber-500/25 active:scale-95 transition cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Play Anyway / Rotate
          </button>
        </div>
      )}

      {/* 3D OPEN-WORLD VIEW (Default Play Mode — zero heavy 2D engine loaded!) */}
      {city3dOpen && audioRef.current && (
        <City3DView
          audio={audioRef.current}
          cash={sharedCash}
          activeStoryMission={active3DStoryMission}
          completedStoryCount={storyProgress.completedIds.length}
          hudLayout={hudLayout}
          onUpdateHudLayout={handleUpdateHudLayout}
          onResetHudLayout={handleResetHudLayout}
          onOpenStory={() => setStoryPanelOpen(true)}
          onStoryMissionReached={handleStoryMissionReachedIn3D}
          externalOverlayOpen={storyPanelOpen || Boolean(activeDialogue) || Boolean(switchConfirm) || storeOpen}
          onSwitchTo2D={handleSwitchTo2DClassic}
          onExit={() => {
            setCity3dOpen(false);
            clearInputs();
            engineRef.current?.setMode('TITLE_MENU');
          }}
        />
      )}

      {/* Subtle lazy-load indicator when downloading the 2D engine chunk on demand */}
      {loading2DEngine && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/85 p-4 text-white">
          <div className="flex items-center gap-3 rounded-xl border border-amber-400/45 bg-slate-900 px-5 py-3.5 shadow-2xl">
            <RefreshCw className="h-5 w-5 animate-spin text-amber-300" />
            <span className="text-sm font-bold text-amber-200">2D शहर लोड हो रहा है…</span>
          </div>
        </div>
      )}

      {/* STORY CAMPAIGN PANEL (3 Chapters · 15 Missions) */}
      {storyPanelOpen && (
        <StoryPanelModal
          progress={storyProgress}
          onStartMission={handleSelectStoryMission}
          onClose={closeStoryPanel}
        />
      )}

      {/* QUICK RETRY BANNER WHEN A STORY MISSION FAILS */}
      {mode === 'PLAYING' && failedStoryMission && !hud.activeMission && !activeDialogue && !storyPanelOpen && (
        <div
          className="fixed left-1/2 top-14 z-30 flex -translate-x-1/2 items-center gap-2.5 rounded-xl border border-rose-400/60 bg-slate-950/92 px-3 py-2 text-white shadow-2xl max-w-[92vw]"
          role="alert"
        >
          <div className="min-w-0">
            <p className="truncate text-[11px] font-extrabold text-rose-300">
              मिशन असफल: {failedStoryMission.mission.title}
            </p>
            <p className="truncate text-[10px] text-slate-300">{failedStoryMission.reason}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              const target = failedStoryMission.mission;
              const { reward, isReplay } = getStoryMissionReward(target, storyProgress.completedIds);
              setFailedStoryMission(null);
              hasActive2DSessionRef.current = true;
              engineRef.current?.startStoryMission({
                id: target.id,
                title: isReplay ? `${target.title} (दोबारा)` : target.title,
                kind: target.kind,
                targetCount: target.targetCount,
                timeLimitSec: target.timeLimitSec,
                requiredStars: target.requiredStars,
                reward,
              });
            }}
            className="shrink-0 rounded-lg bg-amber-400 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-amber-300 active:scale-95 cursor-pointer whitespace-nowrap"
          >
            दोबारा कोशिश
          </button>
          <button
            type="button"
            onClick={() => setFailedStoryMission(null)}
            className="shrink-0 rounded-md px-1.5 py-1 text-[11px] font-bold text-slate-400 hover:text-white cursor-pointer"
            aria-label="बंद करें"
          >
            ✕
          </button>
        </div>
      )}

      {/* PLAY MODE CHOICE DIALOG ("कहानी खेलें" vs "3D शहर घूमें") */}
      {playChoiceOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3"
          role="dialog"
          aria-modal="true"
          aria-label="खेलने का तरीका चुनें"
        >
          <div className="desi-plate desi-trim-top w-full max-w-md max-h-[94vh] overflow-y-auto rounded-2xl p-4 sm:p-5 text-white shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-amber-300/20 pb-2.5">
              <h2 className="font-display text-2xl font-extrabold text-amber-300">
                क्या खेलना चाहते हैं?
              </h2>
              <button
                type="button"
                onClick={() => setPlayChoiceOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-slate-200 hover:bg-white/20 cursor-pointer"
                aria-label="बंद करें"
              >
                ✕
              </button>
            </div>
            <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleChooseStoryMode}
                className="flex flex-col items-start gap-1 rounded-xl border border-amber-400/60 bg-amber-500/15 p-3 text-left hover:bg-amber-500/25 active:scale-[0.98] transition cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-amber-300">
                  <BookOpen className="h-4 w-4" />
                  कहानी खेलें
                </span>
                <span className="text-[11px] leading-snug text-amber-50/80">
                  {getNextStoryMission(storyProgress)
                    ? `अगला मिशन: ${getNextStoryMission(storyProgress)?.id}. ${getNextStoryMission(storyProgress)?.title}`
                    : 'सभी 15 मिशन पूरे — दोबारा चुनें'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleChoose3DFreeRoam}
                className="flex flex-col items-start gap-1 rounded-xl border border-sky-400/60 bg-sky-500/15 p-3 text-left hover:bg-sky-500/25 active:scale-[0.98] transition cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-sky-300">
                  <Box className="h-4 w-4" />
                  3D शहर घूमें
                </span>
                <span className="text-[11px] leading-snug text-sky-50/80">
                  गाड़ी, बाइक, एयरपोर्ट और आर्मी बेस की आज़ाद सैर
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2D ↔ 3D SWITCH CONFIRMATION DIALOG */}
      {switchConfirm && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 p-3"
          role="dialog"
          aria-modal="true"
          aria-label="दृश्य बदलने की पुष्टि"
        >
          <div className="desi-plate desi-trim-top w-full max-w-sm max-h-[94vh] overflow-y-auto rounded-2xl p-4 text-white shadow-2xl">
            <h2 className="font-display text-xl font-extrabold text-amber-300">
              {switchConfirm === 'to3d' ? '3D शहर में जाएँ?' : '2D शहर में लौटें?'}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-amber-50/85">
              {switchConfirm === 'to3d'
                ? hud.activeMission
                  ? '2D और 3D अलग नक़्शे हैं। आपका पैसा और पूरी हुई कहानी सुरक्षित रहेगी। चालू 2D मिशन और जगह रोक (Pause) कर रखी जाएगी, पर वह मिशन 3D में नहीं चलेगा।'
                  : '2D और 3D अलग नक़्शे हैं। आपका पैसा और पूरी हुई कहानी सुरक्षित रहेगी, और 2D की जगह सँभालकर रखी जाएगी।'
                : '3D नक़्शे की जगह 2D शहर में नहीं आती। आपका पैसा, पूरी हुई कहानी, और पहले से रुका हुआ 2D मिशन व जगह वापस मिलेंगी।'}
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSwitchConfirm(null)}
                className="rounded-lg border border-white/15 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
              >
                रद्द करें
              </button>
              <button
                type="button"
                onClick={confirmViewSwitch}
                className="rounded-lg bg-amber-400 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300 cursor-pointer"
              >
                {switchConfirm === 'to3d' ? 'हाँ, 3D में जाएँ' : 'हाँ, 2D में जाएँ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SKIPPABLE PRE/POST-MISSION HINDI DIALOGUE */}
      {activeDialogue && (
        <StoryDialogueModal
          key={`${activeDialogue.mission.id}-${activeDialogue.phase}`}
          mission={activeDialogue.mission}
          phase={activeDialogue.phase}
          completedIds={storyProgress.completedIds}
          onFinish={handleFinishDialogue}
        />
      )}

      {/* GLOBAL LOADING SCREEN */}
      <LoadingScreen
        logoUrl={GAME_LOGO_URL}
        progress={loadingProgress}
        label={loadingLabel}
        visible={isLoading}
      />
    </div>
  );
}
