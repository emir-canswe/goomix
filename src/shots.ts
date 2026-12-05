// Deterministic scenes for store screenshots & visual QA.
// Open e.g. http://localhost:5173/?shot=game&lang=en  (only loaded when ?shot= is present)
import { ORDER_SLOTS, type Game, type RunResult } from './game';
import type { UI } from './ui';
import type { Renderer } from './render';
import { makeBlob } from './physics';
import { COLORS, ALL_COLORS, type ColorId, type RYB } from './colors';
import { save, type PackId, type ThemeId } from './storage';
import { setLang, t, colorName, type Lang } from './i18n';

export interface ShotCtx {
  game: Game;
  ui: UI;
  renderer: Renderer;
  startGame(mode: 'endless' | 'daily'): void;
  goHome(): void;
}

const RYB_OF: Record<ColorId, RYB> = Object.fromEntries(ALL_COLORS.map((c) => [c, COLORS[c].ryb])) as Record<ColorId, RYB>;

function counts(c: ColorId, v: number): RYB {
  const base = RYB_OF[c];
  const s = base[0] + base[1] + base[2];
  const k = Math.max(1, Math.round(v / s));
  return [base[0] * k, base[1] * k, base[2] * k];
}

function place(game: Game, list: Array<[ColorId, number, number, number]>) {
  for (const [c, v, x, y] of list) {
    const b = makeBlob(x, y, counts(c, v));
    b.age = 3;
    b.sinceMerge = 3;
    game.world.add(b);
  }
}

/** Physics only: no merging, mixing or order completion, so the staged board stays as designed. */
function settle(game: Game, seconds: number) {
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i++) game.world.step(1 / 60);
}

/** x where a drop would land on a blob of colour `cls` (as centred on it as possible). */
function aimAt(game: Game, cls: ColorId, fallback = 360) {
  let aim = fallback;
  let bestD = Infinity;
  for (let x = 110; x <= 610; x += 4) {
    const hit = game.landing(x).blob;
    if (hit?.cls !== cls) continue;
    const d = Math.abs(x - hit.x);
    if (d < bestD) {
      bestD = d;
      aim = x;
    }
  }
  return aim;
}

function setOrders(game: Game, list: Array<[ColorId, number]>) {
  game.orders.forEach((o, i) => {
    if (!list[i]) return;
    o.cls = list[i][0];
    o.need = list[i][1];
    o.finished = false;
    o.appear = 1;
    o.done = 0;
  });
}

const BOARD: Array<[ColorId, number, number, number]> = [
  ['G', 5, 160, 1040],
  ['B', 3, 300, 1050],
  ['RP', 3, 420, 1050],
  ['YO', 4, 560, 1040],
  ['P', 2, 130, 930],
  ['Y', 3, 250, 930],
  ['BG', 3, 380, 930],
  ['RO', 3, 500, 930],
  ['O', 2, 600, 920],
  ['B', 1, 200, 820],
  ['YG', 2, 330, 820],
  ['R', 1, 540, 820],
];

