// Store screenshot in the punchy "ad" style: a huge two-tone headline, the real game screenshot in a
// tilted phone, light rays, bubbles and glossy blobs behind it, and a gold-rimmed feature strip at
// the bottom that tells the screenshot's story with the game's own characters.
// Rendered by art.html?kind=frame (driven by tools/make-assets.mjs).
import { drawBlob, roundRect, star, type Mood } from './draw';
import type { ColorId } from './colors';
import type { PackId, ThemeId } from './storage';
import { THEMES } from './themes';
import { setLang, getLang, t, colorName, type Lang, type StrKey } from './i18n';

type Item =
  | { kind: 'blob'; cls: ColorId; r: number; pack?: PackId; mood?: Mood; label?: string }
  | { kind: 'sym'; text: string }
  | { kind: 'arrow' }
  | { kind: 'check'; r: number; label?: string }
  | { kind: 'star'; r: number; lift?: number; label?: string }
  | { kind: 'swatch'; bg: string[]; cls: ColorId; label?: string }
  | { kind: 'gap' };

const TAU = Math.PI * 2;
const INK = '#2a0f5c';
const GOLD = '#ffc93c';
const LABEL = '#ffd84a';

const PALETTES: Record<string, { bg: string[]; rays: number; glows: string[] }> = {
  '0': { bg: ['#ff86d6', '#c45cff', '#7a4cff'], rays: 0.16, glows: ['#ffffff66', '#ffd1f155'] },
  '1': { bg: ['#b06bff', '#7468ff', '#3fa9ff'], rays: 0.15, glows: ['#ffffff55', '#bfe8ff55'] },
  '2': { bg: ['#3a1a7a', '#1b0d47', '#0b0726'], rays: 0.08, glows: ['#ff4fd855', '#38e1ff40'] },
};

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function panelItems(id: string): Item[] {
  const L = (en: string, tr: string) => (getLang() === 'tr' ? tr : en);
  switch (id) {
    case 'mix':
      return [
        { kind: 'blob', cls: 'R', r: 44, label: colorName('R') },
        { kind: 'sym', text: '+' },
        { kind: 'blob', cls: 'Y', r: 44, label: colorName('Y') },
        { kind: 'sym', text: '=' },
        { kind: 'blob', cls: 'O', r: 56, mood: 'happy', label: colorName('O') + '!' },
      ];
    case 'colors':
      return (['BG', 'RP', 'YG', 'YO', 'RO', 'BP'] as ColorId[]).map((c) => ({ kind: 'blob', cls: c, r: 40, mood: 'happy', label: colorName(c) }));
    case 'orders':
      return [
        { kind: 'blob', cls: 'R', r: 34, label: '1/2' },
        { kind: 'arrow' },
        { kind: 'blob', cls: 'R', r: 48, mood: 'happy', label: '2/2' },
        { kind: 'arrow' },
        { kind: 'check', r: 42, label: L('DONE!', 'TAMAM!') },
      ];
    case 'grow':
      return [
        { kind: 'blob', cls: 'P', r: 22, label: L('MINI', 'MİNİ') },
        { kind: 'arrow' },
        { kind: 'blob', cls: 'P', r: 30 },
        { kind: 'arrow' },
        { kind: 'blob', cls: 'P', r: 41 },
        { kind: 'arrow' },
        { kind: 'blob', cls: 'P', r: 54, mood: 'happy', label: L('JUMBO!', 'DEV!') },
      ];
    case 'themes': {
      const list: Array<[ThemeId, ColorId]> = [['studio', 'RP'], ['night', 'BG'], ['mint', 'G'], ['sunset', 'O']];
      return list.map(([id, cls]) => ({ kind: 'swatch', bg: THEMES[id].bg, cls, label: t(('theme_' + id) as StrKey) }));
    }
    case 'score':
      return [
        { kind: 'star', r: 38 },
        { kind: 'star', r: 50, lift: 12, label: L('NEW RECORD!', 'YENİ REKOR!') },
        { kind: 'star', r: 38 },
      ];
    case 'skins': {
      const packs: PackId[] = ['classic', 'kitty', 'bunny', 'party', 'cool', 'crown'];
      const cols: ColorId[] = ['O', 'RP', 'B', 'Y', 'G', 'P'];
      return packs.map((pk, i) => ({ kind: 'blob', cls: cols[i], r: 40, pack: pk, mood: 'happy', label: t(('pack_' + pk) as StrKey) }));
    }
    case 'learn':
      return [
        { kind: 'blob', cls: 'R', r: 30, label: colorName('R') },
        { kind: 'sym', text: '+' },
        { kind: 'blob', cls: 'B', r: 30, label: colorName('B') },
        { kind: 'sym', text: '=' },
        { kind: 'blob', cls: 'P', r: 38, mood: 'happy', label: colorName('P') },
        { kind: 'gap' },
        { kind: 'blob', cls: 'B', r: 30, label: colorName('B') },
        { kind: 'sym', text: '+' },
        { kind: 'blob', cls: 'Y', r: 30, label: colorName('Y') },
        { kind: 'sym', text: '=' },
        { kind: 'blob', cls: 'G', r: 38, mood: 'happy', label: colorName('G') },
      ];
  }
  return [];
}

