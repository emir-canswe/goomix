// Writes full-resolution Android adaptive icon layers (108dp per density) from
// assets/icon-foreground.png + assets/icon-background.png, without the extra 16.7% inset
// that @capacitor/assets adds (our foreground art is already drawn inside the 66dp safe zone).
// Also drops landscape splash images (portrait-only app).
// Run after `npx capacitor-assets generate`.  Usage: node tools/android-icons.mjs
import { readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';

const root = resolve(import.meta.dirname, '..');
const res = resolve(root, 'android/app/src/main/res');
const DENS = { ldpi: 0.75, mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

for (const [d, k] of Object.entries(DENS)) {
  const px = Math.round(108 * k);
  for (const [src, name] of [
    ['assets/icon-foreground.png', 'ic_launcher_foreground'],
    ['assets/icon-background.png', 'ic_launcher_background'],
  ]) {
    await sharp(resolve(root, src)).resize(px, px, { kernel: 'lanczos3' }).png().toFile(resolve(res, `mipmap-${d}/${name}.png`));
  }
  console.log('✓', d, px + 'px');
}

const xml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
`;
writeFileSync(resolve(res, 'mipmap-anydpi-v26/ic_launcher.xml'), xml);
writeFileSync(resolve(res, 'mipmap-anydpi-v26/ic_launcher_round.xml'), xml);
console.log('✓ adaptive icon xml');

// the app is portrait-only: landscape splash variants are never used (saves ~4.5 MB)
for (const d of readdirSync(res)) {
  if (d.startsWith('drawable-land')) {
    rmSync(resolve(res, d), { recursive: true, force: true });
    console.log('- removed', d);
  }
}
