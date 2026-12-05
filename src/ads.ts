// Ad layer: Google AdMob on Android/iOS (via @capacitor-community/admob),
// a harmless simulated ad in the browser so every flow can be tested on desktop.
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { ADS } from './config';
import { audio } from './audio';
import { t } from './i18n';
import { save } from './storage';

type AdMobModule = typeof import('@capacitor-community/admob');

const native = Capacitor.isNativePlatform();
const platform = Capacitor.getPlatform();
let mod: AdMobModule | null = null;
let ready = false;
let interReady = false;
let rewardReady = false;
let lastAdAt = 0;
let gamesSinceInter = 0;
let bannerShown = false;
let privacyRequired = false;

/**
 * Ad audience from the neutral age screen. Only a birth year is known, so someone born
 * 13 years ago may still be 12: they are treated as a child. Unknown age is treated as a child too.
 */
export function audience(birthYear: number) {
  const age = birthYear ? new Date().getFullYear() - birthYear : 0;
  const child = age <= 13;
  return { age, child, underConsent: age <= 16, minor: age < 18 };
}

function ids() {
  return platform === 'ios' ? ADS.ios : ADS.android;
}

export async function initAds() {
  if (!native) {
    ready = true;
    return;
  }
  try {
    mod = await import('@capacitor-community/admob');
    const { AdMob, AdmobConsentStatus, MaxAdContentRating } = mod;
    const aud = audience(save.birthYear);
    await AdMob.initialize({
      initializeForTesting: ADS.testing,
      // children: no personalised ads, family-safe creatives only (COPPA, Google Play Families policy)
      tagForChildDirectedTreatment: aud.child,
      tagForUnderAgeOfConsent: aud.underConsent,
      maxAdContentRating: aud.child
        ? MaxAdContentRating.General
        : aud.minor
          ? MaxAdContentRating.ParentalGuidance
          : MaxAdContentRating.Teen,
    });
    try {
      const info = await AdMob.requestConsentInfo({ tagForUnderAgeOfConsent: aud.underConsent });
      privacyRequired = String(info.privacyOptionsRequirementStatus) === 'REQUIRED';
      if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) {
        await AdMob.showConsentForm();
      }
    } catch (e) {
      console.warn('[ads] consent', e);
    }
    if (platform === 'ios' && !aud.child) {
      try {
        const st = await AdMob.trackingAuthorizationStatus();
        if (st.status === 'notDetermined') await AdMob.requestTrackingAuthorization();
      } catch (e) {
        console.warn('[ads] att', e);
      }
    }
    ready = true;
    void preloadInterstitial();
    void preloadRewarded();
  } catch (e) {
    console.warn('[ads] init failed', e);
  }
}

export function privacyOptionsAvailable() {
  return native && privacyRequired;
}

export async function showPrivacyOptions() {
  if (!mod) return;
  try {
    await mod.AdMob.showPrivacyOptionsForm();
  } catch (e) {
    console.warn('[ads] privacy form', e);
  }
}

async function preloadInterstitial() {
  if (!mod || !ready) return;
  try {
    await mod.AdMob.prepareInterstitial({ adId: ids().interstitial, isTesting: ADS.testing });
    interReady = true;
  } catch {
    interReady = false;
  }
}

async function preloadRewarded() {
  if (!mod || !ready) return;
  try {
    await mod.AdMob.prepareRewardVideoAd({ adId: ids().rewarded, isTesting: ADS.testing });
    rewardReady = true;
  } catch {
    rewardReady = false;
  }
}

