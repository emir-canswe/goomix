// World is a fixed 720 x 1280 design space, scaled to fit any screen.
export const WORLD_W = 720;
export const WORLD_H = 1280;

export const JAR = {
  left: 70,
  right: 650,
  top: 452,
  bottom: 1108,
  corner: 118,
};

export const DROPPER_Y = 394;
export const UNIT_R = 37;
export const R_EXP = 0.42;
export const GRAVITY = 2300;
/** mixed colors (orange, green, ...) burst into a JUMBO bonus at this size */
export const JUMBO_SIZE = 10;
/** pure primaries and mud stop growing here (they must be ordered or mixed away) */
export const MAX_V = 12;
export const DANGER_TIME = 3.2;
export const DROP_COOLDOWN = 0.42;
export const MERGE_DELAY = 0.06;
export const COMBO_WINDOW = 1.4;
export const DAILY_DROPS = 60;
export const ORDERS_PER_LEVEL = 4;

export function radiusFor(v: number): number {
  return UNIT_R * Math.pow(Math.max(1, v), R_EXP);
}

export const POWER_COST = 120;

/**
 * AdMob ids. The values below are Google's official TEST ids: safe to use while
 * developing. Replace them with your own ids from https://admob.google.com
 * before publishing (see docs/YAYINLAMA_REHBERI.md).
 */
export const ADS = {
  testing: true,
  android: {
    banner: 'ca-app-pub-3940256099942544/9214589741',
    interstitial: 'ca-app-pub-3940256099942544/1033173712',
    rewarded: 'ca-app-pub-3940256099942544/5224354917',
  },
  ios: {
    banner: 'ca-app-pub-3940256099942544/2435281174',
    interstitial: 'ca-app-pub-3940256099942544/4411468910',
    rewarded: 'ca-app-pub-3940256099942544/1712485313',
  },
  /** First interstitial only after this many finished games. */
  interstitialAfterGames: 3,
  /** Then at most one every N finished games ... */
  interstitialEveryGames: 2,
  /** ... and never more often than this (seconds). */
  interstitialMinGapSec: 100,
};

export const PRIVACY_URL = 'https://emir-canswe.github.io/GOOMIX-page/privacy/';
export const STORE_URL = 'https://play.google.com/store/apps/details?id=com.goomix.colormerge';
export const APP_VERSION = '1.0.0';
