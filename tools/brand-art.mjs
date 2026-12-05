// Builds every app icon and the Play feature graphic from the illustrated key art:
//   assets/art/icon.png     square artwork (>= 1024 px)  -> app icons (store, Android, iOS, web, profile picture)
//   assets/art/feature.png  ~2:1 artwork (>= 1024 px wide) -> Google Play feature graphic with the GOOMIX logo
// The feature graphic draws the logo with the game's font, so `npm run dev` must be running.
//   node tools/brand-art.mjs
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { withBrowser } from './cdp-lib.mjs';

const BASE = process.env.DEV_URL || 'http://localhost:5173';
const root = resolve(import.meta.dirname, '..');
const at = (p) => {
  const f = resolve(root, p);
  mkdirSync(dirname(f), { recursive: true });
  return f;
};
const ICON = resolve(root, 'assets/art/icon.png');
const res = 'android/app/src/main/res';

/** Square icon, fully opaque. alpha=false strips the channel (App Store refuses alpha). */
async function icon(size, file, alpha = true) {
  let img = sharp(ICON).resize(size, size, { kernel: 'lanczos3' }).flatten({ background: '#ff5fa8' });
  img = alpha ? img.ensureAlpha() : img.removeAlpha();
  await img.png({ compressionLevel: 9 }).toFile(at(file));
  console.log('✓', file);
}

/** Same artwork cut to a rounded square or a circle (legacy Android launcher icons). */
async function masked(size, file, round) {
  const r = round ? size / 2 : Math.round(size * 0.2);
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${r}" ry="${r}"/></svg>`);
  await sharp(ICON).resize(size, size, { kernel: 'lanczos3' }).ensureAlpha()
    .composite([{ input: mask, blend: 'dest-in' }]).png().toFile(at(file));
}

// --- store, web, social ---
await icon(512, 'store/google-play/icon-512.png');
await icon(1024, 'store/app-store/icon-1024.png', false);
await icon(192, 'public/icon-192.png');
await icon(512, 'public/icon-512.png');
await icon(1024, 'assets/icon-only.png', false);
await icon(1080, 'marketing/brand/profile-picture-1080.png', false);

// --- iOS (single 1024 universal icon) ---
await icon(1024, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', false);

// --- Android adaptive icon layers (108dp canvas, launchers show the middle 72dp) ---
// The artwork goes in the background layer at 75dp, so the mask only trims its outer ~2%;
// the margin is the artwork mirrored, which keeps the gradient seamless during launcher zoom.
{
  const S = 1024, inner = Math.round((S * 75) / 108), pad = (S - inner) / 2;
  await sharp(ICON).resize(inner, inner, { kernel: 'lanczos3' })
    .extend({ top: Math.floor(pad), bottom: Math.ceil(pad), left: Math.floor(pad), right: Math.ceil(pad), extendWith: 'mirror' })
    .removeAlpha().png().toFile(at('assets/icon-background.png'));
  await sharp({ create: { width: S, height: S, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .png().toFile(at('assets/icon-foreground.png'));
  console.log('✓ assets/icon-background.png + transparent icon-foreground.png');
  execFileSync(process.execPath, [resolve(root, 'tools/android-icons.mjs')], { stdio: 'inherit' });
}

// --- Android legacy icons (pre-Android 8 launchers) ---
for (const [d, px] of Object.entries({ ldpi: 36, mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
  await masked(px, `${res}/mipmap-${d}/ic_launcher.png`, false);
  await masked(px, `${res}/mipmap-${d}/ic_launcher_round.png`, true);
}
console.log('✓ legacy launcher icons');

// --- Google Play feature graphic 1024x500 (24-bit PNG, no alpha) ---
await withBrowser(async (b) => {
  await b.device(1024, 500, 1);
  await b.goto(`${BASE}/art.html?kind=feature-photo&w=1024&h=500&img=/assets/art/feature.png`, 300);
  await b.waitTitle('READY');
  const png = await b.screenshot();
  const file = 'store/google-play/feature-graphic-1024x500.png';
  await sharp(png).removeAlpha().png({ compressionLevel: 9 }).toFile(at(file));
  console.log('✓', file);
});