/** Shows a rewarded ad. Resolves true only if the reward was earned. */
export async function showRewarded(): Promise<boolean> {
  if (!native) return mockAd(true);
  if (!mod) return false;
  if (!rewardReady) {
    showLoading(true);
    await Promise.race([preloadRewarded(), new Promise((r) => setTimeout(r, 6000))]);
    showLoading(false);
    if (!rewardReady) return false;
  }
  const { AdMob, RewardAdPluginEvents } = mod;
  rewardReady = false;
  let earned = false;
  const handles: PluginListenerHandle[] = [];
  audio.suspend();
  const result = await new Promise<boolean>((resolve) => {
    let done = false;
    const finish = (v: boolean) => {
      if (done) return;
      done = true;
      resolve(v);
    };
    void AdMob.addListener(RewardAdPluginEvents.Rewarded, () => {
      earned = true;
    }).then((h) => handles.push(h));
    void AdMob.addListener(RewardAdPluginEvents.Dismissed, () => finish(earned)).then((h) => handles.push(h));
    void AdMob.addListener(RewardAdPluginEvents.FailedToShow, () => finish(false)).then((h) => handles.push(h));
    AdMob.showRewardVideoAd()
      .then(() => {
        earned = true;
        setTimeout(() => finish(true), 400);
      })
      .catch(() => finish(earned));
  });
  handles.forEach((h) => void h.remove());
  audio.resume();
  lastAdAt = Date.now();
  gamesSinceInter = 0;
  void preloadRewarded();
  return result;
}

/** Call after each finished game. */
export function noteGameFinished() {
  gamesSinceInter++;
}

/** Shows an interstitial at a natural break if frequency rules allow it. */
export async function maybeInterstitial(): Promise<void> {
  const enoughGames = save.gamesPlayed >= ADS.interstitialAfterGames;
  const spaced = gamesSinceInter >= ADS.interstitialEveryGames;
  const gapOk = Date.now() - lastAdAt > ADS.interstitialMinGapSec * 1000;
  if (!enoughGames || !spaced || !gapOk) return;
  if (!native) {
    await mockAd(false);
  } else {
    if (!mod || !interReady) {
      void preloadInterstitial();
      return;
    }
    interReady = false;
    audio.suspend();
    try {
      await mod.AdMob.showInterstitial();
    } catch {
      /* ignore */
    }
    audio.resume();
    void preloadInterstitial();
  }
  lastAdAt = Date.now();
  gamesSinceInter = 0;
}

export async function showBanner() {
  if (!native || !mod || !ready || bannerShown) return;
  const { AdMob, BannerAdSize, BannerAdPosition } = mod;
  try {
    await AdMob.showBanner({
      adId: ids().banner,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 0,
      isTesting: ADS.testing,
    });
    bannerShown = true;
  } catch (e) {
    console.warn('[ads] banner', e);
  }
}

export async function hideBanner() {
  if (!native || !mod || !bannerShown) return;
  try {
    await mod.AdMob.hideBanner();
  } catch {
    /* ignore */
  }
  bannerShown = false;
}

// ---------- browser simulation ----------
function showLoading(on: boolean) {
  let el = document.getElementById('adLoading');
  if (on && !el) {
    el = document.createElement('div');
    el.id = 'adLoading';
    el.className = 'ad-loading';
    el.textContent = t('adLoading');
    document.body.appendChild(el);
  } else if (!on && el) el.remove();
}

function mockAd(rewarded: boolean): Promise<boolean> {
  return new Promise((resolve) => {
    audio.suspend();
    const wrap = document.createElement('div');
    wrap.className = 'mock-ad';
    let n = rewarded ? 3 : 2;
    wrap.innerHTML = `<div class="mock-ad-box"><div class="mock-ad-tag">${t('noAds')}</div>
      <div class="mock-ad-title">AdMob</div>
      <div class="mock-ad-sub">${rewarded ? t('rewardIn', { n }) : ''}</div>
      <button class="btn small mock-ad-close" disabled>${t('skip')}</button></div>`;
    document.body.appendChild(wrap);
    const sub = wrap.querySelector('.mock-ad-sub') as HTMLElement;
    const btn = wrap.querySelector('.mock-ad-close') as HTMLButtonElement;
    const timer = setInterval(() => {
      n--;
      if (rewarded) sub.textContent = n > 0 ? t('rewardIn', { n }) : '✓';
      if (n <= 0) {
        clearInterval(timer);
        btn.disabled = false;
      }
    }, 1000);
    btn.onclick = () => {
      wrap.remove();
      audio.resume();
      lastAdAt = Date.now();
      gamesSinceInter = 0;
      resolve(true);
    };
  });
}
