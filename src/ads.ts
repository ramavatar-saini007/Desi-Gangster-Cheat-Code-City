import { Capacitor, PluginListenerHandle } from '@capacitor/core';
import {
  AdMob,
  BannerAdPosition,
  BannerAdSize,
  InterstitialAdPluginEvents,
  RewardAdPluginEvents,
} from '@capacitor-community/admob';

/**
 * Official Google AdMob TEST ad unit IDs (Android & iOS fallback).
 * Never put production ad unit IDs here until release build configuration.
 */
export const ADMOB_TEST_IDS = {
  banner: {
    android: 'ca-app-pub-3940256099942544/6300978111',
    ios: 'ca-app-pub-3940256099942544/2934735716',
  },
  interstitial: {
    android: 'ca-app-pub-3940256099942544/1033173712',
    ios: 'ca-app-pub-3940256099942544/4411468910',
  },
  rewarded: {
    android: 'ca-app-pub-3940256099942544/5224354917',
    ios: 'ca-app-pub-3940256099942544/1712485313',
  },
} as const;

const INTERSTITIAL_COOLDOWN_MS = 90_000;
const INTERSTITIAL_STORAGE_KEY = 'desi_gangster_last_interstitial_v1';

export type AdStatusStage = 'initializing' | 'loading' | 'showing' | 'done' | 'skipped' | 'error';
export type AdStatusCallback = (stage: AdStatusStage, message?: string) => void;

let initialized = false;
let bannerShown = false;
let lastInterstitialAt = (() => {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(INTERSTITIAL_STORAGE_KEY) : null;
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
})();

function recordInterstitialShown(): void {
  lastInterstitialAt = Date.now();
  try {
    window.localStorage.setItem(INTERSTITIAL_STORAGE_KEY, String(lastInterstitialAt));
  } catch {
    // Ignore storage errors in restricted WebViews
  }
}

function getPlatformKey(): 'android' | 'ios' {
  return Capacitor.getPlatform() === 'ios' ? 'ios' : 'android';
}

export function isNativeAdsAvailable(): boolean {
  try {
    return typeof Capacitor?.isNativePlatform === 'function' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function initAdMob(): Promise<boolean> {
  if (!isNativeAdsAvailable()) return false;
  if (initialized) return true;
  try {
    await AdMob.initialize({
      initializeForTesting: true,
    });
    initialized = true;
    return true;
  } catch {
    return false;
  }
}

/**
 * Banner ads are forced/passive ads: hide permanently whenever Remove Ads is owned.
 */
export async function syncBannerAd(adsRemoved: boolean, shouldShow: boolean): Promise<void> {
  if (!isNativeAdsAvailable()) return;
  try {
    if (adsRemoved || !shouldShow) {
      if (bannerShown) {
        await AdMob.removeBanner().catch(() => {});
        bannerShown = false;
      }
      return;
    }

    const ok = await initAdMob();
    if (!ok || bannerShown) return;

    await AdMob.showBanner({
      adId: ADMOB_TEST_IDS.banner[getPlatformKey()],
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 0,
      isTesting: true,
    });
    bannerShown = true;
  } catch {
    bannerShown = false;
  }
}

/**
 * Forced interstitial test ad (e.g. after Wasted/Busted respawn).
 * Strictly skipped if the player purchased "Remove Ads" or inside web preview.
 */
export async function showInterstitialTestAd(
  adsRemoved: boolean,
  onStatus?: AdStatusCallback
): Promise<boolean> {
  if (adsRemoved || !isNativeAdsAvailable()) {
    onStatus?.('skipped');
    return false;
  }
  if (Date.now() - lastInterstitialAt < INTERSTITIAL_COOLDOWN_MS) {
    onStatus?.('skipped');
    return false;
  }

  onStatus?.('initializing', 'विज्ञापन तैयार हो रहा है…');
  const ok = await initAdMob();
  if (!ok) {
    onStatus?.('error', 'विज्ञापन सेवा उपलब्ध नहीं है।');
    return false;
  }

  const handles: PluginListenerHandle[] = [];
  try {
    let settleEarly: (() => void) | null = null;
    const waitFinished = new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      settleEarly = done;
    });

    // Register listeners BEFORE prepareInterstitial so early load/fail events aren't missed
    handles.push(
      await AdMob.addListener(InterstitialAdPluginEvents.Dismissed, () => settleEarly?.())
    );
    handles.push(
      await AdMob.addListener(InterstitialAdPluginEvents.FailedToShow, () => settleEarly?.())
    );
    handles.push(
      await AdMob.addListener(InterstitialAdPluginEvents.FailedToLoad, () => settleEarly?.())
    );

    onStatus?.('loading', 'विज्ञापन लोड हो रहा है…');
    await AdMob.prepareInterstitial({
      adId: ADMOB_TEST_IDS.interstitial[getPlatformKey()],
      isTesting: true,
    });

    onStatus?.('showing', 'विज्ञापन चल रहा है…');
    await AdMob.showInterstitial();

    const timeout = window.setTimeout(() => settleEarly?.(), 45_000);
    await waitFinished;
    window.clearTimeout(timeout);

    recordInterstitialShown();
    onStatus?.('done');
    return true;
  } catch {
    onStatus?.('error');
    return false;
  } finally {
    for (const h of handles) {
      await h.remove().catch(() => {});
    }
  }
}

