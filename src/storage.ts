import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import type { ColorId } from './colors';
import type { Lang } from './i18n';

export type PackId = 'classic' | 'kitty' | 'bunny' | 'party' | 'cool' | 'crown';
export type ThemeId = 'studio' | 'night' | 'mint' | 'sunset';

export interface SaveData {
  v: 1;
  coins: number;
  best: number;
  gamesPlayed: number;
  totalOrders: number;
  discovered: ColorId[];
  packs: PackId[];
  themes: ThemeId[];
  pack: PackId;
  theme: ThemeId;
  adProgress: Record<string, number>;
  inv: { water: number; rainbow: number; pick: number };
  daily: { date: string; best: number; played: number };
  streak: { last: string; count: number };
  settings: {
    music: boolean;
    sfx: boolean;
    haptics: boolean;
    lang: Lang | null;
    colorblind: boolean;
  };
  tutorialDone: boolean;
  welcomeGiven: boolean;
  /** Year of birth from the neutral age screen; 0 = not asked yet. Drives child-safe ad settings. */
  birthYear: number;
  /** coach tips already shown once */
  tips: string[];
}

const KEY = 'goomix.save.v1';

export function defaultSave(): SaveData {
  return {
    v: 1,
    coins: 0,
    best: 0,
    gamesPlayed: 0,
    totalOrders: 0,
    discovered: ['R', 'Y', 'B'],
    packs: ['classic'],
    themes: ['studio'],
    pack: 'classic',
    theme: 'studio',
    adProgress: {},
    inv: { water: 1, rainbow: 1, pick: 1 },
    daily: { date: '', best: 0, played: 0 },
    streak: { last: '', count: 0 },
    settings: {
      music: true,
      sfx: true,
      haptics: true,
      lang: null,
      colorblind: false,
    },
    tutorialDone: false,
    welcomeGiven: false,
    birthYear: 0,
    tips: [],
  };
}

function merge(base: SaveData, raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<SaveData>;
  return {
    ...base,
    ...r,
    inv: { ...base.inv, ...(r.inv ?? {}) },
    daily: { ...base.daily, ...(r.daily ?? {}) },
    streak: { ...base.streak, ...(r.streak ?? {}) },
    settings: { ...base.settings, ...(r.settings ?? {}) },
    adProgress: { ...(r.adProgress ?? {}) },
  } as SaveData;
}

export let save: SaveData = defaultSave();

export async function loadSave(): Promise<SaveData> {
  let text: string | null = null;
  try {
    if (Capacitor.isNativePlatform()) {
      text = (await Preferences.get({ key: KEY })).value;
    }
    if (!text) text = localStorage.getItem(KEY);
  } catch {
    text = null;
  }
  try {
    save = merge(defaultSave(), text ? JSON.parse(text) : null);
  } catch {
    save = defaultSave();
  }
  // settings of the removed creator mode
  for (const k of ['creator', 'autoplay', 'hideUi']) delete (save.settings as Record<string, unknown>)[k];
  await loadRuns();
  return save;
}

// ---------- the run in progress (one slot per mode), so the game continues where the player left it ----------
const RUN_KEY = 'goomix.run.v1';
let runs: Record<string, unknown> = {};

async function loadRuns() {
  let text: string | null = null;
  try {
    if (Capacitor.isNativePlatform()) text = (await Preferences.get({ key: RUN_KEY })).value;
    if (!text) text = localStorage.getItem(RUN_KEY);
    const r = text ? JSON.parse(text) : null;
    runs = r && typeof r === 'object' ? r : {};
  } catch {
    runs = {};
  }
}

export function getRun(mode: string): unknown {
  return runs[mode] ?? null;
}

export function setRun(mode: string, snap: unknown) {
  if (snap) runs[mode] = snap;
  else if (mode in runs) delete runs[mode];
  else return;
  if (!persistEnabled) return;
  const text = JSON.stringify(runs);
  try {
    localStorage.setItem(RUN_KEY, text);
  } catch {
    /* storage full / private mode */
  }
  if (Capacitor.isNativePlatform()) void Preferences.set({ key: RUN_KEY, value: text });
}

let persistEnabled = true;
/** Screenshot / test mode: never write the player's save. */
export function disablePersist() {
  persistEnabled = false;
  runs = {};
}

let pending: number | null = null;
export function persist() {
  if (pending !== null) return;
  pending = window.setTimeout(() => {
    pending = null;
    flush();
  }, 250);
}

export function flush() {
  if (!persistEnabled) return;
  const text = JSON.stringify(save);
  try {
    localStorage.setItem(KEY, text);
  } catch {
    /* storage full / private mode */
  }
  if (Capacitor.isNativePlatform()) void Preferences.set({ key: KEY, value: text });
}