export async function storeFrame(ctx: CanvasRenderingContext2D, W: number, H: number, p: URLSearchParams) {
  setLang((p.get('lang') as Lang) ?? 'en');
  const img = new Image();
  img.src = p.get('img') ?? '';
  await img.decode();
  const caption = p.get('caption') ?? '';
  const pal = PALETTES[p.get('pal') ?? '0'] ?? PALETTES['0'];
  const n = Number(p.get('n') ?? 1);
  const deco = (p.get('deco') ?? 'R,Y,B,G').split(',') as ColorId[];
  const k = W / 1080;
  const rand = rng(hash(caption + n));

  // ---------- background ----------
  const bg = ctx.createLinearGradient(0, 0, W * 0.25, H);
  pal.bg.forEach((c, i) => bg.addColorStop(i / (pal.bg.length - 1), c));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glow = (x: number, y: number, r: number, c: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, c);
    g.addColorStop(1, c.slice(0, 7) + '00');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  };
  glow(W * 0.5, H * 0.12, W * 0.75, pal.glows[0]);
  glow(W * 0.1, H * 0.62, W * 0.6, pal.glows[1]);
  glow(W * 0.95, H * 0.5, W * 0.55, pal.glows[1]);

  // light rays fanning out from above the headline
  {
    const ox = W * 0.5, oy = -H * 0.06, len = H * 1.1;
    const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, len);
    g.addColorStop(0, `rgba(255,255,255,${pal.rays})`);
    g.addColorStop(0.55, `rgba(255,255,255,${pal.rays * 0.35})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    const rays = 16;
    for (let i = 0; i < rays; i++) {
      const a0 = Math.PI * 0.08 + (i / rays) * Math.PI * 0.84;
      const a1 = a0 + (Math.PI * 0.84) / rays * 0.5;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + Math.cos(a0) * len, oy + Math.sin(a0) * len);
      ctx.lineTo(ox + Math.cos(a1) * len, oy + Math.sin(a1) * len);
      ctx.closePath();
      ctx.fill();
    }
  }

  // bubbles + sparkles
  for (let i = 0; i < 30; i++) {
    const x = rand() * W, y = rand() * H, r = (6 + rand() * 30) * k;
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = Math.max(2, 2.6 * k);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.38, y - r * 0.4, r * 0.22, r * 0.13, -0.6, 0, TAU);
    ctx.fill();
  }
  const sparkle = (x: number, y: number, r: number) => {
    ctx.fillStyle = '#fff7cf';
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill();
  };
  for (let i = 0; i < 9; i++) sparkle(rand() * W, rand() * H * 0.9, (10 + rand() * 16) * k);

  // ---------- layout ----------
  const panelH = 262 * k;
  const panelY = H - 38 * k - panelH;
  const phoneTop = H * 0.272;
  // the strip hides the bottom of the phone (the booster bar), as in classic store art
  let Hs = panelY + 178 * k - phoneTop;
  let Ws = Hs * (img.width / img.height);
  if (Ws > W * 0.72) {
    Ws = W * 0.72;
    Hs = Ws / (img.width / img.height);
  }
  const pcx = W / 2, pcy = phoneTop + Hs / 2;
  const angle = ((n % 2 ? -1 : 1) * 3.2 * Math.PI) / 180;

  // glossy blobs floating behind the phone
  const back: Array<[number, number, number]> = [[0.07, 0.5, 74], [0.95, 0.36, 58]];
  back.forEach(([x, y, r], i) => drawBlob(ctx, { x: W * x, y: H * y, r: r * k, cls: deco[i % deco.length], mood: 'happy', lookX: x < 0.5 ? 0.6 : -0.6 }));

  // ---------- headline ----------
  const lines = caption.split('|');
  const fitFont = (text: string, size: number, maxW: number) => {
    ctx.font = `700 ${size}px Fredoka`;
    const w = ctx.measureText(text).width;
    return w > maxW ? (size * maxW) / w : size;
  };
  const headline = (text: string, y: number, size: number, fill: string | CanvasGradient, tilt: number) => {
    ctx.save();
    ctx.translate(W / 2, y);
    ctx.rotate(tilt);
    ctx.font = `700 ${size}px Fredoka`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    // extruded "3D" back + soft shadow
    ctx.shadowColor = 'rgba(25,0,60,0.45)';
    ctx.shadowBlur = size * 0.25;
    ctx.shadowOffsetY = size * 0.12;
    ctx.lineWidth = size * 0.2;
    ctx.strokeStyle = '#1a0640';
    ctx.strokeText(text, 0, size * 0.07);
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = INK;
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = fill;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  const l1 = lines.length > 1 ? lines[0] : '';
  const l2 = lines.length > 1 ? lines[1] : lines[0];
  const maxW = W - 100 * k;
  const s1 = fitFont(l1, 104 * k, maxW);
  const s2 = fitFont(l2, 170 * k, maxW);
  const y2 = H * 0.072 + 104 * k * 0.55 + s2 * 0.62 + 18 * k;
  if (l1) headline(l1, H * 0.072 + 104 * k * 0.3, s1, '#ffffff', 0);
  const yg = ctx.createLinearGradient(0, -s2 * 0.42, 0, s2 * 0.38); // local to the headline's translate
  yg.addColorStop(0, '#fff27a');
  yg.addColorStop(0.5, '#ffd21f');
  yg.addColorStop(1, '#ff9d0a');
  headline(l2, y2, s2, yg, (-1.8 * Math.PI) / 180);

  // ---------- phone ----------
  {
    const b = 20 * k, R = Ws * 0.1;
    ctx.save();
    ctx.translate(pcx, pcy);
    ctx.rotate(angle);
    ctx.save();
    ctx.shadowColor = 'rgba(20,0,60,0.5)';
    ctx.shadowBlur = 70 * k;
    ctx.shadowOffsetY = 34 * k;
    ctx.fillStyle = '#130b2c';
    roundRect(ctx, -Ws / 2 - b, -Hs / 2 - b, Ws + 2 * b, Hs + 2 * b, R + b);
    ctx.fill();
    ctx.restore();
    const rim = ctx.createLinearGradient(-Ws / 2, -Hs / 2, Ws / 2, Hs / 2);
    rim.addColorStop(0, '#a493e8');
    rim.addColorStop(0.5, '#3b2d70');
    rim.addColorStop(1, '#8f7ed8');
    ctx.lineWidth = 5 * k;
    ctx.strokeStyle = rim;
    roundRect(ctx, -Ws / 2 - b, -Hs / 2 - b, Ws + 2 * b, Hs + 2 * b, R + b);
    ctx.stroke();
    ctx.fillStyle = '#2b2054';
    roundRect(ctx, Ws / 2 + b - 1 * k, -Hs * 0.24, 8 * k, 130 * k, 4 * k);
    ctx.fill();
    roundRect(ctx, Ws / 2 + b - 1 * k, -Hs * 0.24 + 160 * k, 8 * k, 80 * k, 4 * k);
    ctx.fill();
    ctx.save();
    roundRect(ctx, -Ws / 2, -Hs / 2, Ws, Hs, R);
    ctx.clip();
    ctx.drawImage(img, -Ws / 2, -Hs / 2, Ws, Hs);
    const glare = ctx.createLinearGradient(-Ws / 2, -Hs / 2, Ws * 0.1, Hs * 0.05);
    glare.addColorStop(0, 'rgba(255,255,255,0.13)');
    glare.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glare;
    ctx.fillRect(-Ws / 2, -Hs / 2, Ws, Hs);
    ctx.restore();
    ctx.fillStyle = '#0a0616';
    ctx.beginPath();
    ctx.arc(0, -Hs / 2 + 15 * k, 8 * k, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // blobs popping out in front of the phone edges
  const front: Array<[number, number, number]> = [[0.89, 0.72, 50], [0.1, 0.8, 42]];
  front.forEach(([x, y, r], i) => drawBlob(ctx, { x: W * x, y: H * y, r: r * k, cls: deco[(i + 2) % deco.length], mood: i ? 'wow' : 'happy', lookX: x < 0.5 ? 0.7 : -0.7, lookY: -0.4 }));
  sparkle(W * 0.83, H * 0.66, 22 * k);
  sparkle(W * 0.17, H * 0.75, 16 * k);

  // ---------- feature strip ----------
  const px = 44 * k, pw = W - 88 * k;
  ctx.save();
  ctx.shadowColor = 'rgba(15,0,45,0.55)';
  ctx.shadowBlur = 40 * k;
  ctx.shadowOffsetY = 16 * k;
  const pg = ctx.createLinearGradient(0, panelY, 0, panelY + panelH);
  pg.addColorStop(0, '#34196e');
  pg.addColorStop(1, '#1a0b42');
  ctx.fillStyle = pg;
  roundRect(ctx, px, panelY, pw, panelH, 46 * k);
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = 7 * k;
  ctx.strokeStyle = GOLD;
  roundRect(ctx, px, panelY, pw, panelH, 46 * k);
  ctx.stroke();
  ctx.lineWidth = 2 * k;
  ctx.strokeStyle = 'rgba(255,236,170,0.45)';
  roundRect(ctx, px + 10 * k, panelY + 10 * k, pw - 20 * k, panelH - 20 * k, 38 * k);
  ctx.stroke();

  drawPanel(ctx, panelItems(p.get('panel') ?? ''), px, panelY, pw, panelH, k);
}

function outlined(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, fill: string) {
  ctx.font = `700 ${size}px Fredoka`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.22;
  ctx.strokeStyle = '#12052e';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function drawPanel(ctx: CanvasRenderingContext2D, items: Item[], px: number, py: number, pw: number, ph: number, k: number) {
  const labelSize = 30;
  const up = getLang() === 'tr' ? 'tr-TR' : 'en-US';
  items = items.map((it) => ('label' in it && it.label ? { ...it, label: it.label.toLocaleUpperCase(up) } : it));
  ctx.font = `700 ${labelSize}px Fredoka`;
  const widthOf = (it: Item) => {
    const lw = 'label' in it && it.label ? ctx.measureText(it.label).width + 34 : 0;
    switch (it.kind) {
      case 'blob': return Math.max(it.r * 2.3, lw);
      case 'check': return Math.max(it.r * 2.3, lw);
      case 'star': return Math.max(it.r * 2.2, lw);
      case 'swatch': return Math.max(130, lw);
      case 'sym': return 52;
      case 'arrow': return 40;
      case 'gap': return 46;
    }
  };
  const widths = items.map(widthOf);
  const total = widths.reduce((a, b) => a + b, 0);
  const s = Math.min(k * 1.28, (pw - 70 * k) / total);
  const base = py + ph * 0.66;
  const labelY = py + ph * 0.845;
  let x = px + (pw - total * s) / 2;
  items.forEach((it, i) => {
    const w = widths[i] * s;
    const cx = x + w / 2;
    x += w;
    switch (it.kind) {
      case 'blob':
        drawBlob(ctx, { x: cx, y: base - it.r * s * 0.95, r: it.r * s, cls: it.cls, pack: it.pack, mood: it.mood ?? 'idle', flatten: 0.05 });
        break;
      case 'sym':
        outlined(ctx, it.text, cx, base - 44 * s, 64 * s, LABEL);
        break;
      case 'arrow': {
        const ay = base - 44 * s, aw = 24 * s, ah = 32 * s;
        ctx.fillStyle = LABEL;
        ctx.strokeStyle = '#12052e';
        ctx.lineWidth = 4 * s;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - aw / 2, ay - ah / 2);
        ctx.lineTo(cx + aw / 2, ay);
        ctx.lineTo(cx - aw / 2, ay + ah / 2);
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
        break;
      }
      case 'check': {
        const r = it.r * s, cy = base - r * 0.95;
        ctx.fillStyle = '#2fcc63';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 6 * s;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.lineWidth = 11 * s;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.42, cy + r * 0.02);
        ctx.lineTo(cx - r * 0.1, cy + r * 0.34);
        ctx.lineTo(cx + r * 0.46, cy - r * 0.32);
        ctx.stroke();
        break;
      }
      case 'star': {
        const r = it.r * s, cy = base - r * 0.9 - (it.lift ?? 0) * s;
        const g = ctx.createLinearGradient(0, cy - r, 0, cy + r);
        g.addColorStop(0, '#fff3a0');
        g.addColorStop(1, '#ffb21f');
        star(ctx, cx, cy, r, 0);
        ctx.lineJoin = 'round';
        ctx.lineWidth = 8 * s;
        ctx.strokeStyle = '#12052e';
        ctx.stroke();
        ctx.fillStyle = g;
        ctx.fill();
        break;
      }
      case 'swatch': {
        const sz = 100 * s, sy = base - sz - 6 * s;
        const g = ctx.createLinearGradient(cx - sz / 2, sy, cx + sz / 2, sy + sz);
        it.bg.forEach((c, j) => g.addColorStop(j / (it.bg.length - 1), c));
        ctx.fillStyle = g;
        roundRect(ctx, cx - sz / 2, sy, sz, sz, 26 * s);
        ctx.fill();
        ctx.lineWidth = 5 * s;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        drawBlob(ctx, { x: cx, y: sy + sz * 0.56, r: 26 * s, cls: it.cls, mood: 'happy' });
        break;
      }
      case 'gap':
        break;
    }
    if ('label' in it && it.label) outlined(ctx, it.label, cx, labelY, labelSize * s, LABEL);
  });
}