export interface RewardedAdResult {
  ok: boolean;
  rewarded: boolean;
  error?: string;
}

/**
 * Optional Rewarded Video Test Ad.
 * - Available EVEN when "Remove Ads" is owned (player chooses to watch voluntarily).
 * - Grants reward ONLY when AdMob fires the Rewarded completion callback.
 */
export async function showRewardedTestAd(
  onStatus?: AdStatusCallback
): Promise<RewardedAdResult> {
  if (!isNativeAdsAvailable()) {
    onStatus?.('skipped', 'वेब प्रीव्यू में टेस्ट विज्ञापन बंद है।');
    return {
      ok: false,
      rewarded: false,
      error: 'Test rewarded ads play inside the installed Android app.',
    };
  }

  onStatus?.('initializing', 'विज्ञापन तैयार हो रहा है…');
  const ok = await initAdMob();
  if (!ok) {
    onStatus?.('error', 'AdMob अभी शुरू नहीं हो सका।');
    return {
      ok: false,
      rewarded: false,
      error: 'AdMob could not initialize right now. Please try again.',
    };
  }

  const handles: PluginListenerHandle[] = [];
  let earnedReward = false;
  let failedMessage: string | undefined;

  try {
    let settleEarly: (() => void) | null = null;
    const waitFinished = new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      settleEarly = done;
    });

    // Attach listeners BEFORE prepareRewardVideoAd so early events are always captured
    handles.push(
      await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => {
        earnedReward = true;
      })
    );
    handles.push(
      await AdMob.addListener(RewardAdPluginEvents.Dismissed, () => settleEarly?.())
    );
    handles.push(
      await AdMob.addListener(RewardAdPluginEvents.FailedToShow, () => {
        failedMessage = 'Ad failed to show. Please try again.';
        settleEarly?.();
      })
    );
    handles.push(
      await AdMob.addListener(RewardAdPluginEvents.FailedToLoad, () => {
        failedMessage = 'Test ad could not load right now.';
        settleEarly?.();
      })
    );

    onStatus?.('loading', 'विज्ञापन लोड हो रहा है…');
    await AdMob.prepareRewardVideoAd({
      adId: ADMOB_TEST_IDS.rewarded[getPlatformKey()],
      isTesting: true,
    });

    if (failedMessage) {
      onStatus?.('error', failedMessage);
      return { ok: false, rewarded: false, error: failedMessage };
    }

    onStatus?.('showing', 'विज्ञापन चल रहा है…');
    await AdMob.showRewardVideoAd();

    const timeout = window.setTimeout(() => settleEarly?.(), 90_000);
    await waitFinished;
    window.clearTimeout(timeout);

    if (failedMessage) {
      onStatus?.('error', failedMessage);
      return { ok: false, rewarded: false, error: failedMessage };
    }

    if (!earnedReward) {
      onStatus?.('done', 'इनाम पाने के लिए पूरा विज्ञापन देखें।');
      return {
        ok: false,
        rewarded: false,
        error: 'Watch the complete ad to unlock the reward.',
      };
    }

    onStatus?.('done');
    return { ok: true, rewarded: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to load test ad right now.';
    onStatus?.('error', msg);
    return { ok: false, rewarded: false, error: msg };
  } finally {
    for (const h of handles) {
      await h.remove().catch(() => {});
    }
  }
}
