import {
  JAR, DROPPER_Y, UNIT_R, JUMBO_SIZE, MAX_V, DANGER_TIME, DROP_COOLDOWN, MERGE_DELAY,
  COMBO_WINDOW, DAILY_DROPS, ORDERS_PER_LEVEL, radiusFor,
} from './config';
import {
  COLORS, PRIMARIES, SECONDARIES, TERTIARIES, classify, primaryCounts,
  type ColorId, type RYB,
} from './colors';
import { World, makeBlob, setCounts, poke, type Blob, type BlobKind } from './physics';
import { Fx } from './fx';
import { Rng, seedFromString, todayKey, dayNumber } from './rng';
import { audio } from './audio';
import { t, colorName } from './i18n';
import { save, persist } from './storage';

export type Mode = 'endless' | 'daily';
export type State = 'ready' | 'playing' | 'paused' | 'over';
export type Power = 'water' | 'rainbow' | 'pick';
export type Haptic = 'light' | 'medium' | 'heavy' | 'success' | 'warning';

export interface DropSpec {
  color: ColorId;
  kind: BlobKind;
}

export interface Order {
  id: number;
  cls: ColorId;
  need: number;
  slot: number;
  appear: number;
  done: number;
  finished: boolean;
  best: number;
  pulse: number;
}

export interface RunResult {
  mode: Mode;
  score: number;
  best: number;
  newBest: boolean;
  orders: number;
  maxCombo: number;
  colors: ColorId[];
  coins: number;
  level: number;
  dailyNo: number;
  canRevive: boolean;
  stars: number;
}

export interface GameEvents {
  onScore?(score: number): void;
  onLevel?(level: number): void;
  onOver?(r: RunResult): void;
  onHaptic?(kind: Haptic): void;
  onDrops?(left: number): void;
  onCoins?(coins: number): void;
  onFirstMerge?(): void;
  onOrderProgress?(o: Order): void;
  onOrderDone?(o: Order): void;
  /** the run just ended (before the game-over screen) */
  onEnd?(): void;
}

/** Everything needed to continue a run after the app was closed. */
export interface RunSnapshot {
  v: 1;
  mode: Mode;
  day: string;
  rng: number;
  runTime: number;
  score: number;
  maxCombo: number;
  level: number;
  ordersDone: number;
  levelOrders: number;
  drops: number;
  dropsLeft: number;
  coins: number;
  colorsMade: ColorId[];
  reviveUsed: boolean;
  scoreCoinsPaid: number;
  hasMerged: boolean;
  bag: ColorId[];
  current: DropSpec;
  next: DropSpec;
  aimX: number;
  orderId: number;
  orders: { id: number; cls: ColorId; need: number; slot: number; finished: boolean; done: number; best: number }[];
  blobs: { x: number; y: number; vx: number; vy: number; c: RYB; kind: BlobKind; fresh: boolean }[];
}

const isNum = (n: unknown) => typeof n === 'number' && Number.isFinite(n);
const isColor = (c: unknown) => typeof c === 'string' && c in COLORS;
const isSpec = (d: unknown) => {
  const x = d as DropSpec | null;
  return !!x && isColor(x.color) && (x.kind === 'paint' || x.kind === 'water' || x.kind === 'rainbow');
};

/** A stored run, if it is still valid (daily runs only on the same day). */
export function asSnapshot(raw: unknown): RunSnapshot | null {
  const r = raw as RunSnapshot | null;
  if (!r || typeof r !== 'object' || r.v !== 1) return null;
  if (r.mode !== 'endless' && r.mode !== 'daily') return null;
  if (r.mode === 'daily' && r.day !== todayKey()) return null;
  const nums = [r.rng, r.score, r.level, r.dropsLeft, r.coins, r.aimX, r.orderId];
  if (!nums.every(isNum) || !isSpec(r.current) || !isSpec(r.next)) return null;
  if (!Array.isArray(r.orders) || r.orders.length !== 3 || !r.orders.every((o) => isColor(o?.cls) && isNum(o.need) && isNum(o.slot))) return null;
  if (!Array.isArray(r.blobs) || !r.blobs.every((b) => isNum(b?.x) && isNum(b.y) && Array.isArray(b.c) && b.c.length === 3 && b.c.every(isNum))) return null;
  if (!Array.isArray(r.bag) || !Array.isArray(r.colorsMade)) return null;
  return r;
}

export const ORDER_SLOTS = [
  { x: 128, y: 176 },
  { x: 360, y: 176 },
  { x: 592, y: 176 },
];

