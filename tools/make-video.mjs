// Renders the 16 s vertical promo video (1080x1920, 30 fps) for TikTok / Reels / Shorts,
// frame by frame from the real game (deterministic stepping), then encodes it with ffmpeg.
//   npm run dev            (in another terminal)
//   node tools/make-video.mjs          -> marketing/video/goomix-promo-en.mp4 + -tr.mp4
//   node tools/make-video.mjs tr       -> only Turkish
import { mkdirSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { withBrowser } from './cdp-lib.mjs';

const BASE = process.env.DEV_URL || 'http://localhost:5173';
const root = resolve(import.meta.dirname, '..');
const outDir = resolve(root, 'marketing/video');
const FPS = 30;
const DURATION = 16;
const langs = process.argv[2] ? [process.argv[2]] : ['en', 'tr'];

const TEXT = {
  en: {
    hook: '<i style="color:#ff4d6d">Red</i> + <i style="color:#ffd23a">Yellow</i><br>= ?',
    answer: '<i style="color:#ff4d6d">Red</i> + <i style="color:#ffd23a">Yellow</i><br>= <i style="color:#ff9a2e">Orange!</i>',
    cap1: 'Mix 13 colors',
    cap2: 'Merge &amp; combo!',
    cta: 'Play free',
    sub: 'Link in bio',
  },
  tr: {
    hook: '<i style="color:#ff4d6d">Kırmızı</i> + <i style="color:#ffd23a">Sarı</i><br>= ?',
    answer: '<i style="color:#ff4d6d">Kırmızı</i> + <i style="color:#ffd23a">Sarı</i><br>= <i style="color:#ff9a2e">Turuncu!</i>',
    cap1: '13 rengi keşfet',
    cap2: 'Birleştir, kombo yap!',
    cta: 'Ücretsiz oyna',
    sub: 'Link profilde',
  },
};

const OVERLAY_CSS = `
#rec{position:fixed;inset:0;pointer-events:none;z-index:999;font-family:Fredoka,sans-serif}
#rec .txt{position:absolute;left:0;right:0;top:3.5%;text-align:center;font-weight:700;font-size:41px;line-height:1.08;color:#fff;
 text-shadow:4px 0 0 #3b2766,-4px 0 0 #3b2766,0 4px 0 #3b2766,0 -4px 0 #3b2766,3px 3px 0 #3b2766,-3px 3px 0 #3b2766,3px -3px 0 #3b2766,-3px -3px 0 #3b2766,0 7px 0 #3b2766,0 10px 22px rgba(60,20,110,.35)}
#rec .txt i{font-style:normal}
#rec .txt.pop{animation:none}
#rec .end{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;
 background:radial-gradient(circle at 50% 42%,rgba(255,255,255,.94),rgba(255,233,245,.9) 60%,rgba(232,220,255,.92));opacity:0}
#rec .end .logo{width:300px}
#rec .end .logo svg{width:100%;height:auto;display:block}
#rec .end .tag{margin-top:8px;font-weight:600;letter-spacing:.32em;color:#6b5a8e;font-size:15px}
#rec .end .cta{margin-top:30px;background:linear-gradient(180deg,#ff7cbc,#ff3d9a);color:#fff;font-weight:700;font-size:30px;
 padding:14px 36px;border-radius:999px;box-shadow:0 6px 0 #c41f72,0 14px 30px rgba(255,61,154,.35)}
#rec .end .sub{margin-top:22px;font-weight:600;color:#3b2766;font-size:19px}
`;

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

await withBrowser(async (b) => {
  for (const lang of langs) {
    const T = TEXT[lang];
    const frames = resolve(outDir, 'frames', lang);
    rmSync(frames, { recursive: true, force: true });
    mkdirSync(frames, { recursive: true });

    await b.device(360, 640, 3);
    await b.goto(`${BASE}/?shot=record&lang=${lang}`, 3000);
    await b.eval(`(() => {
      document.getElementById('ui').style.display = 'none';
      const st = document.createElement('style'); st.textContent = ${JSON.stringify(OVERLAY_CSS)}; document.head.appendChild(st);
      const logo = document.querySelector('.logo-wrap svg');
      const d = document.createElement('div'); d.id = 'rec';
      d.innerHTML = '<div class="txt"></div><div class="end"><div class="logo">' + (logo ? logo.outerHTML.replace(/id="([^"]+)"/g, 'id="$1-rec"').replace(/url\\(#([^)]+)\\)/g, 'url(#$1-rec)').replace(/href="#([^"]+)"/g, 'href="#$1-rec"') : '<b style="font-size:64px">GOOMIX</b>') +
        '</div><div class="tag">DROP · MIX · MERGE</div><div class="cta">${T.cta}</div><div class="sub">${T.sub}</div></div>';
      document.body.appendChild(d);
      const g0 = __goomix.game, hit = g0.landing(g0.dropX).blob;
      window.__rec = { g: g0, target: hit ? hit.id : -1, answered: false };
    })()`);

    const total = FPS * DURATION;
    for (let f = 0; f < total; f++) {
      const t = f / FPS;
      // game speed: 1x intro, 1.5x middle, 1x behind the end card
      const sub = t < 3.2 ? 2 : t < 12.5 ? 3 : 2;
      const txt = t < 3.4 ? 'HOOK' : t < 8 ? T.cap1 : t < 12.5 ? T.cap2 : '';
      const txtA = t < 3.4 ? 1 : t < 3.6 ? (t - 3.4) / 0.2 : t < 12.3 ? 1 : 1 - ease((t - 12.3) / 0.3);
      const endA = ease((t - 12.5) / 0.45);
      const scale = t >= 12.5 ? 0.9 + 0.1 * ease((t - 12.5) / 0.45) : 1;
      await b.eval(`(async () => {
        const r = window.__rec, g = r.g;
        if (${f} === ${Math.round(0.9 * FPS)}) { g.frozen = false; g.release(); g.frozen = true; }
        if (${f} === ${Math.round(2.6 * FPS)}) g.autoplay = true;
        g.frozen = false;
        for (let i = 0; i < ${sub}; i++) g.update(1 / 60);
        g.frozen = true;
        const tb = g.world.blobs.find((b) => b.id === r.target);
        if (!r.answered && (!tb || tb.cls !== 'R')) r.answered = true;
        const el = document.querySelector('#rec .txt');
        const want = ${JSON.stringify(txt)} === 'HOOK' ? (r.answered ? ${JSON.stringify(T.answer)} : ${JSON.stringify(T.hook)}) : ${JSON.stringify(txt)};
        if (el.innerHTML !== want) el.innerHTML = want;
        el.style.opacity = ${txtA.toFixed(3)};
        const end = document.querySelector('#rec .end');
        end.style.opacity = ${endA.toFixed(3)};
        end.style.transform = 'scale(${scale.toFixed(4)})';
        await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      })()`);
      const { data } = await b.send('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
      writeFileSync(resolve(frames, String(f).padStart(4, '0') + '.jpg'), Buffer.from(data, 'base64'));
      if (f % 60 === 0) console.log(`[${lang}] ${t.toFixed(0)}s`);
    }

    const out = resolve(outDir, `goomix-promo-${lang}.mp4`);
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-framerate', String(FPS), '-i', resolve(frames, '%04d.jpg'),
      '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo',
      '-shortest', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out,
    ]);
    // cover image (end card) for the post thumbnail
    copyFileSync(resolve(frames, String(Math.round(14 * FPS)).padStart(4, '0') + '.jpg'), resolve(outDir, `goomix-promo-cover-${lang}.jpg`));
    rmSync(frames, { recursive: true, force: true });
    console.log('✓', out);
  }
  rmSync(resolve(outDir, 'frames'), { recursive: true, force: true });
});
