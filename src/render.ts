import { WORLD_W, WORLD_H, JAR, DROPPER_Y, UNIT_R, DANGER_TIME } from './config';
import { COLORS, type ColorId } from './colors';
import { drawBlob, roundRect, star, type Mood } from './draw';
import type { Game, Order } from './game';
import { ORDER_SLOTS, isFull } from './game';
import { THEMES, type Theme } from './themes';
import { save } from './storage';
import { colorName, t } from './i18n';

const TAU = Math.PI * 2;
const FONT = 'Fredoka, system-ui, sans-serif';

/**
 * Small LRU of pre-rendered canvases. Outlined text (strokeText), shadows and the order cards are
 * expensive to raster every frame on mid-range phones; drawing them once and blitting is cheap.
 */
class SpriteCache {
  private map = new Map<string, HTMLCanvasElement>();
  constructor(private max = 96) {}
  get(key: string, w: number, h: number, scale: number, paint: (g: CanvasRenderingContext2D) => void) {
    const hit = this.map.get(key);
    if (hit) {
      this.map.delete(key);
      this.map.set(key, hit);
      return hit;
    }
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w * scale));
    c.height = Math.max(1, Math.ceil(h * scale));
    const g = c.getContext('2d')!;
    g.scale(scale, scale);
    paint(g);
    this.map.set(key, c);
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value!);
    return c;
  }
}

interface Sprite {
  c: HTMLCanvasElement;
  w: number;
  h: number;
}