/** Orange, green, tangerine... (not primaries, not mud) */
export function isMixed(cls: ColorId) {
  return COLORS[cls].tier >= 2 && cls !== 'N';
}

export function isFull(b: Blob) {
  return !isMixed(b.cls) && b.v >= MAX_V;
}

export const DAILY_STARS = [2400, 3400, 4400];

export class Game {
  world = new World();
  fx = new Fx();
  ev: GameEvents = {};
  mode: Mode = 'endless';
  state: State = 'ready';
  rng = new Rng(1);
  time = 0;
  runTime = 0;

  score = 0;
  shownScore = 0;
  combo = 0;
  comboTimer = 0;
  maxCombo = 0;
  level = 1;
  ordersDone = 0;
  levelOrders = 0;
  drops = 0;
  dropsLeft = DAILY_DROPS;
  coins = 0;
  colorsMade = new Set<ColorId>();
  reviveUsed = false;
  private scoreCoinsPaid = 0;
  endTimer = 0;
  dailyNo = 0;

  current: DropSpec = { color: 'R', kind: 'paint' };
  next: DropSpec = { color: 'Y', kind: 'paint' };
  private bag: ColorId[] = [];
  aimX = 360;
  dropX = 360;
  aiming = false;
  cooldown = 0;
  dropperPop = 0;

  orders: Order[] = [];
  private orderId = 1;
  danger = 0;
  overT = 0;
  slowmo = 0;
  hasMerged = false;
  /** promo video recording only: AI plays the game */
  autoplay = false;
  /** promo video recording only: hide orders, HUD and color hints */
  hideUi = false;
  demo = false;
  /** screenshot mode: stop time completely */
  frozen = false;
  private aiTimer = 0;
  levelBanner = 0;

  start(mode: Mode) {
    this.mode = mode;
    this.state = 'playing';
    this.world.clear();
    this.world.timeScale = 1;
    this.fx.clear();
    const seed = mode === 'daily' ? seedFromString('goomix-daily-' + todayKey()) : (Math.random() * 2 ** 32) >>> 0;
    this.rng = new Rng(seed);
    this.dailyNo = dayNumber();
    this.time = 0;
    this.runTime = 0;
    this.score = 0;
    this.shownScore = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.level = 1;
    this.ordersDone = 0;
    this.levelOrders = 0;
    this.drops = 0;
    this.dropsLeft = DAILY_DROPS;
    this.coins = 0;
    this.colorsMade.clear();
    this.reviveUsed = false;
    this.scoreCoinsPaid = 0;
    this.endTimer = 0;
    this.bag = [];
    this.current = { color: this.drawColor(), kind: 'paint' };
    this.next = { color: this.drawColor(), kind: 'paint' };
    this.aimX = this.dropX = 360;
    this.cooldown = 0.3;
    this.danger = 0;
    this.overT = 0;
    this.slowmo = 0;
    this.levelBanner = 0;
    this.orders = [];
    for (let i = 0; i < 3; i++) this.orders.push(this.makeOrder(i));
    this.ev.onScore?.(0);
    this.ev.onDrops?.(this.dropsLeft);
  }

  /** The run in progress, or null when there is nothing worth continuing. */
  snapshot(): RunSnapshot | null {
    if (this.demo || (this.state !== 'playing' && this.state !== 'paused')) return null;
    if (this.drops === 0 && this.world.blobs.length === 0) return null;
    const r2 = (n: number) => Math.round(n * 100) / 100;
    return {
      v: 1,
      mode: this.mode,
      day: todayKey(),
      rng: this.rng.state,
      runTime: r2(this.runTime),
      score: this.score,
      maxCombo: this.maxCombo,
      level: this.level,
      ordersDone: this.ordersDone,
      levelOrders: this.levelOrders,
      drops: this.drops,
      dropsLeft: this.dropsLeft,
      coins: this.coins,
      colorsMade: [...this.colorsMade],
      reviveUsed: this.reviveUsed,
      scoreCoinsPaid: this.scoreCoinsPaid,
      hasMerged: this.hasMerged,
      bag: [...this.bag],
      current: { ...this.current },
      next: { ...this.next },
      aimX: r2(this.aimX),
      orderId: this.orderId,
      orders: this.orders.map((o) => ({ id: o.id, cls: o.cls, need: o.need, slot: o.slot, finished: o.finished, done: r2(o.done), best: o.best })),
      blobs: this.world.blobs
        .filter((b) => !b.dead)
        .map((b) => ({ x: r2(b.x), y: r2(b.y), vx: r2(b.vx), vy: r2(b.vy), c: [...b.c] as RYB, kind: b.kind, fresh: b.fresh })),
    };
  }

