// Vector drawing of the cute paint blobs. Used by the game, menus, share card and icon.
import { COLORS, type ColorId } from './colors';
import { COLOR_SYMBOL } from './i18n';
import type { PackId } from './storage';

export type Mood = 'idle' | 'happy' | 'wow' | 'sad' | 'worry';

export interface BlobLook {
  x: number;
  y: number;
  r: number;
  cls: ColorId;
  kind?: 'paint' | 'water' | 'rainbow';
  sq?: number;
  w3?: number;
  w3p?: number;
  flatten?: number;
  blink?: number;
  lookX?: number;
  lookY?: number;
  mood?: Mood;
  mixT?: number;
  mixFrom?: ColorId;
  time?: number;
  pack?: PackId;
  colorblind?: boolean;
  glow?: boolean;
  alpha?: number;
  faceless?: boolean;
  outline?: boolean;
  label?: string;
}

const INK = '#2a1640';
const TAU = Math.PI * 2;
const N = 18;
const ptsX = new Float32Array(N);
const ptsY = new Float32Array(N);

function bodyPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, sq: number, w3: number, w3p: number, flatten: number) {
  for (let k = 0; k < N; k++) {
    const th = (k / N) * TAU;
    const c = Math.cos(th);
    const s = Math.sin(th);
    const m = 1 + w3 * Math.cos(3 * th + w3p);
    let px = c * r * (1 + sq) * m;
    let py = s * r * (1 - sq) * m;
    if (s > 0 && flatten > 0) {
      const s4 = s * s * s * s;
      py *= 1 - flatten * s4;
      px *= 1 + flatten * 0.35 * s * s;
    }
    ptsX[k] = x + px;
    ptsY[k] = y + py + r * flatten * 0.6;
  }
  ctx.beginPath();
  let mx = (ptsX[N - 1] + ptsX[0]) / 2;
  let my = (ptsY[N - 1] + ptsY[0]) / 2;
  ctx.moveTo(mx, my);
  for (let k = 0; k < N; k++) {
    const nk = (k + 1) % N;
    mx = (ptsX[k] + ptsX[nk]) / 2;
    my = (ptsY[k] + ptsY[nk]) / 2;
    ctx.quadraticCurveTo(ptsX[k], ptsY[k], mx, my);
  }
  ctx.closePath();
}

let conicOk: boolean | null = null;
function rainbowFill(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, time: number): CanvasGradient {
  const stops = ['#ff3d5a', '#ff9124', '#ffd23a', '#2fcc63', '#3b8cff', '#a65bff', '#ff3d5a'];
  if (conicOk === null) conicOk = typeof (ctx as CanvasRenderingContext2D & { createConicGradient?: unknown }).createConicGradient === 'function';
  let g: CanvasGradient;
  if (conicOk) {
    g = ctx.createConicGradient(time * 2, x, y);
  } else {
    g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  }
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

function ears(ctx: CanvasRenderingContext2D, b: BlobLook, base: string, dark: string, ox: number, oy: number) {
  const { r, pack } = b;
  const x = b.x + ox;
  const y = b.y + oy;
  if (pack === 'kitty') {
    for (const side of [-1, 1]) {
      const a = -Math.PI / 2 + side * 0.62;
      const a1 = a - 0.36, a2 = a + 0.36;
      const tx = x + Math.cos(a + side * 0.06) * r * 1.4;
      const ty = y + Math.sin(a + side * 0.06) * r * 1.4;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a1) * r * 0.86, y + Math.sin(a1) * r * 0.86);
      ctx.quadraticCurveTo(tx, ty - r * 0.05, tx, ty);
      ctx.quadraticCurveTo(tx, ty, x + Math.cos(a2) * r * 0.86, y + Math.sin(a2) * r * 0.86);
      ctx.closePath();
      ctx.fillStyle = base;
      ctx.fill();
      ctx.strokeStyle = dark;
      ctx.lineWidth = Math.max(1.5, r * 0.05);
      ctx.stroke();
      ctx.beginPath();
      const ix = x + Math.cos(a) * r * 1.2, iy = y + Math.sin(a) * r * 1.2;
      ctx.moveTo(x + Math.cos(a - 0.2) * r * 0.92, y + Math.sin(a - 0.2) * r * 0.92);
      ctx.lineTo(ix, iy);
      ctx.lineTo(x + Math.cos(a + 0.2) * r * 0.92, y + Math.sin(a + 0.2) * r * 0.92);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,170,205,0.9)';
      ctx.fill();
    }
  } else if (pack === 'bunny') {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(x + side * r * 0.34, y - r * 0.95);
      ctx.rotate(side * 0.2);
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.18, r * 0.21, r * 0.58, 0, 0, TAU);
      ctx.fillStyle = base;
      ctx.fill();
      ctx.strokeStyle = dark;
      ctx.lineWidth = Math.max(1.5, r * 0.05);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.16, r * 0.1, r * 0.4, 0, 0, TAU);
      ctx.fillStyle = 'rgba(255,175,210,0.9)';
      ctx.fill();
      ctx.restore();
    }
  }
}

