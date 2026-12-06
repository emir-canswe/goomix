import '@fontsource/fredoka/400.css';
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import './style.css';
import { Game, ORDER_SLOTS, asSnapshot, type GameEvents, type Mode, type Power, type RunResult } from './game';
import { Renderer } from './render';
import { UI, type Actions } from './ui';
import { audio } from './audio';
import { loadSave, save, persist, flush, disablePersist, getRun, setRun } from './storage';
import { detectLang, setLang, t } from './i18n';
import { initAds, showRewarded, maybeInterstitial, noteGameFinished, showBanner, hideBanner } from './ads';
import { initNative, haptic, hideSplash, exitApp, shareImage, setStatusStyle, isNative } from './native';
import { buildShareCard } from './share';
import { todayKey } from './rng';
import { THEMES } from './themes';
import { ICON } from './icons';
import type { ColorId } from './colors';

async function boot() {
  await loadSave();
  if (new URLSearchParams(location.search).has('shot')) disablePersist();
  setLang(save.settings.lang ?? detectLang());
  audio.sfxOn = save.settings.sfx;
  audio.musicOn = save.settings.music;
  if (isNative) document.body.classList.add('native');

  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const renderer = new Renderer(canvas);
  const game = new Game();
  let screen: 'home' | 'game' = 'home';
  let saveTimer = 0;

  const events: GameEvents = {
    onLevel: () => ui.updateSub(),
    onDrops: () => ui.updateSub(),
    onHaptic: (k) => haptic(k),
    onOver: (r) => onGameOver(r),
    onEnd: () => setRun(game.mode, null),
    onOrderProgress: (o) => {
      if (save.tips.includes('grow')) return;
      const slot = ORDER_SLOTS[o.slot];
      const p = renderer.toScreen(slot.x, slot.y + 64);
      ui.coach('grow', t('tipGrow', { have: o.best, need: o.need }), p.x, p.y);
    },
    onOrderDone: (o) => {
      if (save.tips.includes('done')) return;
      const slot = ORDER_SLOTS[o.slot];
      const p = renderer.toScreen(slot.x, slot.y + 64);
      setTimeout(() => ui.coach('done', t('tipDone'), p.x, p.y), 700);
    },
  };

  /** first real game: point at the order cards once */
  function ordersTip() {
    if (save.tips.includes('orders')) return;
    setTimeout(() => {
      if (screen !== 'game') return;
      const p = renderer.toScreen(360, ORDER_SLOTS[1].y + 64);
      ui.coach('orders', t('tipOrders'), p.x, p.y);
    }, 500);
  }

  /** Title screen: the game sits idle (nothing simulated or drawn behind the hero scene). */
  function idleForHome() {
    game.demo = true;
    game.autoplay = false;
    game.ev = {};
    audio.quiet = true;
    game.world.clear();
    game.fx.clear();
    game.state = 'ready';
  }

  /** Remember the run in progress, so the next launch continues it. */
  function storeRun() {
    if (screen !== 'game' || game.demo) return;
    const snap = game.snapshot();
    if (snap) setRun(game.mode, snap);
  }

  /** Continues the saved run of that mode, unless fresh is set (restart / play again). */
  function startGame(mode: Mode, fresh = false) {
    game.demo = false;
    audio.quiet = false;
    audio.unlock();
    game.ev = events;
    game.autoplay = false;
    const snap = fresh ? null : asSnapshot(getRun(mode));
    if (snap) game.restore(snap);
    else {
      setRun(mode, null);
      game.start(mode);
    }
    saveTimer = 0;
    screen = 'game';
    ui.showScreen('game');
    renderer.setHome(false);
    void hideBanner();
    if (!save.tutorialDone) {
      game.state = 'paused';
      ui.openTutorial(true, () => {
        if (game.state === 'paused') game.state = 'playing';
        ordersTip();
      });
    } else ordersTip();
  }

  function measureHome() {
    const logo = document.querySelector('.logo-wrap') as HTMLElement | null;
    const bottom = document.querySelector('.best-line') as HTMLElement | null;
    if (!logo || !bottom) return;
    renderer.setHomeRegion(logo.getBoundingClientRect().bottom - 6, bottom.getBoundingClientRect().top - 4);
  }

  function goHome() {
    storeRun();
    screen = 'home';
    ui.showScreen('home');
    renderer.setHome(true);
    requestAnimationFrame(measureHome);
    idleForHome();
    void showBanner();
  }

  function onGameOver(r: RunResult) {
    noteGameFinished();
    if (r.mode === 'daily') {
      const today = todayKey();
      if (save.streak.last !== today) {
        const yesterday = todayKey(new Date(Date.now() - 86400000));
        save.streak.count = save.streak.last === yesterday ? save.streak.count + 1 : 1;
        save.streak.last = today;
        const reward = Math.min(60, 10 + save.streak.count * 5);
        save.coins += reward;
        persist();
        setTimeout(() => ui.toast(t('streakReward', { n: reward }), ICON.flame), 1400);
      }
    }
    ui.openGameOver(r);
  }

  function applySettings() {
    audio.setMusic(save.settings.music);
    audio.setSfx(save.settings.sfx);
    setStatusStyle(THEMES[save.theme].statusDark);
    document.body.dataset.theme = save.theme;
    ui.showScreen(screen);
  }

  const actions: Actions = {
    play: (mode, fresh) => startGame(mode, fresh),
    pause: () => {
      if (screen !== 'game' || game.state !== 'playing') return;
      game.state = 'paused';
      game.aiming = false;
      storeRun();
      ui.openPause();
    },
    resume: () => {
      ui.closeModal();
      if (game.state === 'paused') game.state = 'playing';
    },
    restart: () => startGame(game.mode, true),
    home: () => goHome(),
    power: (p: Power) => void usePower(p),
    revive: async () => {
      const ok = await showRewarded();
      if (ok) {
        ui.closeModal();
        game.revive();
        ui.updateHud(true);
      }
      return ok;
    },
    doubleCoins: () => showRewarded(),
    share: (r) => {
      void buildShareCard(r).then((url) => {
        const text = r.mode === 'daily'
          ? t('shareDaily', { n: r.dailyNo, score: r.score.toLocaleString(), stars: '⭐'.repeat(r.stars) })
          : t('shareText', { score: r.score.toLocaleString() });
        return shareImage(url, text);
      });
    },
    rewardAd: () => showRewarded(),
    settingsChanged: () => applySettings(),
    afterGameOver: (next) => {
      void maybeInterstitial().then(() => (next === 'again' ? startGame(game.mode, true) : goHome()));
    },
  };

  async function usePower(p: Power) {
    if (game.state !== 'playing' || game.autoplay) return;
    if (game.current.kind === p) return;
    const free = save.inv[p] > 0;
    if (!free) {
      game.state = 'paused';
      const ok = await showRewarded();
      game.state = 'playing';
      if (!ok) {
        ui.toast(t('adFailed'));
        return;
      }
    }
    const commit = () => {
      if (free) save.inv[p]--;
      persist();
      ui.refreshPowers();
    };
    if (p === 'pick') {
      game.state = 'paused';
      let picked = false;
      ui.openPick(
        (c: ColorId) => {
          picked = true;
          game.usePower('pick', c);
          commit();
        },
        () => {
          if (!picked && !free) {
            save.inv.pick++;
            persist();
            ui.refreshPowers();
          }
          if (game.state === 'paused') game.state = 'playing';
        },
      );
    } else {
      game.usePower(p);
      commit();
    }
  }

  const ui = new UI(document.getElementById('ui') as HTMLElement, game, actions);

  // ---------- input ----------
  const aimFrom = (e: PointerEvent) => {
    const p = renderer.toWorld(e.clientX, e.clientY);
    game.setAim(p.x);
  };
  const canAim = () => screen === 'game' && !ui.isModalOpen() && game.state === 'playing' && !game.autoplay;
  canvas.addEventListener('pointerdown', (e) => {
    audio.unlock();
    if (!canAim()) return;
    game.aiming = true;
    aimFrom(e);
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!canAim()) return;
    if (game.aiming || e.pointerType === 'mouse') aimFrom(e);
  });
  const end = () => {
    if (!game.aiming) return;
    game.aiming = false;
    if (canAim()) game.release();
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', () => (game.aiming = false));
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!ui.back() && screen === 'game') actions.pause();
    } else if ((e.key === ' ' || e.key === 'Enter') && canAim()) game.release();
    else if (e.key === 'ArrowLeft' && canAim()) game.setAim(game.aimX - 30);
    else if (e.key === 'ArrowRight' && canAim()) game.setAim(game.aimX + 30);
  });
  window.addEventListener('resize', () => {
    renderer.resize();
    if (screen === 'home') requestAnimationFrame(measureHome);
  });

  await initNative({
    onBack: () => {
      if (ui.back()) return;
      if (screen === 'game') {
        if (game.state === 'playing') actions.pause();
      } else exitApp();
    },
    onPause: () => {
      if (screen === 'game' && game.state === 'playing') actions.pause();
      storeRun();
      audio.suspend();
      flush();
    },
    onResume: () => audio.resume(),
  });

  // first frame only after the font is ready, so canvas text looks right
  try {
    await Promise.race([
      Promise.all(['500', '600', '700'].map((w) => document.fonts.load(`${w} 40px Fredoka`))),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  } catch {
    /* ignore */
  }

  applySettings();
  goHome();
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  if (shot) {
    renderer.setHome(shot === 'home', true);
    const mod = await import('./shots');
    await mod.runShot(shot, params, { game, ui, renderer, startGame, goHome });
    renderer.setHome(shot === 'home', true);
  }

  // web / PWA: the tab can be closed without a native pause event
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') storeRun();
  });
  window.addEventListener('pagehide', () => storeRun());

  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    game.update(dt);
    if (screen === 'game' && game.state === 'playing' && !game.demo && !shot) {
      saveTimer += dt;
      if (saveTimer >= 3) {
        saveTimer = 0;
        storeRun();
      }
    }
    const hide = screen === 'home' || game.hideUi;
    renderer.draw(game, { showDropper: true, hideUi: hide });
    if (screen === 'game') ui.updateHud();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  hideSplash();

  const afterAge = () => {
    if (!save.welcomeGiven) {
      save.welcomeGiven = true;
      save.coins += 100;
      persist();
      setTimeout(() => {
        ui.toast(`${t('welcomeGift')} +100`, ICON.coin);
        ui.refreshHome();
      }, 500);
    }
    // ads last: never block the first frame; settings depend on the age answer
    void initAds().then(() => {
      if (screen === 'home') void showBanner();
    });
  };
  if (!shot) {
    if (save.birthYear) afterAge();
    else
      ui.openAgeGate((year) => {
        save.birthYear = year;
        persist();
        afterAge();
      });
  }

  // debugging/tests helper (harmless in production)
  (window as unknown as { __goomix: unknown }).__goomix = { game, save, ui, startGame, renderer };
}

void boot();