  /** Continue a run saved with snapshot(). */
  restore(s: RunSnapshot) {
    this.start(s.mode);
    this.rng.state = s.rng;
    this.runTime = s.runTime || 0;
    this.score = this.shownScore = s.score;
    this.maxCombo = s.maxCombo || 0;
    this.level = s.level;
    this.ordersDone = s.ordersDone || 0;
    this.levelOrders = s.levelOrders || 0;
    this.drops = s.drops || 0;
    this.dropsLeft = s.dropsLeft;
    this.coins = s.coins;
    this.colorsMade = new Set(s.colorsMade.filter(isColor));
    this.reviveUsed = !!s.reviveUsed;
    this.scoreCoinsPaid = s.scoreCoinsPaid || 0;
    this.hasMerged = !!s.hasMerged;
    this.bag = s.bag.filter(isColor);
    this.current = { ...s.current };
    this.next = { ...s.next };
    this.aimX = this.dropX = s.aimX;
    this.orderId = s.orderId;
    this.orders = s.orders.map((o) => ({
      id: o.id, cls: o.cls, need: o.need, slot: o.slot, finished: !!o.finished,
      done: o.done || 0, best: o.best || 0, appear: 1, pulse: 0,
    }));
    for (const d of s.blobs) {
      const paint = d.kind === 'paint';
      const b = makeBlob(d.x, d.y, paint ? ([...d.c] as RYB) : [1, 0, 0], d.kind);
      if (!paint) {
        b.c = [0, 0, 0];
        b.v = 1;
        b.tr = b.r = radiusFor(1) * 0.9;
      }
      b.vx = d.vx || 0;
      b.vy = d.vy || 0;
      b.fresh = !!d.fresh;
      b.age = 1;
      this.world.add(b);
    }
    this.cooldown = 0.5;
    this.ev.onScore?.(this.score);
    this.ev.onDrops?.(this.dropsLeft);
  }

  /** from level 6 on, an occasional mud drop keeps long runs exciting */
  private mudChance() {
    if (this.level < 6) return false;
    return this.rng.next() < Math.min(0.12, 0.035 + (this.level - 6) * 0.012);
  }

  private drawColor(): ColorId {
    if (this.bag.length === 0) {
      const b: ColorId[] = ['R', 'Y', 'B', 'R', 'Y', 'B'];
      for (let i = b.length - 1; i > 0; i--) {
        const j = this.rng.int(i + 1);
        [b[i], b[j]] = [b[j], b[i]];
      }
      this.bag = b;
    }
    return this.bag.pop()!;
  }

  private makeOrder(slot: number): Order {
    const L = this.level;
    const taken = new Set(this.orders.filter((o) => !o.finished).map((o) => o.cls));
    let cls: ColorId = 'O';
    let need = 2;
    for (let tries = 0; tries < 30; tries++) {
      const roll = this.rng.next();
      if (L >= 5 && roll < 0.1) {
        cls = 'N';
        need = 3 + this.rng.int(2);
      } else if (L >= 3 && roll < 0.42) {
        cls = this.rng.pick(TERTIARIES);
        need = 3 + (L >= 6 ? this.rng.int(2) : 0);
      } else if (roll < 0.78) {
        cls = this.rng.pick(SECONDARIES);
        need = 2 + this.rng.int(L >= 2 ? 2 : 1) + (L >= 5 ? 1 : 0);
      } else {
        cls = this.rng.pick(PRIMARIES);
        need = 3 + this.rng.int(2) + Math.min(2, Math.floor(L / 3));
      }
      if (!taken.has(cls)) break;
    }
    return { id: this.orderId++, cls, need, slot, appear: 0, done: 0, finished: false, best: 0, pulse: 0 };
  }

  // ---------- input ----------
  setAim(x: number) {
    const r = UNIT_R;
    this.aimX = Math.max(JAR.left + r + 2, Math.min(JAR.right - r - 2, x));
  }

  canDrop() {
    return this.state === 'playing' && this.cooldown <= 0 && !(this.mode === 'daily' && this.dropsLeft <= 0);
  }