function hats(ctx: CanvasRenderingContext2D, b: BlobLook, ox: number, oy: number) {
  const { r, pack } = b;
  const x = b.x + ox;
  const y = b.y + oy;
  if (pack === 'party') {
    ctx.save();
    ctx.translate(x + r * 0.22, y - r * 0.78);
    ctx.rotate(0.32);
    const w = r * 0.36, h = r * 0.8;
    ctx.beginPath();
    ctx.moveTo(-w, 0);
    ctx.lineTo(0, -h);
    ctx.lineTo(w, 0);
    ctx.quadraticCurveTo(0, r * 0.12, -w, 0);
    ctx.closePath();
    ctx.fillStyle = '#ffe14f';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = '#ff4fa0';
    ctx.lineWidth = r * 0.12;
    for (let i = -3; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-w * 1.5, -h * 0.25 * i);
      ctx.lineTo(w * 1.5, -h * 0.25 * i - h * 0.3);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.2, r * 0.035);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -h, r * 0.12, 0, TAU);
    ctx.fillStyle = '#4fc3ff';
    ctx.fill();
    ctx.restore();
  } else if (pack === 'crown') {
    ctx.save();
    ctx.translate(x, y - r * 0.86);
    const w = r * 0.42, h = r * 0.42;
    ctx.beginPath();
    ctx.moveTo(-w, 0);
    ctx.lineTo(-w, -h * 0.55);
    ctx.lineTo(-w * 0.5, -h * 0.2);
    ctx.lineTo(0, -h);
    ctx.lineTo(w * 0.5, -h * 0.2);
    ctx.lineTo(w, -h * 0.55);
    ctx.lineTo(w, 0);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -h, 0, 0);
    g.addColorStop(0, '#fff3a0');
    g.addColorStop(1, '#ffb400');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#a86a00';
    ctx.lineWidth = Math.max(1.2, r * 0.035);
    ctx.stroke();
    for (const [gx, gc] of [[-w * 0.55, '#ff3d7f'], [0, '#3b8cff'], [w * 0.55, '#2fcc63']] as const) {
      ctx.beginPath();
      ctx.arc(gx, -h * 0.18, r * 0.065, 0, TAU);
      ctx.fillStyle = gc;
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawBlob(ctx: CanvasRenderingContext2D, b: BlobLook) {
  const r = b.r;
  if (r < 1) return;
  const col = COLORS[b.cls];
  const kind = b.kind ?? 'paint';
  const sq = b.sq ?? 0;
  const w3 = b.w3 ?? 0;
  const flatten = b.flatten ?? 0;
  const time = b.time ?? 0;
  const prevAlpha = ctx.globalAlpha;
  if (b.alpha !== undefined) ctx.globalAlpha = prevAlpha * b.alpha;

  const base = kind === 'water' ? '#bfe6ff' : col.hex;
  const dark = kind === 'water' ? '#5aa6e6' : col.dark;

  if (b.glow && kind === 'paint') {
    const g = ctx.createRadialGradient(b.x, b.y, r * 0.6, b.x, b.y, r * 1.7);
    g.addColorStop(0, col.hex + '88');
    g.addColorStop(1, col.hex + '00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(b.x, b.y, r * 1.7, 0, TAU);
    ctx.fill();
  }

  const faceOffY = r * flatten * 0.6 + sq * r * 0.3;
  if (!b.faceless && (b.pack === 'kitty' || b.pack === 'bunny')) ears(ctx, b, base, dark, 0, faceOffY);

  bodyPath(ctx, b.x, b.y, r, sq, w3, b.w3p ?? 0, flatten);
  if (kind === 'rainbow') {
    ctx.fillStyle = rainbowFill(ctx, b.x, b.y, r, time);
    ctx.fill();
    const g = ctx.createRadialGradient(b.x - r * 0.3, b.y - r * 0.4, r * 0.1, b.x, b.y, r * 1.1);
    g.addColorStop(0, 'rgba(255,255,255,0.7)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.05)');
    g.addColorStop(1, 'rgba(60,0,90,0.3)');
    ctx.fillStyle = g;
    ctx.fill();
  } else if (kind === 'water') {
    const g = ctx.createRadialGradient(b.x - r * 0.3, b.y - r * 0.4, r * 0.1, b.x, b.y, r * 1.1);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.55, 'rgba(160,215,255,0.65)');
    g.addColorStop(1, 'rgba(70,150,235,0.8)');
    ctx.fillStyle = g;
    ctx.fill();
  } else {
    const g = ctx.createRadialGradient(b.x - r * 0.32, b.y - r * 0.42, r * 0.06, b.x, b.y, r * 1.18);
    g.addColorStop(0, col.light);
    g.addColorStop(0.48, col.hex);
    g.addColorStop(1, col.dark);
    ctx.fillStyle = g;
    ctx.fill();
    if (b.mixT && b.mixT > 0.01 && b.mixFrom) {
      ctx.save();
      ctx.clip();
      const from = COLORS[b.mixFrom].hex;
      ctx.strokeStyle = from;
      ctx.globalAlpha = Math.min(1, b.mixT * 1.1) * (b.alpha ?? 1) * prevAlpha;
      ctx.lineCap = 'round';
      ctx.lineWidth = r * 0.3 * (0.4 + b.mixT * 0.6);
      const rot = time * 7;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, r * (0.22 + i * 0.3), rot + i * 2.1, rot + i * 2.1 + Math.PI * (0.6 + b.mixT * 0.8));
        ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = prevAlpha * (b.alpha ?? 1);
      bodyPath(ctx, b.x, b.y, r, sq, w3, b.w3p ?? 0, flatten);
    }
  }
  if (b.outline !== false) {
    ctx.strokeStyle = kind === 'paint' ? dark : 'rgba(60,120,200,0.7)';
    ctx.globalAlpha = prevAlpha * (b.alpha ?? 1) * 0.55;
    ctx.lineWidth = Math.max(1.5, r * 0.055);
    ctx.stroke();
    ctx.globalAlpha = prevAlpha * (b.alpha ?? 1);
  }

  // reflected rim light
  ctx.beginPath();
  ctx.arc(b.x, b.y + faceOffY * 0.5, r * 0.8, 0.35, 2.3);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = Math.max(1, r * 0.08);
  ctx.lineCap = 'round';
  ctx.stroke();

  // gloss
  ctx.save();
  ctx.translate(b.x - r * 0.36, b.y - r * 0.44 + faceOffY * 0.5);
  ctx.rotate(-0.62);
  const gg = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.34);
  gg.addColorStop(0, 'rgba(255,255,255,0.92)');
  gg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gg;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.34, r * 0.19, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(b.x + r * 0.05, b.y - r * 0.66 + faceOffY, Math.max(1, r * 0.06), 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fill();

  if (!b.faceless) drawFace(ctx, b, faceOffY);
  if (!b.faceless && (b.pack === 'party' || b.pack === 'crown')) hats(ctx, b, 0, faceOffY);

  if (b.label) {
    const fs2 = Math.max(9, r * 0.22);
    ctx.font = `700 ${fs2}px Fredoka, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const ly = b.y + r * 0.58 + faceOffY * 0.5;
    const tw = ctx.measureText(b.label).width + fs2 * 0.9;
    ctx.fillStyle = 'rgba(42,22,64,0.55)';
    roundRect(ctx, b.x - tw / 2, ly - fs2 * 0.62, tw, fs2 * 1.24, fs2 * 0.62);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(b.label, b.x, ly + 1);
  }
  if (b.colorblind && kind === 'paint') {
    const s = COLOR_SYMBOL[b.cls];
    const fs = Math.max(9, r * (s.length > 2 ? 0.26 : 0.34));
    ctx.font = `700 ${fs}px Fredoka, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = fs * 0.22;
    ctx.strokeStyle = 'rgba(30,10,50,0.75)';
    const sy = b.label ? b.y - r * 0.5 : b.y + r * 0.6 + faceOffY * 0.5;
    ctx.strokeText(s, b.x, sy);
    ctx.fillStyle = '#fff';
    ctx.fillText(s, b.x, sy);
  }
  ctx.globalAlpha = prevAlpha;
}

