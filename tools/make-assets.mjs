// Generates every brand / store asset from code (needs `npm run dev` running):
//   node tools/make-assets.mjs            -> splash, YouTube banner, store screenshots
//   node tools/make-assets.mjs icons      -> only splash/banner
//   node tools/make-assets.mjs shots      -> only store screenshots
// App icons, profile picture and the Play feature graphic come from the illustrated key art in
// assets/art/ via tools/brand-art.mjs (run it after capacitor-assets, which would overwrite icons).
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { withBrowser } from './cdp-lib.mjs';

const BASE = process.env.DEV_URL || 'http://localhost:5173';
const only = process.argv[2];
const root = resolve(import.meta.dirname, '..');
const out = (p) => {
  const f = resolve(root, p);
  mkdirSync(resolve(f, '..'), { recursive: true });
  return f;
};

const ART = [
  ['splash', 2732, 2732, 'assets/splash.png'],
  ['splash-dark', 2732, 2732, 'assets/splash-dark.png'],
  ['banner', 2560, 1440, 'marketing/brand/youtube-banner-2560x1440.png'],
];

// [scene, headline EN, headline TR, feature strip, background palette, floating blob colors]
// Headlines: "small white line|BIG YELLOW LINE".
const SHOTS = [
  ['game', 'MIX COLORS|LIKE PAINT!', 'RENKLERİ|KARIŞTIR!', 'mix', 0, 'R,Y,O,B'],
  ['newcolor', 'DISCOVER|13 COLORS!', '13 RENGİ|KEŞFET!', 'colors', 1, 'BG,RP,YG,P'],
  ['orders', 'FILL THE|ORDERS!', 'SİPARİŞLERİ|TAMAMLA!', 'orders', 0, 'R,G,P,Y'],
  ['home', 'SQUISHY|& SO CUTE!', 'YUMUŞACIK|VE SEVİMLİ!', 'grow', 1, 'O,Y,R,B'],
  ['night', 'RELAX WITH|COZY THEMES', 'RAHATLATICI|TEMALAR!', 'themes', 2, 'BG,P,B,RP'],
  ['gameover', 'BEAT YOUR|HIGH SCORE!', 'REKORUNU|KIR!', 'score', 1, 'Y,O,G,R'],
  ['shop', 'DRESS UP|YOUR BLOBS!', 'LEKELERİNİ|GİYDİR!', 'skins', 0, 'P,B,Y,RP'],
  ['book', 'LEARN COLORS|WHILE PLAYING', 'OYNARKEN|RENK ÖĞREN!', 'learn', 1, 'G,P,O,B'],
];

const DEVICES = [
  // Apple 6.9"/6.7" display: 1290 x 2796 (required)
  { id: 'app-store', w: 430, h: 932, dpr: 3 },
  // Google Play phone: 1080 x 1920 (16:9, safe for all requirements)
  { id: 'google-play', w: 360, h: 640, dpr: 3 },
];

await withBrowser(async (b) => {
  if (!only || only === 'icons') {
    for (const [kind, w, h, file, transparent] of ART) {
      await b.device(w, h, 1);
      if (transparent) await b.transparent();
      else await b.send('Emulation.setDefaultBackgroundColorOverride', {});
      await b.goto(`${BASE}/art.html?kind=${kind}&w=${w}&h=${h}`, 300);
      await b.waitTitle('READY');
      writeFileSync(out(file), await b.screenshot());
      console.log('✓', file);
    }
    await b.send('Emulation.setDefaultBackgroundColorOverride', {});
  }
  if (!only || only === 'shots') {
    // start clean so renamed / reordered shots leave no stale files behind
    for (const dev of DEVICES) for (const lang of ['en', 'tr']) rmSync(resolve(root, `store/${dev.id}/screenshots-${lang}`), { recursive: true, force: true });
    for (const dev of DEVICES) {
      for (const lang of ['en', 'tr']) {
        for (const [scene] of SHOTS) {
          await b.device(dev.w, dev.h, dev.dpr);
          const extra = { shop: '&pack=kitty', book: '&pack=bunny', newcolor: '&theme=sunset', orders: '&theme=mint', night: '&theme=night' }[scene] ?? '';
          const wait = scene === 'gameover' ? 3200 : 2600;
          await b.goto(`${BASE}/?shot=${scene}&lang=${lang}${extra}`, wait);
          writeFileSync(out(`store/raw/${dev.id}-${lang}-${scene}.png`), await b.screenshot());
        }
      }
      // compose framed screenshots
      const W = dev.w * dev.dpr;
      const H = dev.h * dev.dpr;
      for (const lang of ['en', 'tr']) {
        let n = 1;
        for (const [scene, capEn, capTr, panel, pal, deco] of SHOTS) {
          const cap = lang === 'en' ? capEn : capTr;
          await b.device(W, H, 1);
          const img = `/store/raw/${dev.id}-${lang}-${scene}.png`;
          await b.goto(`${BASE}/art.html?kind=frame&w=${W}&h=${H}&img=${encodeURIComponent(img)}&caption=${encodeURIComponent(cap)}&panel=${panel}&pal=${pal}&deco=${deco}&lang=${lang}&n=${n}`, 300);
          await b.waitTitle('READY');
          const file = `store/${dev.id}/screenshots-${lang}/${String(n).padStart(2, '0')}-${scene}.png`;
          writeFileSync(out(file), await b.screenshot());
          console.log('✓', file);
          n++;
        }
      }
    }
  }
});