  release() {
    if (!this.canDrop()) return false;
    const spec = this.current;
    const c: RYB = spec.kind === 'paint' ? primaryCounts(spec.color) : [0, 0, 0];
    const b = makeBlob(this.dropX, DROPPER_Y, spec.kind === 'paint' ? c : [1, 0, 0], spec.kind);
    if (spec.kind !== 'paint') {
      b.c = [0, 0, 0];
      b.v = 1;
      b.tr = b.r = radiusFor(1) * 0.9;
    }
    b.fresh = true;
    b.vy = 260;
    b.sq = -0.12;
    this.world.add(b);
    this.drops++;
    if (this.mode === 'daily') {
      this.dropsLeft--;
      this.ev.onDrops?.(this.dropsLeft);
    }
    this.current = this.next;
    this.next = { color: this.mudChance() ? 'N' : this.drawColor(), kind: 'paint' };
    this.cooldown = DROP_COOLDOWN;
    this.dropperPop = 1;
    audio.drop();
    this.ev.onHaptic?.('light');
    return true;
  }

  usePower(p: Power, pickColor?: ColorId) {
    if (p === 'water' || p === 'rainbow') {
      this.current = { color: this.current.color, kind: p };
      if (p === 'rainbow') audio.rainbow();
      else audio.water();
    } else if (p === 'pick' && pickColor) {
      this.current = { color: pickColor, kind: 'paint' };
      audio.click();
    }
    this.dropperPop = 1;
  }

  // ---------- simulation ----------
  update(dt: number) {
    if (this.frozen) return;
    this.time += dt;
    this.fx.update(dt);
    if (this.state === 'paused') return;
    if (this.state === 'over') {
      this.overT += dt;
      this.world.timeScale = Math.max(0, 0.25 - this.overT * 0.4);
      if (this.world.timeScale > 0) this.world.step(dt);
      this.updateBlobsVisual(dt);
      return;
    }
    if (this.state !== 'playing') {
      this.updateBlobsVisual(dt);
      return;
    }
    this.runTime += dt;
    this.cooldown -= dt;
    this.dropperPop = Math.max(0, this.dropperPop - dt * 4);
    this.levelBanner = Math.max(0, this.levelBanner - dt);
    this.dropX += (this.aimX - this.dropX) * Math.min(1, dt * 20);

    if (this.autoplay) this.runAi(dt);

    let sdt = dt;
    if (this.slowmo > 0) {
      this.slowmo -= dt;
      sdt = dt * 0.35;
    }
    this.world.step(sdt);
    this.handleContacts();
    this.handleMerges();
    this.world.removeDead();
    this.handleOrders(dt);
    this.handleJumbo();
    this.world.removeDead();
    this.updateBlobsVisual(dt);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    audio.intensity = Math.min(1, this.combo / 6 + this.danger / DANGER_TIME);

    // overflow check
    let over = false;
    for (const b of this.world.blobs) {
      if (!b.fresh && b.age > 0.9 && Math.abs(b.vy) < 160 && b.y - b.r * 0.35 < JAR.top) {
        over = true;
        break;
      }
    }
    if (over) {
      this.danger += dt;
      audio.danger();
      if (Math.floor(this.danger * 2) !== Math.floor((this.danger - dt) * 2)) this.ev.onHaptic?.('warning');
      if (this.danger >= DANGER_TIME) this.gameOver();
    } else {
      this.danger = Math.max(0, this.danger - dt * 2.5);
    }

    if (this.mode === 'daily' && this.dropsLeft <= 0) {
      const busy = this.world.blobs.some((b) => b.fresh) || this.fx.flyers.length > 0;
      if (!busy) {
        this.endTimer += dt;
        if (this.endTimer > 1.6) this.gameOver();
      }
    }
    if (this.shownScore < this.score) {
      this.shownScore = Math.min(this.score, this.shownScore + Math.max(1, (this.score - this.shownScore) * dt * 10));
    }
  }

  private updateBlobsVisual(dt: number) {
    for (const b of this.world.blobs) {
      b.age += dt;
      b.sinceMerge += dt;
      b.r += (b.tr - b.r) * Math.min(1, dt * 14);
      // squash spring
      b.sqv += (-b.sq * 260 - b.sqv * 11) * dt;
      b.sq += b.sqv * dt;
      b.w3v += (-b.w3 * 380 - b.w3v * 9) * dt;
      b.w3 += b.w3v * dt;
      b.w3p += b.spin * dt * 4;
      if (b.fresh) b.sq = Math.max(-0.18, Math.min(0.18, -Math.abs(b.vy) / 6000));
      b.mixT = Math.max(0, b.mixT - dt * 1.4);
      b.happy = Math.max(0, b.happy - dt);
      b.nextBlink -= dt;
      if (b.nextBlink <= 0) {
        b.blink = 1;
        b.nextBlink = 2 + Math.random() * 4;
      }
      b.blink = Math.max(0, b.blink - dt * 7);
    }
  }