function drawFace(ctx: CanvasRenderingContext2D, b: BlobLook, offY: number) {
  const r = b.r;
  const mood = b.mood ?? 'idle';
  const lx = b.lookX ?? 0;
  const ly = b.lookY ?? 0;
  const blink = b.blink ?? 0;
  const x = b.x + lx * r * 0.06;
  const y = b.y + offY + ly * r * 0.04;
  const ex = r * 0.3;
  const ey = y - r * 0.08;
  const eR = Math.max(2, r * 0.13);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // blush
  if (r > 16 && b.cls !== 'N') {
    ctx.fillStyle = 'rgba(255,90,150,0.33)';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(x + s * r * 0.5, ey + r * 0.2, r * 0.13, r * 0.075, 0, 0, TAU);
      ctx.fill();
    }
  }

  if (b.pack === 'cool') {
    ctx.fillStyle = '#160b26';
    for (const s of [-1, 1]) {
      const cx = x + s * ex;
      ctx.beginPath();
      ctx.ellipse(cx, ey, r * 0.2, r * 0.15, 0, 0, TAU);
      ctx.fill();
    }
    ctx.fillRect(x - ex, ey - r * 0.04, ex * 2, r * 0.06);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = Math.max(1, r * 0.04);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + s * ex - r * 0.1, ey - r * 0.02);
      ctx.lineTo(x + s * ex - r * 0.02, ey - r * 0.09);
      ctx.stroke();
    }
  } else if (mood === 'happy') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.6, r * 0.075);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(x + s * ex, ey + eR * 0.5, eR * 0.95, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
  } else {
    const big = mood === 'wow' ? 1.25 : 1;
    const open = 1 - Math.min(1, blink) * 0.9;
    for (const s of [-1, 1]) {
      const cx = x + s * ex + lx * r * 0.05;
      const cy = ey + ly * r * 0.04;
      if (open < 0.25) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(1.4, r * 0.06);
        ctx.beginPath();
        ctx.moveTo(cx - eR, cy);
        ctx.quadraticCurveTo(cx, cy + eR * 0.6, cx + eR, cy);
        ctx.stroke();
        continue;
      }
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(cx, cy, eR * 0.86 * big, eR * 1.12 * big * open, 0, 0, TAU);
      ctx.fill();
      if (r > 10) {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(cx - eR * 0.28 + lx * eR * 0.15, cy - eR * 0.38 * open, eR * 0.34 * big, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx + eR * 0.3, cy + eR * 0.35 * open, eR * 0.14 * big, 0, TAU);
        ctx.fill();
      }
    }
    if (mood === 'sad' || mood === 'worry') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.2, r * 0.05);
      for (const s of [-1, 1]) {
        ctx.beginPath();
        const bx = x + s * ex;
        const by = ey - eR * 1.6;
        if (mood === 'sad') {
          ctx.moveTo(bx - s * eR * 1.0, by - eR * 0.1);
          ctx.lineTo(bx + s * eR * 0.9, by + eR * 0.45);
        } else {
          ctx.moveTo(bx - s * eR * 1.0, by + eR * 0.4);
          ctx.lineTo(bx + s * eR * 0.9, by - eR * 0.1);
        }
        ctx.stroke();
      }
    }
  }

  // mouth
  const my = y + r * 0.17;
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = Math.max(1.4, r * 0.06);
  if (mood === 'happy') {
    ctx.beginPath();
    ctx.moveTo(x - r * 0.15, my - r * 0.02);
    ctx.quadraticCurveTo(x, my + r * 0.34, x + r * 0.15, my - r * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#ff6f96';
    ctx.beginPath();
    ctx.ellipse(x, my + r * 0.2, r * 0.1, r * 0.07, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  } else if (mood === 'wow') {
    ctx.beginPath();
    ctx.ellipse(x, my + r * 0.03, r * 0.065, r * 0.085, 0, 0, TAU);
    ctx.fill();
  } else if (mood === 'sad') {
    ctx.beginPath();
    ctx.arc(x, my + r * 0.14, r * 0.11, Math.PI * 1.2, Math.PI * 1.8);
    ctx.stroke();
  } else if (mood === 'worry') {
    ctx.beginPath();
    ctx.moveTo(x - r * 0.13, my + r * 0.04);
    ctx.quadraticCurveTo(x - r * 0.065, my - r * 0.03, x, my + r * 0.04);
    ctx.quadraticCurveTo(x + r * 0.065, my + r * 0.11, x + r * 0.13, my + r * 0.04);
    ctx.stroke();
    // sweat drop
    ctx.fillStyle = 'rgba(120,200,255,0.9)';
    ctx.beginPath();
    const sx = x + r * 0.62, sy = y - r * 0.32;
    ctx.moveTo(sx, sy - r * 0.14);
    ctx.quadraticCurveTo(sx + r * 0.09, sy, sx, sy + r * 0.05);
    ctx.quadraticCurveTo(sx - r * 0.09, sy, sx, sy - r * 0.14);
    ctx.fill();
  } else {
    // small "w" cat-mouth smile
    ctx.beginPath();
    ctx.moveTo(x - r * 0.12, my);
    ctx.quadraticCurveTo(x - r * 0.06, my + r * 0.09, x, my + r * 0.01);
    ctx.quadraticCurveTo(x + r * 0.06, my + r * 0.09, x + r * 0.12, my);
    ctx.stroke();
  }

  if (b.pack === 'kitty') {
    ctx.strokeStyle = 'rgba(42,22,64,0.45)';
    ctx.lineWidth = Math.max(1, r * 0.028);
    for (const s of [-1, 1]) {
      for (const k of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + s * r * 0.42, my - r * 0.02 + k * r * 0.05);
        ctx.lineTo(x + s * r * 0.78, my - r * 0.04 + k * r * 0.12);
        ctx.stroke();
      }
    }
  }
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + (i * Math.PI) / 5 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}
