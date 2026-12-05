// Dev-only page (art.html) that paints brand assets with the game's own renderer:
// app icons, adaptive icon layers, splash, Play feature graphic, store screenshot frames,
// social media images. Driven by tools/make-assets.mjs.
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import { drawBlob, roundRect, star } from './draw';
import { drawLogo } from './logo';
import { storeFrame } from './art-frame';
import type { ColorId } from './colors';

const p = new URLSearchParams(location.search);
const kind = p.get('kind') ?? 'icon';
const W = Number(p.get('w') ?? 1024);
const H = Number(p.get('h') ?? W);
const cv = document.getElementById('art') as HTMLCanvasElement;
cv.width = W;
cv.height = H;
cv.style.width = W + 'px';
cv.style.height = H + 'px';
const ctx = cv.getContext('2d')!;

function bgGradient(x0: number, y0: number, x1: number, y1: number, stops: string[]) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function dots(step: number, r: number, color: string) {
  ctx.fillStyle = color;
  for (let y = 0; y < H + step; y += step) {
    for (let x = (Math.round(y / step) % 2) * step * 0.5; x < W + step; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function glowCircle(x: number, y: number, r: number, color: string) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function shadow(x: number, y: number, rx: number, ry: number, a = 0.22) {
  ctx.fillStyle = `rgba(60,10,110,${a})`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

const ICON_BG = ['#ff8fc4', '#ff5fa8', '#9a5bff'];

function iconBackground() {
  bgGradient(0, 0, W * 0.6, H, ICON_BG);
  glowCircle(W * 0.3, H * 0.25, W * 0.6, '#ffd6ecaa');
  dots(W / 14, W / 230, 'rgba(255,255,255,0.18)');
}

/** The three-blob mascot group: Red + Yellow becoming Orange. s = scale (1 = fits adaptive safe zone). */
function mascots(cx: number, cy: number, s: number) {
  // asymmetric diagonal group: a yellow drop falling in, a red buddy sitting in front
  shadow(cx - 20 * s, cy + 222 * s, 230 * s, 34 * s, 0.25);
  // falling drip trail of the yellow drop
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (const [x, y, r] of [[226, -330, 12], [214, -296, 8], [236, -280, 6]] as const) {
    ctx.beginPath();
    ctx.arc(cx + x * s, cy + y * s, r * s, 0, Math.PI * 2);
    ctx.fill();
  }
  drawBlob(ctx, { x: cx + 166 * s, y: cy - 176 * s, r: 82 * s, cls: 'Y', mood: 'happy', sq: -0.08, w3: 0.02 });
  drawBlob(ctx, { x: cx - 8 * s, y: cy + 30 * s, r: 196 * s, cls: 'O', mood: 'happy', flatten: 0.06, sq: 0.02 });
  drawBlob(ctx, { x: cx - 168 * s, y: cy + 140 * s, r: 92 * s, cls: 'R', mood: 'idle', lookX: 0.6, lookY: -0.8, flatten: 0.07 });
  // sparkles
  ctx.fillStyle = '#fff';
  for (const [x, y, r] of [[-150, -170, 28], [250, 40, 18], [-40, -250, 15]] as const) {
    star(ctx, cx + x * s, cy + y * s, r * s, 0.2);
    ctx.fill();
  }
}

async function main() {
  await Promise.all(['500', '600', '700'].map((w) => document.fonts.load(`${w} 100px Fredoka`)));
  await document.fonts.ready;
  if (kind === 'icon') {
    // full app icon (iOS 1024 / Play 512): no transparency
    iconBackground();
    mascots(W / 2, H * 0.52, W / 1024 * 1.28);
  } else if (kind === 'icon-fg') {
    // Android adaptive foreground: transparent, content inside the 66% safe circle
    ctx.clearRect(0, 0, W, H);
    mascots(W / 2, H * 0.53, W / 1024 * 0.86);
  } else if (kind === 'icon-bg') {
    iconBackground();
  } else if (kind === 'splash' || kind === 'splash-dark') {
    const dark = kind === 'splash-dark';
    bgGradient(0, 0, W * 0.4, H, dark ? ['#24124a', '#140b33', '#0a0720'] : ['#ffe9f1', '#f3e4ff', '#dcd6ff']);
    dots(48, 4, dark ? 'rgba(160,140,255,0.08)' : 'rgba(120,80,200,0.06)');
    const s = Math.min(W, H) / 2732;
    drawLogo(ctx, W / 2, H / 2 - 260 * s, 1100 * s);
    const by = H / 2 + 260 * s;
    (['R', 'O', 'Y', 'G', 'B', 'P'] as ColorId[]).forEach((c, i) => {
      drawBlob(ctx, { x: W / 2 + (i - 2.5) * 150 * s, y: by + (i % 2 ? 18 : 0) * s, r: 58 * s, cls: c, mood: 'happy' });
    });
  } else if (kind === 'feature') {
    // Google Play feature graphic 1024x500
    bgGradient(0, 0, W, H, ['#ffe3ef', '#f1e1ff', '#d6d0ff']);
    glowCircle(W * 0.78, H * 0.5, H * 0.9, '#ffb8dccc');
    dots(30, 2.6, 'rgba(120,80,200,0.08)');
    drawLogo(ctx, W * 0.33, H * 0.17, W * 0.56);
    ctx.font = '600 34px Fredoka';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#3b2766';
    ctx.fillText('Drop · Mix · Merge!', W * 0.33, H * 0.78);
    shadow(W * 0.79, H * 0.87, 205, 24);
    drawBlob(ctx, { x: W * 0.79, y: H * 0.6, r: 126, cls: 'O', mood: 'happy', flatten: 0.06, pack: 'party' });
    drawBlob(ctx, { x: W * 0.645, y: H * 0.77, r: 58, cls: 'R', mood: 'idle', lookX: 0.6, lookY: -0.6, flatten: 0.07, pack: 'kitty' });
    drawBlob(ctx, { x: W * 0.935, y: H * 0.78, r: 54, cls: 'Y', mood: 'happy', flatten: 0.07, pack: 'bunny' });
  } else if (kind === 'feature-photo') {
    // Google Play feature graphic from the illustrated key art (assets/art/feature.png):
    // the art leaves its left side open for the wordmark.
    const img = new Image();
    img.src = p.get('img') ?? '';
    await img.decode();
    const s = W / img.width;
    ctx.drawImage(img, 0, 0, W, img.height * s); // 2:1 art -> crop the bottom few px
    const cx = W * 0.215;
    glowCircle(cx, H * 0.46, W * 0.25, '#ffffff4d');
    drawLogo(ctx, cx, H * 0.29, W * 0.37);
    // tagline chip
    const label = 'DROP · MIX · MERGE';
    ctx.font = '600 21px Fredoka';
    ctx.letterSpacing = '4px';
    const tw = ctx.measureText(label).width;
    const cw = tw + 40, ch = 38, cy = H * 0.65;
    ctx.fillStyle = 'rgba(59,29,110,0.25)';
    roundRect(ctx, cx - cw / 2, cy - ch / 2 + 4, cw, ch, ch / 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    roundRect(ctx, cx - cw / 2, cy - ch / 2, cw, ch, ch / 2);
    ctx.fill();
    ctx.fillStyle = '#5a2d9c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx + 2, cy + 1);
    ctx.letterSpacing = '0px';
  } else if (kind === 'frame') {
    await storeFrame(ctx, W, H, p);
  } else if (kind === 'social') {
    // profile picture 1080x1080 (round-crop safe)
    iconBackground();
    mascots(W / 2, H * 0.54, W / 1024 * 1.05);
  } else if (kind === 'banner') {
    // YouTube channel art 2560x1440 (safe area 1546x423 in the middle)
    bgGradient(0, 0, W, H, ['#ffe3ef', '#f1e1ff', '#d6d0ff']);
    dots(56, 5, 'rgba(120,80,200,0.07)');
    drawLogo(ctx, W / 2, H / 2 - 190, 1000);
    const colors: ColorId[] = ['R', 'RO', 'O', 'YO', 'Y', 'YG', 'G', 'BG', 'B', 'BP', 'P', 'RP'];
    colors.forEach((c, i) => {
      const x = 180 + i * ((W - 360) / 11);
      drawBlob(ctx, { x, y: H - 210 + (i % 2) * 30, r: 70, cls: c, mood: i % 3 ? 'idle' : 'happy' });
    });
  }
  document.title = 'READY';
}

void main();