  private bump(points: number, x: number, y: number, color: string, label?: string) {
    const mult = 1 + Math.min(1.5, Math.max(0, this.combo - 1) * 0.15);
    const p = Math.round(points * mult);
    this.score += p;
    this.ev.onScore?.(this.score);
    this.fx.popup(x, y - 10, label ? `${label} +${p}` : `+${p}`, color, label ? 30 : 26);
    return p;
  }

  private addCombo(x: number, y: number) {
    this.combo++;
    this.comboTimer = COMBO_WINDOW;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    if (this.combo >= 3) {
      this.fx.popup(x, y - 60, t('combo', { n: this.combo }), '#ff3d9a', 34 + Math.min(20, this.combo * 2), true);
      if (this.combo >= 5) this.fx.addShake(3 + this.combo);
    }
  }

  private discover(cls: ColorId, x: number, y: number) {
    if (this.demo) return;
    if (cls !== 'R' && cls !== 'Y' && cls !== 'B') this.colorsMade.add(cls);
    if (!save.discovered.includes(cls)) {
      save.discovered.push(cls);
      this.coins += 10;
      this.ev.onCoins?.(this.coins);
      persist();
      audio.newColor();
      this.fx.popup(360, 560, t('newColor'), COLORS[cls].hex, 56, true, 1.8);
      this.fx.popup(360, 625, colorName(cls), COLORS[cls].dark, 40, true, 1.8);
      this.fx.confetti(x, y, 50, [COLORS[cls].hex, COLORS[cls].light, '#ffffff', '#ffd23a']);
      this.slowmo = 0.5;
      this.ev.onHaptic?.('success');
    }
  }

  private handleContacts() {
    const contacts = this.world.contacts;
    for (const c of contacts) {
      const f = c.fresh;
      if (f.dead || !f.fresh) continue;
      f.fresh = false;
      const o = c.other;
      if (!o || o.dead || o.fresh) {
        if (f.kind !== 'paint') {
          f.dead = true;
          this.fx.splash(f.x, f.y, f.kind === 'water' ? '#a9dcff' : '#ffd23a', 14, 0.7);
          if (f.kind === 'water') audio.water();
          continue;
        }
        poke(f, Math.min(1.2, c.speed / 900));
        audio.plop(1);
        this.fx.splash(f.x, f.y + f.r * 0.7, COLORS[f.cls].hex, 6, 0.5, 0.8);
        continue;
      }
      f.dead = true;
      if (f.kind === 'water') {
        o.dead = true;
        this.fx.splash(o.x, o.y, COLORS[o.cls].hex, 22, 1.1, 1.2);
        this.fx.splash(o.x, o.y, '#bfe6ff', 12, 1);
        this.fx.ring(o.x, o.y, '#bfe6ff', o.r * 1.4);
        audio.water();
        this.ev.onHaptic?.('medium');
        continue;
      }
      if (f.kind === 'rainbow') {
        const prev = o.v;
        let nc2: RYB = [o.c[0] * 2, o.c[1] * 2, o.c[2] * 2];
        if (!isMixed(o.cls) && prev * 2 > MAX_V) {
          const k = MAX_V / (prev * 2);
          nc2 = [Math.round(nc2[0] * k), Math.round(nc2[1] * k), Math.round(nc2[2] * k)];
        }
        setCounts(o, nc2);
        o.happy = 1.4;
        o.sinceMerge = 0;
        poke(o, 1.2);
        this.fx.sparks(o.x, o.y, '#ffffff', 18, 1);
        this.fx.confetti(o.x, o.y, 18, ['#ff3d5a', '#ffd23a', '#2fcc63', '#3b8cff', '#a65bff']);
        audio.rainbow();
        this.bump(prev * 10, o.x, o.y - o.r, '#a65bff', 'x2');
        this.ev.onHaptic?.('medium');
        continue;
      }
      // paint drop lands on another blob: mix!
      const prevCls = o.cls;
      const nc: RYB = [o.c[0] + f.c[0], o.c[1] + f.c[1], o.c[2] + f.c[2]];
      if (o.v + f.v > MAX_V && !isMixed(classify(nc))) {
        // that blob is full: the drop just sits on it
        f.dead = false;
        poke(f, 0.8);
        poke(o, 0.4);
        audio.plop(1);
        continue;
      }
      const tot = o.v + f.v;
      o.x += ((f.x - o.x) * f.v) / tot * 0.35;
      o.vy += ((f.vy * f.v) / tot) * 0.25;
      setCounts(o, nc);
      o.sinceMerge = 0;
      poke(o, Math.min(1.4, 0.5 + c.speed / 1400));
      const col = COLORS[o.cls];
      this.fx.splash(f.x, f.y, COLORS[f.cls].hex, 8, 0.6, 0.9);
      if (o.cls !== prevCls) {
        o.mixT = 1;
        o.mixFrom = prevCls === f.cls ? f.cls : prevCls;
        o.happy = o.cls === 'N' ? 0 : 1.2;
        audio.mix();
        this.fx.sparks(o.x, o.y, col.light, 10, 0.8);
        this.fx.ring(o.x, o.y, col.hex, o.r * 1.5);
        this.addCombo(o.x, o.y);
        this.bump(o.cls === 'N' ? 2 : 12 * col.tier, o.x, o.y - o.r, col.dark, colorName(o.cls));
        this.discover(o.cls, o.x, o.y);
        this.ev.onHaptic?.('medium');
      } else {
        audio.merge(o.v, 1);
        this.bump(o.v * 2, o.x, o.y - o.r, col.dark);
      }
    }
    contacts.length = 0;
  }