function easeOutBack(x: number) {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

export class Renderer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  dpr = 1;
  w = 0;
  h = 0;
  scale = 1;
  offX = 0;
  offY = 0;
  private bg: HTMLCanvasElement | null = null;
  private bgKey = '';
  theme: Theme = THEMES.studio;
  /** 1 = title screen (hero scene), 0 = game; values in between cross-fade */
  homeT = 1;
  homeTarget = 1;
  homeTop = 0;
  homeBottom = 0;
  private lastT = performance.now();
  cam = { s: 1, x: 0, y: 0 };
  /** title-screen animation clock (seconds); homeClockFixed pins it for screenshots */
  homeClock = 0;
  homeClockFixed: number | null = null;
  private sprites = new SpriteCache();
  private measureCtx = document.createElement('canvas').getContext('2d')!;
  private splash: Array<{ x: number; y: number; vx: number; vy: number; r: number; c: string; life: number }> = [];
  private lastImpact = -1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
  }

  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.canvas.style.width = this.w + 'px';
    this.canvas.style.height = this.h + 'px';
    // keep the orders header (world y >= WORLD_TOP) below the DOM HUD (pause, score, level),
    // shrinking the world a little on short 16:9 screens instead of letting them overlap
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:env(safe-area-inset-top,0px);visibility:hidden';
    document.body.appendChild(probe);
    const hudB = probe.offsetHeight + 80;
    probe.remove();
    const WORLD_TOP = 66;
    this.scale = Math.min(this.w / WORLD_W, this.h / WORLD_H, (this.h - hudB) / (WORLD_H - WORLD_TOP));
    this.offX = (this.w - WORLD_W * this.scale) / 2;
    this.offY = Math.min(Math.max(hudB - WORLD_TOP * this.scale, (this.h - WORLD_H * this.scale) / 2), this.h - WORLD_H * this.scale);
    this.bgKey = '';
  }

  toWorld(cx: number, cy: number) {
    return { x: (cx - this.cam.x) / this.cam.s, y: (cy - this.cam.y) / this.cam.s };
  }

  toScreen(wx: number, wy: number) {
    return { x: wx * this.cam.s + this.cam.x, y: wy * this.cam.s + this.cam.y };
  }

  setHome(on: boolean, instant = false) {
    this.homeTarget = on ? 1 : 0;
    if (instant) this.homeT = this.homeTarget;
  }

  setHomeRegion(top: number, bottom: number) {
    this.homeTop = top;
    this.homeBottom = bottom;
  }

  private updateCamera() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastT) / 1000);
    this.lastT = now;
    this.homeT += (this.homeTarget - this.homeT) * Math.min(1, dt * 6);
    if (Math.abs(this.homeTarget - this.homeT) < 0.002) this.homeT = this.homeTarget;
    if (this.homeT > 0) this.homeClock = this.homeClockFixed ?? this.homeClock + dt;
    this.cam = { s: this.scale, x: this.offX, y: this.offY };
    this.updateSplash(dt);
  }

  private buildBg() {
    const key = `${this.theme.id}:${this.w}x${this.h}:${this.dpr}`;
    if (this.bgKey === key && this.bg) return;
    this.bgKey = key;
    const c = this.bg ?? document.createElement('canvas');
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    const g = c.getContext('2d')!;
    const W = c.width, H = c.height;
    const th = this.theme;
    const grad = g.createLinearGradient(0, 0, W * 0.3, H);
    th.bg.forEach((col, i) => grad.addColorStop(i / (th.bg.length - 1), col));
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    // soft bokeh paint clouds
    const rnd = mulberry(7);
    for (let i = 0; i < 9; i++) {
      const x = rnd() * W, y = rnd() * H, r = (0.18 + rnd() * 0.3) * Math.max(W, H);
      const col = th.bokeh[i % th.bokeh.length];
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, col + (th.glow ? '40' : '55'));
      rg.addColorStop(1, col + '00');
      g.fillStyle = rg;
      g.fillRect(0, 0, W, H);
    }
    // polka dots
    const step = 34 * this.dpr;
    g.fillStyle = th.dots;
    for (let y = 0; y < H + step; y += step) {
      for (let x = (Math.floor(y / step) % 2) * step * 0.5; x < W + step; x += step) {
        g.beginPath();
        g.arc(x, y, 2.4 * this.dpr, 0, TAU);
        g.fill();
      }
    }
    this.bg = c;
  }

  draw(game: Game, opts: { showDropper: boolean; hideUi: boolean }) {
    const ctx = this.ctx;
    this.theme = THEMES[save.theme] ?? THEMES.studio;
    this.buildBg();
    this.updateCamera();
    if (this.homeT >= 0.999) {
      this.drawHome(1);
      return;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.bg!, 0, 0);
    const time = game.time;
    const fx = game.fx;

    // floating background blobs
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    for (let i = 0; i < 6; i++) {
      const x = ((i * 173 + time * (8 + i * 3)) % (this.w + 200)) - 100;
      const y = this.h * (0.15 + ((i * 0.37) % 0.8)) + Math.sin(time * 0.6 + i) * 20;
      const r = 26 + (i % 3) * 18;
      ctx.globalAlpha = this.theme.glow ? 0.16 : 0.22;
      ctx.fillStyle = this.theme.bokeh[i % this.theme.bokeh.length];
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const sx = fx.shake ? (Math.random() - 0.5) * fx.shake : 0;
    const sy = fx.shake ? (Math.random() - 0.5) * fx.shake : 0;
    const k = this.cam.s * this.dpr;
    ctx.setTransform(k, 0, 0, k, (this.cam.x + sx) * this.dpr, (this.cam.y + sy) * this.dpr);

    if (!opts.hideUi) this.drawOrders(game);
    this.drawJarBack(game);

    const dangerLvl = game.danger / DANGER_TIME;
    this.drawDangerLine(time, dangerLvl);

    // promo video mode (hideUi) hides the "= Orange" preview so "guess the color" videos don't spoil the answer
    if (opts.showDropper && game.state === 'playing') this.drawGuide(game, !opts.hideUi);

    const lookTo = { x: game.dropX, y: DROPPER_Y };
    const pack = save.pack;
    const cb = save.settings.colorblind;
    for (const b of game.world.blobs) {
      let mood: Mood = 'idle';
      if (b.fresh) mood = 'wow';
      else if (b.cls === 'N') mood = 'sad';
      else if (b.happy > 0) mood = 'happy';
      else if (dangerLvl > 0.15 && b.y - b.r < JAR.top + 60) mood = 'worry';
      if (game.state === 'over') mood = b.cls === 'N' ? 'sad' : 'worry';
      const dx = lookTo.x - b.x, dy = lookTo.y - b.y;
      const dl = Math.hypot(dx, dy) || 1;
      drawBlob(ctx, {
        x: b.x, y: b.y, r: b.r, cls: b.cls, kind: b.kind,
        sq: b.sq, w3: b.w3, w3p: b.w3p,
        flatten: b.fresh ? 0 : 0.07,
        blink: b.blink,
        lookX: dx / dl, lookY: dy / dl,
        mood, mixT: b.mixT, mixFrom: b.mixFrom, time,
        pack, colorblind: cb, glow: this.theme.glow,
        label: b.kind === 'paint' && isFull(b) ? 'MAX' : undefined,
      });
    }

    this.drawJarFront(dangerLvl);
    if (opts.showDropper && game.state === 'playing') this.drawDropper(game);
    this.drawFx(game);
    if (!opts.hideUi) this.drawDangerText(game, dangerLvl);
    if (game.levelBanner > 0 && !opts.hideUi) this.drawLevelBanner(game);

    if (fx.flash > 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = Math.min(1, fx.flash);
      ctx.fillStyle = fx.flashColor;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.globalAlpha = 1;
    }
    // title screen fading out over the game (or in, when going home)
    if (this.homeT > 0) this.drawHome(this.homeT * this.homeT * (3 - 2 * this.homeT));
  }

  /** device pixels per world unit: sprites are rendered at this scale so they stay crisp */
  private spriteScale() {
    return Math.round(this.cam.s * this.dpr * 100) / 100;
  }

  private blit(sp: Sprite, x: number, y: number) {
    this.ctx.drawImage(sp.c, x - sp.w / 2, y - sp.h / 2, sp.w, sp.h);
  }

  /** Outlined text as a cached sprite (centered on its anchor when blitted). */
  private textSprite(text: string, size: number, fill: string, stroke: string, lineW: number, weight = 700): Sprite {
    const font = `${weight} ${size}px ${FONT}`;
    const m = this.measureCtx;
    m.font = font;
    const w = Math.ceil(m.measureText(text).width + lineW * 2 + 8);
    const h = Math.ceil(size * 1.45 + lineW * 2);
    const sc = this.spriteScale();
    const c = this.sprites.get(`t|${text}|${font}|${fill}|${stroke}|${lineW}|${sc}`, w, h, sc, (g) => {
      g.font = font;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      if (lineW > 0) {
        g.lineWidth = lineW;
        g.strokeStyle = stroke;
        g.strokeText(text, w / 2, h / 2);
      }
      g.fillStyle = fill;
      g.fillText(text, w / 2, h / 2);
    });
    return { c, w, h };
  }

  // ---------------- title screen ----------------
  private static HOME_CYCLE = 3.4;
  private static DROP_COLORS: ColorId[] = ['R', 'Y', 'B', 'P', 'G'];

  private updateSplash(dt: number) {
    for (const p of this.splash) {
      p.life -= dt;
      p.vy += 900 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.splash = this.splash.filter((p) => p.life > 0);
  }

  /** Hero scene: a squishy orange mascot on a podium with two buddies; paint drops fall in and get absorbed. */
  private drawHome(alpha: number) {
    const ctx = this.ctx;
    const w = this.w, h = this.h, t = this.homeClock;
    const glow = !!this.theme.glow;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.bg!, 0, 0);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const top = this.homeBottom > this.homeTop ? this.homeTop : h * 0.24;
    const bottom = this.homeBottom > this.homeTop ? this.homeBottom : h * 0.7;
    const cx = w / 2;
    const R = Math.max(36, Math.min(w * 0.24, (bottom - top) * 0.25));
    const cy = top + (bottom - top) * 0.5;
    const podY = cy + R * 0.9;

    // rotating light rays
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.07);
    const rayR = Math.hypot(w, h) * 0.6;
    const rg = ctx.createRadialGradient(0, 0, R * 0.4, 0, 0, rayR);
    rg.addColorStop(0, glow ? 'rgba(170,130,255,0.28)' : 'rgba(255,255,255,0.62)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    const RAYS = 14;
    for (let i = 0; i < RAYS; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, rayR, (i / RAYS) * TAU, (i / RAYS) * TAU + TAU / (RAYS * 2));
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // soft halo
    const hg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 2.3);
    hg.addColorStop(0, glow ? 'rgba(150,110,255,0.35)' : 'rgba(255,255,255,0.85)');
    hg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(cx - R * 2.4, cy - R * 2.4, R * 4.8, R * 4.8);

    // little blobs drifting up in the background
    const FLOAT: ColorId[] = ['RP', 'BG', 'YO', 'P', 'YG', 'RO', 'B', 'Y', 'G'];
    for (let i = 0; i < FLOAT.length; i++) {
      const r = 9 + ((i * 7) % 13);
      const sp = 16 + ((i * 11) % 14);
      const span = h + 120;
      const y = h + 60 - ((t * sp + i * 197) % span);
      // keep them in the side margins so the logo and the hero stay clean
      const lane = ((i * 0.37 + 0.11) % 1) * 0.17 + 0.03;
      const x = (i % 2 ? lane : 1 - lane) * w + Math.sin(t * 0.8 + i * 1.7) * 8;
      drawBlob(ctx, { x, y, r, cls: FLOAT[i], mood: i % 3 ? 'idle' : 'happy', time: t + i, alpha: glow ? 0.5 : 0.55, w3: 0.03, w3p: i, glow });
    }

    // podium
    ctx.fillStyle = glow ? 'rgba(0,0,0,0.35)' : 'rgba(90,40,160,0.16)';
    ctx.beginPath();
    ctx.ellipse(cx, podY + R * 0.3, R * 1.95, R * 0.36, 0, 0, TAU);
    ctx.fill();
    const depth = R * 0.2;
    const prx = R * 1.75, pry = R * 0.36;
    const side = ctx.createLinearGradient(0, podY, 0, podY + depth + pry);
    side.addColorStop(0, glow ? '#4a2c8f' : '#e6d4ff');
    side.addColorStop(1, glow ? '#2c1a5c' : '#c9b0f5');
    ctx.fillStyle = side;
    ctx.beginPath();
    ctx.ellipse(cx, podY + depth, prx, pry, 0, 0, Math.PI);
    ctx.lineTo(cx - prx, podY);
    ctx.ellipse(cx, podY, prx, pry, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fill();
    const topG = ctx.createLinearGradient(0, podY - pry, 0, podY + pry);
    topG.addColorStop(0, glow ? '#6d48c9' : '#ffffff');
    topG.addColorStop(1, glow ? '#4b2f99' : '#f4e8ff');
    ctx.fillStyle = topG;
    ctx.beginPath();
    ctx.ellipse(cx, podY, prx, pry, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = glow ? 'rgba(200,170,255,0.5)' : 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // contact shadows on the podium
    ctx.fillStyle = glow ? 'rgba(0,0,0,0.3)' : 'rgba(110,60,190,0.16)';
    for (const [sx, sr] of [[0, 0.85], [-1.08, 0.42], [1.1, 0.38]] as const) {
      ctx.beginPath();
      ctx.ellipse(cx + sx * R, podY - R * 0.02, sr * R, sr * R * 0.2, 0, 0, TAU);
      ctx.fill();
    }

    // falling drop cycle
    const C = Renderer.HOME_CYCLE;
    const cyc = Math.floor(t / C);
    const ph = t - cyc * C;
    const dropCol = Renderer.DROP_COLORS[cyc % Renderer.DROP_COLORS.length];
    const fallA = 0.7, fallB = 1.35;
    const heroTop = cy - R * 0.92;
    const y0 = top + R * 0.15;
    let dropY = -999;
    const dropX = cx + Math.sin(cyc * 2.3) * R * 0.25;
    if (ph >= fallA && ph < fallB) {
      const k = (ph - fallA) / (fallB - fallA);
      dropY = y0 + (heroTop - y0) * k * k;
    }
    const since = ph - fallB; // time since impact (negative before it)
    if (since >= 0 && this.lastImpact !== cyc) {
      this.lastImpact = cyc;
      const col = COLORS[dropCol];
      for (let i = 0; i < 12; i++) {
        const a = -Math.PI * (0.1 + 0.8 * (i / 11));
        const sp = 140 + (i % 4) * 60;
        this.splash.push({ x: dropX, y: heroTop + 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 3 + (i % 3) * 2, c: i % 2 ? col.hex : col.light, life: 0.7 });
      }
    }
    const impact = since >= 0 && since < 1.2 ? Math.exp(-since * 5) : 0;
    const impSq = since >= 0 && since < 1.2 ? -0.2 * impact * Math.cos(since * 17) : 0;

    // who looks where: everyone watches the falling drop, otherwise the hero looks at the viewer
    const look = (x: number, y: number) => {
      if (dropY < -900) return { lookX: 0, lookY: 0.15 };
      const dx = dropX - x, dy = dropY - y, d = Math.hypot(dx, dy) || 1;
      return { lookX: dx / d, lookY: dy / d };
    };
    const blinkAt = (off: number) => {
      const p = (t + off) % 3.7;
      return p < 0.12 ? 1 - Math.abs(p - 0.06) / 0.06 : 0;
    };
    const pack = save.pack;
    const happy = since >= 0 && since < 1.3;

    // hero
    const bob = Math.sin(t * 2.1) * R * 0.03;
    const idleSq = Math.sin(t * 2.1) * 0.035;
    const hx = cx, hy = cy + bob;
    drawBlob(ctx, {
      x: hx, y: hy, r: R, cls: 'O', flatten: 0.06,
      sq: idleSq + impSq, w3: 0.025 + impact * 0.05, w3p: t * 2,
      mood: since >= 0 && since < 0.45 ? 'wow' : 'happy',
      blink: happy ? 0 : blinkAt(0), time: t, pack, glow, ...look(hx, hy - R * 0.2),
    });
    // buddies hop in turns
    const hop = (off: number) => {
      const p = (t + off) % 2.6;
      return p < 0.5 ? Math.sin((p / 0.5) * Math.PI) : 0;
    };
    const rh = hop(0.3), yh = hop(1.6);
    const rr = R * 0.44, yr = R * 0.4;
    const rx = cx - R * 1.08, ry = podY - rr * 0.9 - rh * R * 0.28;
    const yx = cx + R * 1.1, yy = podY - yr * 0.9 - yh * R * 0.28;
    drawBlob(ctx, {
      x: rx, y: ry, r: rr, cls: 'R', flatten: 0.07, sq: rh > 0 ? -0.1 * rh : 0.06 * Math.sin(t * 3),
      mood: happy ? 'happy' : 'idle', blink: blinkAt(1.3), time: t, pack, glow, ...look(rx, ry),
    });
    drawBlob(ctx, {
      x: yx, y: yy, r: yr, cls: 'Y', flatten: 0.07, sq: yh > 0 ? -0.1 * yh : 0.06 * Math.sin(t * 3 + 1),
      mood: happy ? 'happy' : 'idle', blink: blinkAt(2.2), time: t, pack, glow, ...look(yx, yy),
    });

    // the falling drop (stretched while it falls)
    if (dropY > -900) {
      const fadeIn = Math.min(1, (ph - fallA) / 0.12);
      drawBlob(ctx, { x: dropX, y: dropY, r: R * 0.24 * (0.6 + 0.4 * fadeIn), cls: dropCol, mood: 'wow', sq: -0.16, time: t, glow, lookY: 1, alpha: fadeIn });
    }
    // splash droplets
    for (const p of this.splash) {
      ctx.globalAlpha = alpha * Math.min(1, p.life / 0.3);
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = alpha;
    // twinkling sparkles
    ctx.fillStyle = glow ? '#e6dbff' : '#ffffff';
    const SP = [[-1.55, -0.75, 1], [1.5, -0.95, 0.8], [-1.25, 0.15, 0.6], [1.62, 0.05, 0.7], [0.3, -1.45, 0.65]] as const;
    SP.forEach(([sx, sy, s], i) => {
      const k = 0.55 + 0.45 * Math.sin(t * 2.6 + i * 1.9);
      star(ctx, cx + sx * R, cy + sy * R, R * 0.13 * s * k, 0.22);
      ctx.fill();
    });
    ctx.restore();
  }

  private jarPath(ctx: CanvasRenderingContext2D, inset = 0, close = false) {
    const l = JAR.left + inset, r = JAR.right - inset, b = JAR.bottom - inset, c = JAR.corner - inset;
    const top = JAR.top - 14;
    ctx.beginPath();
    ctx.moveTo(l, top);
    ctx.lineTo(l, b - c);
    ctx.arc(l + c, b - c, c, Math.PI, Math.PI / 2, true);
    ctx.lineTo(r - c, b);
    ctx.arc(r - c, b - c, c, Math.PI / 2, 0, true);
    ctx.lineTo(r, top);
    if (close) ctx.closePath();
  }

  private drawJarBack(game: Game) {
    const ctx = this.ctx;
    const th = this.theme;
    // shadow
    ctx.fillStyle = th.glow ? 'rgba(0,0,0,0.35)' : 'rgba(70,30,130,0.13)';
    ctx.beginPath();
    ctx.ellipse(360, JAR.bottom + 26, 300, 24, 0, 0, TAU);
    ctx.fill();
    this.jarPath(ctx, 0, true);
    const g = ctx.createLinearGradient(JAR.left, 0, JAR.right, 0);
    g.addColorStop(0, th.glass);
    g.addColorStop(0.5, th.glow ? 'rgba(120,100,255,0.05)' : 'rgba(255,255,255,0.12)');
    g.addColorStop(1, th.glass);
    ctx.fillStyle = g;
    ctx.fill();
    // liquid-level ticks
    ctx.strokeStyle = th.glow ? 'rgba(180,160,255,0.18)' : 'rgba(120,80,200,0.12)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 1; i < 6; i++) {
      const y = JAR.bottom - i * ((JAR.bottom - JAR.top) / 6);
      ctx.beginPath();
      ctx.moveTo(JAR.right - 34, y);
      ctx.lineTo(JAR.right - (i % 2 ? 16 : 22), y);
      ctx.stroke();
    }
    void game;
  }

  private drawJarFront(danger: number) {
    const ctx = this.ctx;
    const th = this.theme;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    this.jarPath(ctx, 0);
    ctx.strokeStyle = danger > 0.05 ? `rgba(255,${Math.round(120 - danger * 80)},${Math.round(150 - danger * 90)},${0.7 + danger * 0.3})` : th.glassEdge;
    ctx.lineWidth = 9;
    ctx.stroke();
    if (th.glow) {
      const pad = 48, sc = this.spriteScale();
      const W = JAR.right - JAR.left + pad * 2, H = JAR.bottom - JAR.top + 14 + pad * 2;
      const c = this.sprites.get(`jarglow|${sc}`, W, H, sc, (g) => {
        g.translate(pad - JAR.left, pad - (JAR.top - 14));
        g.lineCap = 'round';
        g.lineJoin = 'round';
        this.jarPath(g, 0);
        g.shadowColor = '#9b7bff';
        g.shadowBlur = 18;
        g.strokeStyle = 'rgba(170,150,255,0.5)';
        g.lineWidth = 4;
        g.stroke();
      });
      ctx.drawImage(c, JAR.left - pad, JAR.top - 14 - pad, W, H);
      this.jarPath(ctx, 0);
    }
    this.jarPath(ctx, 10);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 3;
    ctx.stroke();
    // glass highlights
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    roundRect(ctx, JAR.left + 16, JAR.top + 30, 13, (JAR.bottom - JAR.top) * 0.5, 7);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    roundRect(ctx, JAR.left + 16, JAR.top + (JAR.bottom - JAR.top) * 0.6, 13, 34, 7);
    ctx.fill();
    roundRect(ctx, JAR.right - 26, JAR.top + 70, 8, 140, 4);
    ctx.fill();
    // rim
    ctx.fillStyle = th.glassEdge;
    for (const x of [JAR.left, JAR.right]) {
      roundRect(ctx, x - 13, JAR.top - 26, 26, 22, 11);
      ctx.fill();
    }
  }

  private drawDangerLine(time: number, danger: number) {
    const ctx = this.ctx;
    ctx.save();
    ctx.setLineDash([18, 14]);
    ctx.lineDashOffset = -time * 30;
    const pulse = danger > 0 ? 0.5 + 0.5 * Math.sin(time * 18) : 0;
    ctx.strokeStyle = `rgba(255,70,120,${0.28 + danger * 0.5 + pulse * danger * 0.3})`;
    ctx.lineWidth = 4 + danger * 3;
    ctx.beginPath();
    ctx.moveTo(JAR.left + 14, JAR.top);
    ctx.lineTo(JAR.right - 14, JAR.top);
    ctx.stroke();
    ctx.restore();
  }

  private drawDangerText(game: Game, danger: number) {
    if (danger <= 0.02 || game.state !== 'playing') return;
    const ctx = this.ctx;
    const n = Math.max(1, Math.ceil(DANGER_TIME - game.danger));
    const p = 1 + 0.12 * Math.sin(game.time * 16);
    ctx.save();
    ctx.translate(360, JAR.top + 120);
    ctx.scale(p, p);
    ctx.globalAlpha = Math.min(1, danger * 3);
    this.blit(this.textSprite(String(n), 120, '#ff3d6e', '#ffffff', 14), 0, 0);
    this.blit(this.textSprite(t('danger'), 36, '#ff3d6e', '#ffffff', 8), 0, 78);
    ctx.restore();
  }

  private drawGuide(game: Game, preview: boolean) {
    const ctx = this.ctx;
    const x = game.dropX;
    const { y, blob } = game.landing(x);
    const col = game.current.kind === 'paint' ? COLORS[game.current.color].hex : game.current.kind === 'water' ? '#7cc4ff' : '#a65bff';
    const y0 = DROPPER_Y + UNIT_R + 6;
    if (y > y0) {
      ctx.save();
      ctx.setLineDash([3, 15]);
      ctx.lineCap = 'round';
      ctx.lineDashOffset = -game.time * 50;
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = col;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(x, y + UNIT_R * 0.75, UNIT_R * 0.8, UNIT_R * 0.25, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();

    // mixing preview chip: teaches color theory as you aim
    if (!preview) return;
    if (blob && game.current.kind === 'paint') {
      const res = game.predict(blob);
      if (res !== blob.cls) this.chip(x, Math.max(JAR.top + 26, y - UNIT_R - 36), res, game.time);
    } else if (blob && game.current.kind === 'rainbow') {
      this.chip(x, Math.max(JAR.top + 26, y - UNIT_R - 36), blob.cls, game.time, 'x2');
    }
  }

  private chip(x: number, y: number, cls: ColorId, time: number, prefix = '=') {
    const name = (prefix === 'x2' ? 'x2 ' : '') + colorName(cls) + (cls === 'N' ? ' !' : '');
    const m = this.measureCtx;
    m.font = `600 26px ${FONT}`;
    const tw = m.measureText(name).width;
    const w = tw + 64, h = 44, pad = 16;
    const cx = Math.max(JAR.left + w / 2 + 4, Math.min(JAR.right - w / 2 - 4, x));
    const bob = Math.sin(time * 5) * 3;
    const W = w + pad * 2, H = h + pad * 2;
    const c = this.sprites.get(`chip|${cls}|${name}|${this.spriteScale()}`, W, H, this.spriteScale(), (g) => {
      g.translate(W / 2, H / 2);
      g.fillStyle = cls === 'N' ? 'rgba(90,50,30,0.92)' : 'rgba(255,255,255,0.95)';
      g.shadowColor = 'rgba(60,20,110,0.25)';
      g.shadowBlur = 10;
      g.shadowOffsetY = 3;
      roundRect(g, -w / 2, -h / 2, w, h, 22);
      g.fill();
      g.shadowColor = 'transparent';
      drawBlob(g, { x: -w / 2 + 24, y: 0, r: 14, cls, faceless: true, outline: false });
      g.font = `600 26px ${FONT}`;
      g.fillStyle = cls === 'N' ? '#fff' : COLORS[cls].dark;
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(name, -w / 2 + 46, 1);
    });
    this.ctx.drawImage(c, cx - W / 2, y + bob - H / 2, W, H);
  }

  private drawDropper(game: Game) {
    const ctx = this.ctx;
    const x = game.dropX;
    const y = DROPPER_Y;
    const cur = game.current;
    const col = cur.kind === 'paint' ? COLORS[cur.color] : COLORS.B;
    const fill = cur.kind === 'water' ? '#bfe6ff' : cur.kind === 'rainbow' ? '#ffd23a' : col.hex;
    const sway = Math.sin(game.time * 3) * 0.03;
    ctx.save();
    ctx.translate(x, y - UNIT_R - 4);
    ctx.rotate(sway);
    // tube
    const tubeTop = -64, tubeBot = -18; // short enough that the bulb clears the order cards
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    roundRect(ctx, -17, tubeTop, 34, tubeBot - tubeTop, 12);
    ctx.fill();
    ctx.fillStyle = fill;
    roundRect(ctx, -11, tubeTop + 20, 22, tubeBot - tubeTop - 24, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    roundRect(ctx, -9, tubeTop + 24, 5, tubeBot - tubeTop - 32, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(110,70,180,0.35)';
    ctx.lineWidth = 3;
    roundRect(ctx, -17, tubeTop, 34, tubeBot - tubeTop, 12);
    ctx.stroke();
    // tip
    ctx.beginPath();
    ctx.moveTo(-13, tubeBot - 2);
    ctx.lineTo(13, tubeBot - 2);
    ctx.lineTo(6, 4);
    ctx.lineTo(-6, 4);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fill();
    ctx.stroke();
    // bulb
    const bg = ctx.createRadialGradient(-7, tubeTop - 26, 2, 0, tubeTop - 16, 30);
    bg.addColorStop(0, '#ff9fd0');
    bg.addColorStop(1, '#e8347f');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(0, tubeTop - 16, 24, 24, 0, 0, TAU);
    ctx.fill();
    roundRect(ctx, -20, tubeTop - 7, 40, 14, 7);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.ellipse(-8, tubeTop - 24, 6, 8, -0.5, 0, TAU);
    ctx.fill();
    ctx.restore();

    // hanging drop
    const pop = game.dropperPop;
    const s = pop > 0 ? 1 - pop * 0.6 + Math.sin((1 - pop) * Math.PI) * 0.15 : 1;
    const ready = game.cooldown <= 0;
    drawBlob(ctx, {
      x, y: y + Math.sin(game.time * 4) * 2, r: UNIT_R * (cur.kind === 'paint' ? 1 : 0.9) * Math.max(0.2, s),
      cls: cur.kind === 'paint' ? cur.color : 'B', kind: cur.kind,
      sq: Math.sin(game.time * 5) * 0.04, mood: ready ? 'idle' : 'wow',
      blink: 0, time: game.time, pack: save.pack, colorblind: save.settings.colorblind, glow: this.theme.glow,
      alpha: ready ? 1 : 0.85,
    });

    // next preview bubble
    const side = x > 470 ? -1 : 1;
    const nx = x + side * 92, ny = y - 70;
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = this.theme.card;
    ctx.beginPath();
    ctx.arc(nx, ny, 34, 0, TAU);
    ctx.fill();
    ctx.restore();
    drawBlob(ctx, { x: nx, y: ny + 4, r: 19, cls: game.next.color, pack: save.pack, faceless: false, mood: 'idle', glow: false });
    ctx.font = `600 16px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = this.theme.ink;
    ctx.globalAlpha = 0.7;
    ctx.fillText(t('next'), nx, ny - 40);
    ctx.globalAlpha = 1;
  }

  private drawOrders(game: Game) {
    this.drawOrdersHeader();
    for (const o of game.orders) this.drawOrder(o, game.time);
  }

  /** "ORDERS · make these colors" label so new players know what the cards are */
  private drawOrdersHeader() {
    const th = this.theme;
    const title = t('ordersTitle');
    const hint = t('ordersHint');
    const m = this.measureCtx;
    m.font = `700 24px ${FONT}`;
    const tw = m.measureText(title).width + title.length * 2.4;
    m.font = `600 21px ${FONT}`;
    const hw = m.measureText(hint).width;
    const gap = 30, pad = 16;
    const bw = tw + gap + hw + 44, bh = 40;
    const W = bw + pad * 2, H = bh + pad * 2;
    const sc = this.spriteScale();
    const c = this.sprites.get(`hdr|${th.id}|${title}|${hint}|${sc}`, W, H, sc, (g) => {
      const x = pad, y = H / 2;
      g.textBaseline = 'middle';
      g.fillStyle = th.glow ? 'rgba(40,20,90,0.65)' : 'rgba(255,255,255,0.82)';
      g.shadowColor = 'rgba(80,40,150,0.14)';
      g.shadowBlur = 10;
      g.shadowOffsetY = 3;
      roundRect(g, x, y - bh / 2, bw, bh, 20);
      g.fill();
      g.shadowColor = 'transparent';
      g.textAlign = 'left';
      g.font = `700 24px ${FONT}`;
      g.fillStyle = th.glow ? '#ffb3dc' : '#e8338e';
      g.letterSpacing = '2.4px';
      g.fillText(title, x + 22, y + 1);
      g.letterSpacing = '0px';
      g.fillStyle = th.glow ? 'rgba(255,255,255,0.4)' : 'rgba(59,39,102,0.3)';
      g.beginPath();
      g.arc(x + 22 + tw + gap / 2, y + 1, 3.5, 0, TAU);
      g.fill();
      g.font = `600 21px ${FONT}`;
      g.fillStyle = th.cardInk;
      g.globalAlpha = 0.75;
      g.fillText(hint, x + 22 + tw + gap, y + 1);
    });
    this.ctx.drawImage(c, 360 - W / 2, 92 - H / 2, W, H);
  }

  /** Everything static on an order card (frame, "have/need", name, progress bar, tick) as one sprite. */
  private orderCard(o: Order, have: number): Sprite {
    const th = this.theme;
    const col = COLORS[o.cls];
    const w = 212, h = 124, pad = 6;
    const W = w + pad * 2, H = h + 7 + pad * 2;
    const name = colorName(o.cls);
    const sc = this.spriteScale();
    const key = `card|${o.cls}|${have}|${o.need}|${o.finished ? 1 : 0}|${th.id}|${name}|${sc}`;
    const c = this.sprites.get(key, W, H, sc, (g) => {
      g.translate(W / 2, pad + h / 2);
      g.fillStyle = th.glow ? 'rgba(0,0,0,0.3)' : 'rgba(80,40,150,0.12)';
      roundRect(g, -w / 2, -h / 2 + 7, w, h, 30);
      g.fill();
      g.fillStyle = th.card;
      roundRect(g, -w / 2, -h / 2, w, h, 30);
      g.fill();
      g.strokeStyle = col.hex + '66';
      g.lineWidth = 3;
      g.stroke();
      const ink = th.cardInk;
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      // progress as "have/need" (size of the biggest blob of this colour vs the size wanted)
      const tx = -w / 2 + 100;
      g.font = `700 42px ${FONT}`;
      g.fillStyle = have > 0 ? (th.glow ? col.light : col.dark) : ink;
      g.globalAlpha = have > 0 ? 1 : 0.45;
      const hs = String(have);
      g.fillText(hs, tx, -18);
      const hw = g.measureText(hs).width;
      g.globalAlpha = 1;
      g.fillStyle = ink;
      g.font = `700 30px ${FONT}`;
      g.fillText('/' + o.need, tx + hw + 1, -14);
      g.font = `600 21px ${FONT}`;
      g.fillStyle = th.glow ? col.light : col.dark;
      g.fillText(name.length > 9 ? name.slice(0, 8) + '.' : name, -w / 2 + 102, 20);
      const pw = w - 44, px = -pw / 2, py = h / 2 - 22;
      g.fillStyle = th.glow ? 'rgba(255,255,255,0.12)' : 'rgba(60,30,110,0.09)';
      roundRect(g, px, py, pw, 11, 6);
      g.fill();
      const f = have / o.need;
      if (f > 0) {
        g.fillStyle = col.hex;
        roundRect(g, px, py, Math.max(11, pw * Math.min(1, f)), 11, 6);
        g.fill();
      }
      if (o.finished) {
        g.fillStyle = '#2fcc63';
        g.beginPath();
        g.arc(w / 2 - 22, -h / 2 + 20, 18, 0, TAU);
        g.fill();
        g.strokeStyle = '#fff';
        g.lineWidth = 5;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(w / 2 - 30, -h / 2 + 20);
        g.lineTo(w / 2 - 24, -h / 2 + 26);
        g.lineTo(w / 2 - 13, -h / 2 + 13);
        g.stroke();
      }
    });
    return { c, w: W, h: H };
  }

  private drawOrder(o: Order, time: number) {
    const ctx = this.ctx;
    const slot = ORDER_SLOTS[o.slot];
    let s = easeOutBack(Math.min(1, o.appear));
    let alpha = 1;
    if (o.finished) {
      s = 1 + Math.sin(Math.min(1, o.done) * Math.PI) * 0.15;
      alpha = 1 - Math.max(0, (o.done - 0.55) / 0.45);
    }
    s *= 1 + o.pulse * 0.06;
    if (alpha <= 0 || s <= 0) return;
    const have = o.finished ? o.need : Math.min(o.best, o.need);
    const card = this.orderCard(o, have);
    ctx.save();
    ctx.translate(slot.x, slot.y);
    ctx.scale(s, s);
    ctx.globalAlpha = alpha;
    ctx.drawImage(card.c, -card.w / 2, -6 - 62, card.w, card.h);
    const bounce = Math.sin(time * 3 + o.slot) * 2;
    drawBlob(ctx, {
      x: -212 / 2 + 52, y: -6 + bounce, r: 34, cls: o.cls,
      mood: o.finished ? 'happy' : 'idle',
      blink: (time + o.slot * 1.3) % 4 < 0.12 ? 1 : 0,
      pack: save.pack, glow: false, colorblind: save.settings.colorblind,
    });
    ctx.restore();
  }

  private drawLevelBanner(game: Game) {
    const ctx = this.ctx;
    const k = game.levelBanner;
    const a = Math.min(1, k * 2, (2.2 - k) * 4);
    const s = easeOutBack(Math.min(1, (2.2 - k) * 2.5));
    ctx.save();
    ctx.translate(360, 680);
    ctx.scale(s, s);
    ctx.globalAlpha = Math.max(0, a);
    ctx.font = `700 70px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 16;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeText(t('levelUp'), 0, 0);
    const g = ctx.createLinearGradient(-200, 0, 200, 0);
    g.addColorStop(0, '#ff3d9a');
    g.addColorStop(0.5, '#a65bff');
    g.addColorStop(1, '#3b8cff');
    ctx.fillStyle = g;
    ctx.fillText(t('levelUp'), 0, 0);
    ctx.font = `700 40px ${FONT}`;
    ctx.lineWidth = 10;
    ctx.strokeText(t('level', { n: game.level }), 0, 66);
    ctx.fillStyle = '#3b2766';
    ctx.fillText(t('level', { n: game.level }), 0, 66);
    ctx.restore();
  }

  private drawFx(game: Game) {
    const ctx = this.ctx;
    const fx = game.fx;
    for (const f of fx.flyers) {
      const p = Math.min(1, f.t / f.dur);
      const e = p * p * (3 - 2 * p);
      const cx = (f.x0 + f.x1) / 2, cy = Math.min(f.y0, f.y1) - 160;
      const x = (1 - e) * (1 - e) * f.x0 + 2 * (1 - e) * e * cx + e * e * f.x1;
      const y = (1 - e) * (1 - e) * f.y0 + 2 * (1 - e) * e * cy + e * e * f.y1;
      drawBlob(ctx, { x, y, r: f.r * (1 - e * 0.6), cls: f.cls, mood: 'happy', sq: Math.sin(p * 12) * 0.1, pack: save.pack, glow: this.theme.glow });
    }
    for (const p of fx.parts) {
      const life = p.life / p.max;
      const a = 1 - life;
      if (p.type === 'drop') {
        ctx.globalAlpha = Math.min(1, a * 1.5);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - life * 0.5), 0, TAU);
        ctx.fill();
      } else if (p.type === 'confetti') {
        ctx.globalAlpha = Math.min(1, a * 2);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.cos(p.rot * 2.3));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      } else if (p.type === 'star') {
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        star(ctx, p.x, p.y, p.size * (0.6 + a * 0.4), p.rot);
        ctx.fill();
      } else if (p.type === 'spark') {
        ctx.globalAlpha = a;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * 0.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04);
        ctx.stroke();
      } else if (p.type === 'ring') {
        const e = 1 - Math.pow(1 - life, 3);
        ctx.globalAlpha = a * 0.8;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 10 * a + 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + e * 0.6), 0, TAU);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    for (const p of fx.pops) {
      const life = p.life / p.max;
      const appear = Math.min(1, p.life / 0.18);
      const s = p.big ? easeOutBack(appear) : 0.6 + appear * 0.4;
      const a = life > 0.7 ? 1 - (life - 0.7) / 0.3 : 1;
      const y = p.y - (p.big ? life * 30 : life * 70);
      ctx.save();
      ctx.translate(Math.max(110, Math.min(610, p.x)), y);
      ctx.scale(s, s);
      ctx.globalAlpha = a;
      this.blit(this.textSprite(p.text, p.size, p.color, '#ffffff', p.size * 0.26), 0, 0);
      ctx.restore();
    }
  }
}

function mulberry(seed: number) {
  let s = seed;
  return () => {
    let t = (s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export { WORLD_H };
