// Builds a 1080x1350 share card (Instagram/TikTok friendly) of the player's result.
import { COLORS, type ColorId } from './colors';
import { drawBlob, roundRect } from './draw';
import { drawLogo } from './logo';
import { t, colorName, getLang } from './i18n';
import { save } from './storage';
import type { RunResult } from './game';

export async function buildShareCard(r: RunResult): Promise<string> {
  const W = 1080, H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
  g.addColorStop(0, '#ffe3ef');
  g.addColorStop(0.55, '#f0e2ff');
  g.addColorStop(1, '#d4ceff');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(120,80,200,0.07)';
  for (let y = 0; y < H; y += 44) for (let x = (y / 44) % 2 ? 22 : 0; x < W; x += 44) {
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  await Promise.all(['600', '700'].map((w) => document.fonts.load(`${w} 60px Fredoka`)));
  drawLogo(ctx, W / 2, 90, 780);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#3b2766';
  ctx.font = '600 50px Fredoka, sans-serif';
  const head = r.mode === 'daily' ? t('dailyComplete', { n: r.dailyNo }) : r.newBest ? t('newBest') : t('best');
  ctx.fillText(head, W / 2, 420);
  ctx.font = '700 190px Fredoka, sans-serif';
  ctx.lineWidth = 26;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';
  const sc = r.score.toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-US');
  ctx.strokeText(sc, W / 2, 560);
  const sg = ctx.createLinearGradient(W / 2 - 300, 0, W / 2 + 300, 0);
  sg.addColorStop(0, '#ff3d9a');
  sg.addColorStop(0.5, '#a65bff');
  sg.addColorStop(1, '#3b8cff');
  ctx.fillStyle = sg;
  ctx.fillText(sc, W / 2, 560);
  if (r.mode === 'daily') {
    ctx.font = '90px system-ui';
    ctx.fillText('⭐'.repeat(r.stars) + '☆'.repeat(3 - r.stars), W / 2, 690);
  }

  // blob family made this run
  const colors: ColorId[] = r.colors.length ? r.colors.slice(0, 6) : ['R', 'O', 'Y', 'G', 'B', 'P'];
  const n = colors.length;
  const baseY = 960;
  ctx.fillStyle = 'rgba(70,30,130,0.12)';
  ctx.beginPath();
  ctx.ellipse(W / 2, baseY + 110, 470, 40, 0, 0, Math.PI * 2);
  ctx.fill();
  colors.forEach((cls, i) => {
    const x = W / 2 + (i - (n - 1) / 2) * Math.min(170, 820 / n);
    const big = i % 2 === 0;
    drawBlob(ctx, { x, y: baseY + (big ? 0 : 30), r: big ? 92 : 74, cls, mood: 'happy', flatten: 0.07, pack: save.pack });
  });
  // stats
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  roundRect(ctx, 120, 1110, W - 240, 120, 60);
  ctx.fill();
  ctx.fillStyle = '#3b2766';
  ctx.font = '600 44px Fredoka, sans-serif';
  const madeName = r.colors.length ? colorName(r.colors[r.colors.length - 1]) : colorName('O');
  ctx.fillText(`${r.orders} ${t('orders')} · x${r.maxCombo} · ${madeName}`, W / 2, 1172);
  ctx.font = '600 38px Fredoka, sans-serif';
  ctx.fillStyle = COLORS.P.dark;
  ctx.fillText('#goomix  ·  Google Play & App Store', W / 2, 1290);
  return c.toDataURL('image/png');
}