  private handleMerges() {
    const bl = this.world.blobs;
    const used = new Set<number>();
    for (let i = 0; i < bl.length; i++) {
      const a = bl[i];
      if (a.dead || a.fresh || a.kind !== 'paint' || used.has(a.id) || a.sinceMerge < MERGE_DELAY) continue;
      for (let j = i + 1; j < bl.length; j++) {
        const b = bl[j];
        if (b.dead || b.fresh || b.kind !== 'paint' || used.has(b.id) || b.sinceMerge < MERGE_DELAY) continue;
        if (a.cls !== b.cls) continue;
        if (!isMixed(a.cls) && a.v + b.v > MAX_V) continue;
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        if (d > a.r + b.r + 2) continue;
        this.merge(a, b);
        used.add(a.id);
        used.add(b.id);
        break;
      }
    }
  }

  private merge(a: Blob, b: Blob) {
    const keep = a.v > b.v || (a.v === b.v && a.y > b.y) ? a : b;
    const gone = keep === a ? b : a;
    const tot = a.v + b.v;
    const mx = (a.x * a.v + b.x * b.v) / tot;
    const my = (a.y * a.v + b.y * b.v) / tot;
    keep.x = keep.x * 0.4 + mx * 0.6;
    keep.y = keep.y * 0.4 + my * 0.6;
    keep.vx = (a.vx * a.v + b.vx * b.v) / tot;
    keep.vy = (a.vy * a.v + b.vy * b.v) / tot;
    const prevCls = keep.cls;
    setCounts(keep, [a.c[0] + b.c[0], a.c[1] + b.c[1], a.c[2] + b.c[2]]);
    if (keep.cls !== prevCls) {
      keep.mixT = 0.8;
      keep.mixFrom = prevCls;
    }
    keep.sinceMerge = 0;
    keep.happy = 1.1;
    poke(keep, 1.0 + Math.min(1, tot / 10));
    gone.dead = true;
    const col = COLORS[keep.cls];
    this.addCombo(keep.x, keep.y);
    audio.merge(tot, this.combo);
    this.fx.splash(mx, my, col.hex, 8 + Math.min(16, tot * 2), 0.7 + Math.min(0.6, tot / 12), 1);
    this.fx.ring(mx, my, col.light, keep.tr * 1.3);
    this.bump(tot * 4, keep.x, keep.y - keep.tr, col.dark);
    if (tot >= 6) this.fx.addShake(tot * 0.5);
    this.ev.onHaptic?.(tot >= 6 ? 'medium' : 'light');
    this.discover(keep.cls, keep.x, keep.y);
    if (!this.hasMerged) {
      this.hasMerged = true;
      this.ev.onFirstMerge?.();
    }
  }