export async function runShot(kind: string, p: URLSearchParams, c: ShotCtx) {
  const { game, ui } = c;
  save.tutorialDone = true;
  save.welcomeGiven = true;
  save.tips = ['orders', 'grow', 'done'];
  const lang = p.get('lang') as Lang | null;
  if (lang) {
    save.settings.lang = lang;
    setLang(lang);
    ui.refreshTexts();
  }
  const theme = p.get('theme') as ThemeId | null;
  if (theme) save.theme = theme;
  document.body.dataset.theme = save.theme;
  const pack = p.get('pack') as PackId | null;
  if (pack) save.pack = pack;
  save.settings.music = false;
  save.coins = Number(p.get('coins') ?? 1250);
  save.best = Number(p.get('best') ?? 4860);
  save.streak = { last: '', count: 6 };
  save.discovered = p.get('allcolors') === '0' ? ['R', 'Y', 'B', 'O', 'G', 'P', 'BG'] : [...ALL_COLORS];
  save.packs = ['classic', 'kitty', 'bunny', 'party'];
  ui.refreshTexts();

  const board = () => {
    game.world.clear();
    game.fx.clear();
    place(game, BOARD);
    settle(game, 3);
    game.levelBanner = 0;
    game.fx.clear();
    game.level = 3;
  };

  if (kind === 'home') {
    c.goHome();
    game.autoplay = false;
    board();
    game.dropX = game.aimX = 300;
    game.frozen = true;
    return;
  }

  c.startGame('endless');
  game.autoplay = false;

  if (kind === 'record') {
    // promo video: a few blobs, a yellow drop aimed at a red one; tools/make-video.mjs then
    // drives the game frame by frame (release, autoplay) while game.frozen keeps the live loop out
    save.settings.creator = true;
    save.settings.hideUi = true;
    save.settings.sfx = false;
    save.discovered = ['R', 'Y', 'B'];
    game.world.clear();
    game.fx.clear();
    place(game, BOARD);
    settle(game, 3);
    game.levelBanner = 0;
    game.score = game.shownScore = 0;
    game.current = { color: 'Y', kind: 'paint' };
    game.next = { color: 'B', kind: 'paint' };
    game.dropX = game.aimX = aimAt(game, 'R');
    game.cooldown = 0;
    // orders are hidden in this clean view: make them unreachable so blobs stay and the jar fills up
    for (const o of game.orders) o.need = 99;
    game.frozen = true;
    return;
  }

  game.level = 3;
  board();
  game.score = game.shownScore = Number(p.get('score') ?? 2480);
  game.coins = 38;
  game.current = { color: 'Y', kind: 'paint' };
  game.next = { color: 'B', kind: 'paint' };
  setOrders(game, kind === 'orders' ? [['G', 8], ['P', 3], ['R', 2]] : [['G', 8], ['P', 3], ['BG', 4]]);
  for (const o of game.orders) {
    o.best = Math.max(0, ...game.world.blobs.filter((b) => b.cls === o.cls).map((b) => b.v));
  }
  ui.updateHud(true);
  ui.updateSub();

  // aim the dropper where the drop would land on a blob it mixes with, so the mix preview shows
  // (yellow on red = orange; at night blue on yellow = green)
  if (kind === 'night') {
    game.current = { color: 'B', kind: 'paint' };
    game.next = { color: 'R', kind: 'paint' };
  }
  const aim = aimAt(game, kind === 'night' ? 'Y' : 'R');
  game.dropX = game.aimX = aim;
  game.cooldown = 0;

  if (kind === 'orders') {
    // how orders work: a red drop aimed at the red blob is about to finish the red order (1/2),
    // and a coach bubble explains the card
    game.current = { color: 'R', kind: 'paint' };
    game.next = { color: 'Y', kind: 'paint' };
    const o = game.orders.find((x) => x.cls === 'R') ?? game.orders[2];
    o.pulse = 1;
    game.frozen = true;
    save.tips = save.tips.filter((id) => id !== 'grow');
    const slot = ORDER_SLOTS[o.slot];
    const pt = c.renderer.toScreen(slot.x, slot.y + 64);
    ui.coach('grow', t('tipGrow', { have: o.best, need: o.need }), pt.x, pt.y);
    return;
  }

  if (kind === 'game' || kind === 'newcolor' || kind === 'combo' || kind === 'night') {
    const ob = game.world.blobs.find((b) => b.cls === 'G') ?? game.world.blobs[0];
    ob.happy = 1;
    // the "just mixed" effect goes on a mixed blob far from the aim line so texts don't overlap the preview chip
    const FROM: Partial<Record<ColorId, ColorId>> = { RO: 'R', YO: 'Y', YG: 'Y', BG: 'B', RP: 'R' };
    const mixB = game.world.blobs
      .filter((b) => FROM[b.cls] && Math.abs(b.x - aim) > 140)
      .sort((a, b) => a.y - b.y)[0] ?? game.world.blobs[1];
    const mc = COLORS[mixB.cls];
    mixB.mixT = 0.55;
    mixB.mixFrom = FROM[mixB.cls] ?? mixB.cls;
    game.fx.splash(mixB.x, mixB.y - 10, mc.hex, 14, 0.8);
    game.fx.sparks(mixB.x, mixB.y, mc.light, 10, 0.8);
    game.fx.ring(mixB.x, mixB.y, mc.hex, mixB.r * 1.5);
    game.fx.popup(mixB.x, mixB.y - mixB.r - 10, `${colorName(mixB.cls)} +36`, mc.dark, 30);
    game.fx.popup(mixB.x, mixB.y - mixB.r - 70, t('combo', { n: 4 }), '#ff3d9a', 42, true);
    if (kind === 'newcolor') {
      game.fx.popup(360, 560, t('newColor'), COLORS.BG.hex, 56, true, 1.8);
      game.fx.popup(360, 625, colorName('BG'), COLORS.BG.dark, 40, true, 1.8);
      game.fx.confetti(360, 700, 70, [COLORS.BG.hex, COLORS.BG.light, '#ffffff', '#ffd23a', '#ff4fa0']);
    }
    // advance effects a little so particles are mid-air
    for (let i = 0; i < 9; i++) game.fx.update(1 / 60);
    for (const pp of game.fx.pops) pp.life = 0.25;
    game.frozen = true;
    return;
  }

  if (kind === 'gameover') {
    game.frozen = true;
    const r: RunResult = {
      mode: 'endless', score: 5320, best: 5320, newBest: true, orders: 21, maxCombo: 7,
      colors: ['O', 'G', 'P', 'BG', 'RP'], coins: 64, level: 6, dailyNo: 12, canRevive: true, stars: 3,
    };
    game.state = 'over';
    ui.openGameOver(r);
    return;
  }

  game.frozen = true;
  if (kind === 'book') ui.openBook();
  else if (kind === 'shop') ui.openShop('packs');
  else if (kind === 'themes') ui.openShop('themes');
  else if (kind === 'tutorial') ui.openTutorial();
  else if (kind === 'settings') ui.openSettings();
}