  private handleOrders(dt: number) {
    for (const o of this.orders) {
      o.appear = Math.min(1, o.appear + dt * 3);
      o.pulse = Math.max(0, o.pulse - dt * 2);
      if (o.finished) {
        o.done += dt * 1.6;
        continue;
      }
      let best: Blob | null = null;
      let bestV = 0;
      for (const b of this.world.blobs) {
        if (b.dead || b.fresh || b.cls !== o.cls || b.kind !== 'paint') continue;
        if (b.v > bestV) {
          bestV = b.v;
          best = b;
        }
      }
      const grew = bestV > o.best;
      if (grew) o.pulse = 1;
      o.best = bestV;
      if (grew && bestV < o.need) this.ev.onOrderProgress?.(o);
      if (best && bestV >= o.need && best.sinceMerge > 0.18 && best.mixT < 0.35) this.complete(o, best);
    }
    for (let i = 0; i < this.orders.length; i++) {
      const o = this.orders[i];
      if (o.finished && o.done >= 1) this.orders[i] = this.makeOrder(o.slot);
    }
  }

  private complete(o: Order, b: Blob) {
    o.finished = true;
    o.done = 0;
    b.dead = true;
    const col = COLORS[b.cls];
    const slot = ORDER_SLOTS[o.slot];
    const tierMult = b.cls === 'N' ? 2.2 : col.tier === 1 ? 1 : col.tier === 2 ? 1.7 : 2.6;
    const pts = Math.round(o.need * 45 * tierMult + (b.v - o.need) * 20);
    this.fx.fly({
      x0: b.x, y0: b.y, x1: slot.x, y1: slot.y, r: b.r, cls: b.cls, t: 0, dur: 0.55,
      done: () => {
        this.fx.confetti(slot.x, slot.y, 26, [col.hex, col.light, '#ffffff', '#ffd23a']);
        this.fx.sparks(slot.x, slot.y, '#fff6b0', 10, 0.8);
        audio.coin();
      },
    });
    this.fx.splash(b.x, b.y, col.hex, 14, 0.9);
    audio.order();
    this.addCombo(b.x, b.y);
    this.bump(pts, b.x, b.y - b.r, col.dark);
    this.coins += 1 + Math.round(tierMult);
    this.ev.onCoins?.(this.coins);
    this.ev.onHaptic?.('success');
    this.ordersDone++;
    this.levelOrders++;
    this.ev.onOrderDone?.(o);
    if (!this.demo) save.totalOrders++;
    if (this.levelOrders >= ORDERS_PER_LEVEL) {
      this.levelOrders = 0;
      this.level++;
      this.levelBanner = 2.2;
      this.coins += 3 + this.level;
      this.ev.onCoins?.(this.coins);
      this.ev.onLevel?.(this.level);
      audio.levelUp();
      this.fx.confetti(360, 700, 60, ['#ff3d5a', '#ffd23a', '#3b8cff', '#2fcc63', '#a65bff', '#ffffff'], 1.2);
    }
  }

  private handleJumbo() {
    for (const b of this.world.blobs) {
      if (b.dead || b.fresh || b.v < JUMBO_SIZE || !isMixed(b.cls) || b.sinceMerge < 0.12) continue;
      b.dead = true;
      const col = COLORS[b.cls];
      this.fx.splash(b.x, b.y, col.hex, 46, 1.6, 1.5);
      this.fx.confetti(b.x, b.y, 40, [col.hex, col.light, '#ffffff']);
      this.fx.ring(b.x, b.y, col.hex, b.r * 2.4, 0.6);
      this.fx.ring(b.x, b.y, '#ffffff', b.r * 1.6, 0.4);
      this.fx.popup(b.x, b.y - 40, t('jumbo'), col.hex, 60, true, 1.5);
      this.fx.addShake(16);
      this.fx.flash = 0.5;
      this.fx.flashColor = col.light;
      this.slowmo = 0.45;
      this.bump(b.v * 30, b.x, b.y, col.dark);
      this.coins += 6;
      this.ev.onCoins?.(this.coins);
      audio.jumbo();
      this.ev.onHaptic?.('heavy');
    }
  }

  private gameOver() {
    if (this.state !== 'playing') return;
    this.state = 'over';
    this.overT = 0;
    this.aiming = false;
    this.ev.onEnd?.();
    if (this.demo) {
      window.setTimeout(() => {
        if (this.demo && this.state === 'over') this.start('endless');
      }, 1500);
      return;
    }
    audio.gameOver();
    this.ev.onHaptic?.('heavy');
    const isDaily = this.mode === 'daily';
    let newBest = false;
    if (isDaily) {
      const today = todayKey();
      if (save.daily.date !== today) save.daily = { date: today, best: 0, played: 0 };
      save.daily.played++;
      if (this.score > save.daily.best) {
        save.daily.best = this.score;
        newBest = true;
      }
    } else if (this.score > save.best) {
      save.best = this.score;
      newBest = this.score > 0;
    }
    const sc = Math.floor(this.score / 120);
    this.coins += sc - this.scoreCoinsPaid;
    this.scoreCoinsPaid = sc;
    if (!this.reviveUsed) save.gamesPlayed++;
    persist();
    const stars = DAILY_STARS.filter((s) => this.score >= s).length;
    const r: RunResult = {
      mode: this.mode,
      score: this.score,
      best: isDaily ? save.daily.best : save.best,
      newBest,
      orders: this.ordersDone,
      maxCombo: this.maxCombo,
      colors: [...this.colorsMade],
      coins: this.coins,
      level: this.level,
      dailyNo: this.dailyNo,
      canRevive: !isDaily && !this.reviveUsed,
      stars,
    };
    window.setTimeout(() => this.ev.onOver?.(r), 1000);
  }

  revive() {
    this.reviveUsed = true;
    const limit = JAR.top + (JAR.bottom - JAR.top) * 0.42;
    let k = 0;
    for (const b of this.world.blobs) {
      if (b.y - b.r < limit) {
        b.dead = true;
        k++;
        const col = COLORS[b.cls];
        window.setTimeout(() => {
          this.fx.splash(b.x, b.y, col.hex, 14, 1);
          audio.pop();
        }, k * 50);
      }
    }
    this.world.removeDead();
    this.world.timeScale = 1;
    this.danger = 0;
    this.state = 'playing';
    this.cooldown = 0.6;
    this.fx.flash = 0.4;
    this.fx.flashColor = '#ffffff';
  }

  /** Where would a drop released at x land, and on which blob. */
  landing(x: number, r = UNIT_R): { y: number; blob: Blob | null } {
    let bestY = JAR.bottom - r;
    let hit: Blob | null = null;
    const cxL = JAR.left + JAR.corner, cxR = JAR.right - JAR.corner, cy = JAR.bottom - JAR.corner;
    const cx = x < cxL ? cxL : x > cxR ? cxR : NaN;
    if (!Number.isNaN(cx)) {
      const R = JAR.corner - r;
      const dx = x - cx;
      if (Math.abs(dx) <= R) bestY = cy + Math.sqrt(R * R - dx * dx);
    }
    for (const b of this.world.blobs) {
      if (b.dead || b.fresh) continue;
      const dx = Math.abs(b.x - x);
      const R = b.r + r;
      if (dx >= R) continue;
      const y = b.y - Math.sqrt(R * R - dx * dx);
      if (y < bestY) {
        bestY = y;
        hit = b;
      }
    }
    return { y: bestY, blob: hit };
  }

  /** Predicted color if the current drop lands on blob b. */
  predict(b: Blob): ColorId {
    const c = primaryCounts(this.current.color);
    return classify([b.c[0] + c[0], b.c[1] + c[1], b.c[2] + c[2]]);
  }

  // ---------- autoplay (promo video recording) ----------
  private runAi(dt: number) {
    this.aiTimer -= dt;
    if (this.aiTimer > 0 || !this.canDrop()) return;
    const drop = primaryCounts(this.current.color);
    let bestX = 360;
    let bestS = -Infinity;
    for (let x = JAR.left + UNIT_R + 4; x <= JAR.right - UNIT_R - 4; x += 14) {
      const { y, blob } = this.landing(x);
      let s = y * 0.02 + Math.random() * 6;
      if (blob) {
        const nc: RYB = [blob.c[0] + drop[0], blob.c[1] + drop[1], blob.c[2] + drop[2]];
        const cls = classify(nc);
        const v = blob.v + 1;
        if (cls === 'N' && !this.orders.some((o) => o.cls === 'N' && !o.finished)) s -= 60;
        for (const o of this.orders) {
          if (o.finished || o.cls !== cls) continue;
          s += v >= o.need ? 120 : 30 + v * 6;
        }
        if (blob.v + 1 > MAX_V && !isMixed(cls)) s -= 45;
        else if (cls === blob.cls) s += isMixed(cls) ? 10 + v * 3 : 4 + v;
        else if (cls !== 'N') s += 18;
        for (const n of this.world.blobs) {
          if (n === blob || n.cls !== cls) continue;
          if (Math.hypot(n.x - blob.x, n.y - blob.y) < n.r + blob.r + 30) s += 25;
        }
      }
      if (s > bestS) {
        bestS = s;
        bestX = x;
      }
    }
    this.setAim(bestX);
    if (Math.abs(this.dropX - bestX) < 6) {
      this.release();
      this.aiTimer = 0.55 + Math.random() * 0.35;
    }
  }
}
