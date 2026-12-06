import { ICON } from './icons';
import { t, colorName, setLang, getLang, type Lang, type StrKey } from './i18n';
import { save, persist, getRun, type PackId, type ThemeId } from './storage';
import { COLORS, ALL_COLORS, PRIMARIES, type ColorId } from './colors';
import { drawBlob, roundRect, type BlobLook } from './draw';
import { THEMES, THEME_ORDER, PACKS, PACK_ORDER } from './themes';
import { POWER_COST, PRIVACY_URL, APP_VERSION } from './config';
import { asSnapshot, type Game, type RunResult, type Power } from './game';
import { audio } from './audio';
import { logoSvg } from './logo';
import { dayNumber, todayKey } from './rng';
import { privacyOptionsAvailable, showPrivacyOptions } from './ads';
import { openUrl } from './native';

export interface Actions {
  /** fresh: start over instead of continuing the saved run */
  play(mode: 'endless' | 'daily', fresh?: boolean): void;
  pause(): void;
  resume(): void;
  restart(): void;
  home(): void;
  power(p: Power): void;
  revive(): Promise<boolean>;
  doubleCoins(): Promise<boolean>;
  share(r: RunResult): void;
  rewardAd(): Promise<boolean>;
  settingsChanged(): void;
  afterGameOver(next: 'again' | 'home'): void;
}

function el<T extends HTMLElement = HTMLElement>(html: string): T {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild as T;
}

const fmt = (n: number) => Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-US');

export function blobCanvas(size: number, look: Partial<BlobLook> & { cls: ColorId }, scale = 0.36): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = c.height = Math.round(size * dpr);
  c.style.width = c.style.height = size + 'px';
  const ctx = c.getContext('2d')!;
  ctx.scale(dpr, dpr);
  drawBlob(ctx, { x: size / 2, y: size / 2 + size * 0.06, r: size * scale, mood: 'idle', ...look });
  return c;
}

export class UI {
  root: HTMLElement;
  private home!: HTMLElement;
  private hud!: HTMLElement;
  private modalBack: HTMLElement | null = null;
  private modalClose: (() => void) | null = null;
  modalName = '';
  private lastScore = -1;
  private lastCoins = -1;

  constructor(
    root: HTMLElement,
    private game: Game,
    private act: Actions,
  ) {
    this.root = root;
    this.build();
  }

  private click() {
    audio.unlock();
    audio.click();
  }

  build() {
    this.root.innerHTML = '';
    this.home = el(`
      <div id="home" class="screen">
        <div class="home-top">
          <div class="pill coins" id="homeCoinsPill">${ICON.coin}<span id="homeCoins">0</span></div>
          <button class="icon-btn" id="btnSettings" aria-label="settings">${ICON.gear}</button>
        </div>
        <div class="logo-wrap">${logoSvg()}<div class="tagline" lang="en">DROP · MIX · MERGE</div></div>
        <div class="home-spacer"></div>
        <div class="home-bottom">
          <div class="home-line">
            <div class="best-line">${ICON.trophy}<span data-t="best"></span><b id="homeBest">0</b></div>
            <button class="new-btn hidden" id="btnNew">${ICON.restart}<span data-t="newGame"></span></button>
          </div>
          <button class="btn big primary play-btn" id="btnPlay"><i class="play-ico">${ICON.play}</i><span class="play-txt"><b id="playLabel"></b><small id="playSub"></small></span></button>
          <div class="home-row">
            <button class="tile daily" id="btnDaily"><i class="ti">${ICON.calendar}<b class="daily-no" id="dailyNo">#1</b></i><span data-t="dailyShort"></span><i class="badge streak" id="dailyStreak">${ICON.flame}<b>0</b></i><i class="badge done hidden" id="dailyDone">${ICON.check}</i></button>
            <button class="tile" id="btnShop"><i class="ti">${ICON.bag}</i><span data-t="shop"></span></button>
            <button class="tile" id="btnBook"><i class="ti">${ICON.palette}</i><span data-t="colorbook"></span><i class="badge" id="bookBadge"></i></button>
            <button class="tile" id="btnHow"><i class="ti">${ICON.help}</i><span data-t="howTo"></span></button>
          </div>
        </div>
      </div>`);
    this.hud = el(`
      <div id="hud" class="screen hidden">
        <div class="hud-top">
          <button class="icon-btn" id="btnPause" aria-label="pause">${ICON.pause}</button>
          <div class="scorebox"><div id="score">0</div><div class="sub" id="hudSub"></div></div>
          <div class="pill coins small">${ICON.coin}<span id="hudCoins">0</span></div>
        </div>
        <div class="hud-bottom">
          ${(['water', 'rainbow', 'pick'] as Power[])
            .map((p) => `<button class="pw pw-${p}" data-p="${p}">${p === 'water' ? ICON.drop : p === 'rainbow' ? ICON.rainbow : ICON.pick}<span class="pw-name" data-t="${p}"></span><b class="pw-count"></b></button>`)
            .join('')}
        </div>
      </div>`);
    this.root.append(this.home, this.hud);

    const on = (id: string, fn: () => void) => {
      const b = this.root.querySelector('#' + id) as HTMLElement;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.click();
        fn();
      });
    };
    on('btnPlay', () => this.act.play('endless'));
    on('btnNew', () => this.act.play('endless', true));
    on('btnDaily', () => this.act.play('daily'));
    on('btnSettings', () => this.openSettings());
    on('btnShop', () => this.openShop());
    on('btnBook', () => this.openBook());
    on('btnHow', () => this.openTutorial());
    on('btnPause', () => this.act.pause());
    this.hud.querySelectorAll<HTMLButtonElement>('.pw').forEach((b) =>
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.click();
        this.act.power(b.dataset.p as Power);
      }),
    );
    this.refreshTexts();
  }

  refreshTexts() {
    this.root.querySelectorAll<HTMLElement>('[data-t]').forEach((n) => {
      n.textContent = t(n.dataset.t as StrKey);
    });
    this.refreshHome();
    this.refreshPowers();
  }

  refreshHome() {
    (this.root.querySelector('#homeCoins') as HTMLElement).textContent = fmt(save.coins);
    (this.root.querySelector('#homeBest') as HTMLElement).textContent = fmt(save.best);
    (this.root.querySelector('#dailyNo') as HTMLElement).textContent = '#' + dayNumber();
    const doneToday = save.daily.date === todayKey() && save.daily.played > 0;
    const st = this.root.querySelector('#dailyStreak') as HTMLElement;
    st.querySelector('b')!.textContent = String(save.streak.count);
    st.classList.toggle('hidden', save.streak.count === 0);
    (this.root.querySelector('#dailyDone') as HTMLElement).classList.toggle('hidden', !doneToday || save.streak.count > 0);
    (this.root.querySelector('#btnDaily') as HTMLElement).title = doneToday ? `${t('dailyDone')} · ${fmt(save.daily.best)}` : t('dailySub');
    const badge = this.root.querySelector('#bookBadge') as HTMLElement;
    badge.textContent = `${save.discovered.length}/${ALL_COLORS.length}`;
    // a run left unfinished: the big button continues it, "New game" starts over
    const run = asSnapshot(getRun('endless'));
    (this.root.querySelector('#playLabel') as HTMLElement).textContent = t(run ? 'continue' : 'play');
    (this.root.querySelector('#playSub') as HTMLElement).textContent = run ? t('runInfo', { score: fmt(run.score), n: run.level }) : '';
    (this.root.querySelector('#btnPlay') as HTMLElement).classList.toggle('resume', !!run);
    (this.root.querySelector('#btnNew') as HTMLElement).classList.toggle('hidden', !run);
  }

  refreshPowers() {
    this.hud.querySelectorAll<HTMLButtonElement>('.pw').forEach((b) => {
      const p = b.dataset.p as Power;
      const n = save.inv[p];
      const c = b.querySelector('.pw-count') as HTMLElement;
      c.textContent = n > 0 ? String(n) : t('ad');
      c.classList.toggle('ad', n <= 0);
      b.classList.toggle('armed', this.game.current.kind === p);
    });
  }

  showScreen(name: 'home' | 'game') {
    this.home.classList.toggle('hidden', name !== 'home');
    this.hud.classList.toggle('hidden', name !== 'game');
    this.hud.classList.toggle('video-hidden', this.game.hideUi);
    if (name === 'home') this.refreshHome();
    if (name === 'game') {
      this.lastScore = -1;
      this.lastCoins = -1;
      this.refreshPowers();
      this.updateHud(true);
    }
  }

  updateHud(force = false) {
    const g = this.game;
    const s = Math.floor(g.shownScore);
    if (s !== this.lastScore || force) {
      this.lastScore = s;
      (this.hud.querySelector('#score') as HTMLElement).textContent = fmt(s);
    }
    const coins = save.coins + g.coins;
    if (coins !== this.lastCoins || force) {
      if (this.lastCoins >= 0 && coins > this.lastCoins) {
        const pill = this.hud.querySelector('.coins') as HTMLElement;
        pill.classList.remove('bump');
        void pill.offsetWidth;
        pill.classList.add('bump');
      }
      this.lastCoins = coins;
      (this.hud.querySelector('#hudCoins') as HTMLElement).textContent = fmt(coins);
    }
    if (force) this.updateSub();
  }

  updateSub() {
    const g = this.game;
    const sub = this.hud.querySelector('#hudSub') as HTMLElement;
    sub.textContent = g.mode === 'daily' ? t('dropsLeft', { n: g.dropsLeft }) : t('level', { n: g.level });
    sub.classList.toggle('warn', g.mode === 'daily' && g.dropsLeft <= 10);
  }

  // ---------- modal system ----------
  isModalOpen() {
    return !!this.modalBack;
  }

  closeModal() {
    if (!this.modalBack) return;
    const back = this.modalBack;
    this.modalBack = null;
    this.modalName = '';
    back.classList.add('out');
    setTimeout(() => back.remove(), 180);
    const cb = this.modalClose;
    this.modalClose = null;
    cb?.();
  }

  /** Android back button: returns true if it handled the event. */
  back(): boolean {
    if (!this.modalBack) return false;
    if (this.modalName === 'gameover' || this.modalName === 'tutorial-first' || this.modalName === 'age') return true;
    if (this.modalName === 'pause') {
      this.act.resume();
      return true;
    }
    this.closeModal();
    return true;
  }

  private modal(name: string, html: string, opts: { closable?: boolean; onClose?: () => void; cls?: string } = {}) {
    if (this.modalBack) {
      this.modalBack.remove();
      this.modalBack = null;
    }
    const back = el(`<div class="modal-back"><div class="modal ${opts.cls ?? ''}">${opts.closable ? `<button class="icon-btn modal-x" aria-label="close">${ICON.close}</button>` : ''}${html}</div></div>`);
    this.root.appendChild(back);
    this.modalBack = back;
    this.modalName = name;
    this.modalClose = opts.onClose ?? null;
    if (opts.closable) {
      back.querySelector('.modal-x')!.addEventListener('click', () => {
        this.click();
        this.closeModal();
      });
      back.addEventListener('click', (e) => {
        if (e.target === back) this.closeModal();
      });
    }
    back.addEventListener('pointerdown', (e) => e.stopPropagation());
    return back.querySelector('.modal') as HTMLElement;
  }

  private bind(m: HTMLElement, sel: string, fn: (b: HTMLElement) => void) {
    m.querySelectorAll<HTMLElement>(sel).forEach((b) =>
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.click();
        fn(b);
      }),
    );
  }

  /** One-time coach bubble pointing at a spot on screen (arrow up = bubble sits below the target). */
  coach(id: string, msg: string, x: number, y: number) {
    if (save.tips.includes(id)) return;
    save.tips.push(id);
    persist();
    this.root.querySelector('.coach')?.remove();
    const vw = window.innerWidth;
    const bw = Math.min(300, vw - 24);
    const left = Math.max(12, Math.min(vw - bw - 12, x - bw / 2));
    const arrow = Math.max(22, Math.min(bw - 22, x - left));
    const c = el(`<div class="coach" style="left:${left}px;top:${y + 12}px;width:${bw}px;--ax:${arrow}px"><span>${msg}</span></div>`);
    this.root.appendChild(c);
    const close = () => {
      c.classList.add('out');
      setTimeout(() => c.remove(), 250);
    };
    c.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      close();
    });
    setTimeout(close, 5200);
  }

  toast(msg: string, icon = '') {
    const tEl = el(`<div class="toast">${icon}<span>${msg}</span></div>`);
    this.root.appendChild(tEl);
    setTimeout(() => tEl.classList.add('out'), 2200);
    setTimeout(() => tEl.remove(), 2600);
  }

  // ---------- pause ----------
  openPause() {
    const m = this.modal(
      'pause',
      `<h2>${t('paused')}</h2>
       <div class="stack">
        <button class="btn big primary" data-a="resume">${ICON.play}<span>${t('resume')}</span></button>
        <button class="btn" data-a="restart">${ICON.restart}<span>${t('restart')}</span></button>
        <button class="btn" data-a="home">${ICON.home}<span>${t('home')}</span></button>
       </div>
       <div class="toggle-row">
        <button class="round-toggle ${save.settings.music ? 'on' : ''}" data-tg="music">${ICON.music}</button>
        <button class="round-toggle ${save.settings.sfx ? 'on' : ''}" data-tg="sfx">${ICON.sound}</button>
        <button class="round-toggle ${save.settings.haptics ? 'on' : ''}" data-tg="haptics">${ICON.vibrate}</button>
       </div>`,
    );
    this.bind(m, '[data-a]', (b) => {
      const a = b.dataset.a;
      if (a === 'resume') this.act.resume();
      else if (a === 'restart') {
        this.closeModal();
        this.act.restart();
      } else if (a === 'home') {
        this.closeModal();
        this.act.home();
      }
    });
    this.bind(m, '[data-tg]', (b) => {
      const k = b.dataset.tg as 'music' | 'sfx' | 'haptics';
      save.settings[k] = !save.settings[k];
      b.classList.toggle('on', save.settings[k]);
      persist();
      this.act.settingsChanged();
    });
  }

  // ---------- game over ----------
  openGameOver(r: RunResult) {
    const daily = r.mode === 'daily';
    let coins = r.coins;
    const stars = daily
      ? `<div class="stars">${[0, 1, 2].map((i) => `<span class="${i < r.stars ? 'on' : ''}">${ICON.star}</span>`).join('')}</div>`
      : '';
    const m = this.modal(
      'gameover',
      `<h2 class="go-title">${daily ? t('dailyComplete', { n: r.dailyNo }) : t('jarFull')}</h2>
       <div class="go-art"></div>
       ${stars}
       <div class="go-score" id="goScore">0</div>
       <div class="go-best">${r.newBest ? `<span class="new-best">${t('newBest')}</span>` : `${t('best')} <b>${fmt(r.best)}</b>`}</div>
       <div class="go-stats">
         <div><b>${r.orders}</b><small>${t('orders')}</small></div>
         <div><b>x${r.maxCombo}</b><small>${t('maxCombo')}</small></div>
         <div><b>${r.colors.length}</b><small>${t('colorsMade')}</small></div>
       </div>
       <div class="go-coins"><span class="coin-ico">${ICON.coin}</span><b id="goCoins">+${fmt(coins)}</b>
         ${coins > 0 ? `<button class="btn small gold" data-a="double">${ICON.film}<span>${t('doubleCoins')}</span></button>` : ''}
       </div>
       ${r.canRevive ? `<button class="btn big green revive" data-a="revive">${ICON.film}<span>${t('revive')}</span><small>${t('reviveDesc')}</small></button>` : ''}
       <div class="go-row">
         <button class="btn icon-only" data-a="home" aria-label="home">${ICON.home}</button>
         <button class="btn primary grow" data-a="again">${ICON.restart}<span>${t('playAgain')}</span></button>
         <button class="btn icon-only pink" data-a="share" aria-label="share">${ICON.share}</button>
       </div>`,
      { cls: 'go' },
    );
    // art: the colors you made this run
    const art = m.querySelector('.go-art') as HTMLElement;
    const shown: ColorId[] = r.colors.length ? r.colors.slice(0, 5) : ['R', 'Y', 'B'];
    shown.forEach((c, i) => {
      const cv = blobCanvas(64, { cls: c, mood: r.newBest || daily ? 'happy' : i % 2 ? 'wow' : 'worry', pack: save.pack });
      cv.style.animationDelay = i * 0.08 + 's';
      art.appendChild(cv);
    });
    // count-up
    const sc = m.querySelector('#goScore') as HTMLElement;
    const t0 = performance.now();
    const dur = 900;
    const tick = () => {
      const p = Math.min(1, (performance.now() - t0) / dur);
      sc.textContent = fmt(r.score * (1 - Math.pow(1 - p, 3)));
      if (p < 1 && this.modalName === 'gameover') requestAnimationFrame(tick);
    };
    tick();
    let busy = false;
    const commitCoins = () => {
      save.coins += coins;
      persist();
    };
    this.bind(m, '[data-a]', async (b) => {
      if (busy) return;
      const a = b.dataset.a;
      if (a === 'double') {
        busy = true;
        const ok = await this.act.doubleCoins();
        busy = false;
        if (ok) {
          coins *= 2;
          (m.querySelector('#goCoins') as HTMLElement).textContent = '+' + fmt(coins);
          b.remove();
          audio.coin();
        } else this.toast(t('adFailed'));
      } else if (a === 'revive') {
        busy = true;
        const ok = await this.act.revive();
        busy = false;
        if (!ok) this.toast(t('adFailed'));
      } else if (a === 'share') {
        this.act.share(r);
      } else if (a === 'again' || a === 'home') {
        commitCoins();
        this.closeModal();
        this.act.afterGameOver(a);
      }
    });
  }

  // ---------- pick color ----------
  openPick(onPick: (c: ColorId) => void, onClose?: () => void) {
    const m = this.modal('pick', `<h2>${t('pickTitle')}</h2><div class="pick-row"></div>`, { closable: true, onClose });
    const row = m.querySelector('.pick-row') as HTMLElement;
    for (const c of PRIMARIES) {
      const b = el<HTMLButtonElement>(`<button class="pick-btn"><span>${colorName(c)}</span></button>`);
      b.prepend(blobCanvas(84, { cls: c, mood: 'happy', pack: save.pack }));
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.click();
        onPick(c);
        this.closeModal();
      });
      row.appendChild(b);
    }
  }

  // ---------- shop ----------
  openShop(tab: 'packs' | 'themes' | 'boosters' = 'packs') {
    const m = this.modal(
      'shop',
      `<h2>${t('shopTitle')}</h2>
       <div class="pill coins center">${ICON.coin}<span class="shop-coins">${fmt(save.coins)}</span></div>
       <div class="tabs">
         <button data-tab="packs" class="${tab === 'packs' ? 'on' : ''}">${t('packs')}</button>
         <button data-tab="themes" class="${tab === 'themes' ? 'on' : ''}">${t('themes')}</button>
         <button data-tab="boosters" class="${tab === 'boosters' ? 'on' : ''}">${t('boosters')}</button>
       </div>
       <div class="shop-grid"></div>`,
      { closable: true, cls: 'tall', onClose: () => this.refreshHome() },
    );
    this.bind(m, '[data-tab]', (b) => this.openShop(b.dataset.tab as typeof tab));
    const grid = m.querySelector('.shop-grid') as HTMLElement;
    const refresh = () => this.openShop(tab);

    // locked items can be bought with coins, unlocked with a few rewarded ads, or both
    const buyBtn = (owned: boolean, equipped: boolean, price: number, ads: number, progress: number) => {
      if (equipped) return `<button class="btn small done" disabled>${ICON.check}<span>${t('equipped')}</span></button>`;
      if (owned) return `<button class="btn small primary" data-buy="equip"><span>${t('equip')}</span></button>`;
      const coinBtn = price > 0 ? `<button class="btn small ${save.coins >= price ? 'primary' : 'locked'}" data-buy="coins">${ICON.coin}<span>${fmt(price)}</span></button>` : '';
      const adBtn = ads > 0 ? `<button class="btn small gold" data-buy="ad">${ICON.film}<span>${progress}/${ads}</span></button>` : '';
      return coinBtn && adBtn ? `<div class="buy-row">${coinBtn}${adBtn}</div>` : coinBtn || adBtn;
    };

    if (tab === 'packs') {
      for (const id of PACK_ORDER) {
        const p = PACKS[id];
        const owned = save.packs.includes(id);
        const card = el(`<div class="shop-item"><div class="si-art"></div><b>${t(('pack_' + id) as StrKey)}</b>${buyBtn(owned, save.pack === id, p.price, p.ads, save.adProgress['pack_' + id] ?? 0)}</div>`);
        const art = card.querySelector('.si-art') as HTMLElement;
        art.appendChild(blobCanvas(92, { cls: (['R', 'O', 'Y', 'G', 'B', 'P'] as ColorId[])[PACK_ORDER.indexOf(id)], pack: id, mood: 'happy' }, 0.3));
        this.bindBuy(card, id, 'pack', p.price, p.ads, refresh);
        grid.appendChild(card);
      }
    } else if (tab === 'themes') {
      for (const id of THEME_ORDER) {
        const th = THEMES[id];
        const owned = save.themes.includes(id);
        const card = el(`<div class="shop-item"><div class="si-art theme-swatch" style="background:linear-gradient(160deg,${th.bg.join(',')})"></div><b>${t(('theme_' + id) as StrKey)}</b>${buyBtn(owned, save.theme === id, th.price, th.ads, save.adProgress['theme_' + id] ?? 0)}</div>`);
        const art = card.querySelector('.si-art') as HTMLElement;
        art.appendChild(blobCanvas(70, { cls: (['R', 'G', 'O', 'P'] as ColorId[])[THEME_ORDER.indexOf(id)], glow: th.glow, mood: 'happy', pack: save.pack }, 0.3));
        this.bindBuy(card, id, 'theme', th.price, th.ads, refresh);
        grid.appendChild(card);
      }
    } else {
      for (const p of ['water', 'rainbow', 'pick'] as Power[]) {
        const card = el(`<div class="shop-item wide">
          <div class="si-ico pw-${p}">${p === 'water' ? ICON.drop : p === 'rainbow' ? ICON.rainbow : ICON.pick}</div>
          <div class="si-text"><b>${t(p)} <span class="own">×${save.inv[p]}</span></b><small>${t((p + 'Desc') as StrKey)}</small></div>
          <div class="si-btns">
            <button class="btn small ${save.coins >= POWER_COST ? 'primary' : 'locked'}" data-b="coins">${ICON.coin}<span>${POWER_COST}</span></button>
            <button class="btn small gold" data-b="ad">${ICON.film}<span>+1</span></button>
          </div></div>`);
        card.querySelectorAll<HTMLElement>('[data-b]').forEach((b) =>
          b.addEventListener('click', async (e) => {
            e.stopPropagation();
            this.click();
            if (b.dataset.b === 'coins') {
              if (save.coins < POWER_COST) return this.toast(t('notEnough'));
              save.coins -= POWER_COST;
              save.inv[p]++;
              audio.coin();
            } else {
              const ok = await this.act.rewardAd();
              if (!ok) return this.toast(t('adFailed'));
              save.inv[p]++;
              audio.coin();
            }
            persist();
            refresh();
          }),
        );
        grid.appendChild(card);
      }
    }
  }

  private bindBuy(card: HTMLElement, id: string, kind: 'pack' | 'theme', price: number, ads: number, refresh: () => void) {
    card.querySelectorAll<HTMLElement>('[data-buy]').forEach((b) => this.bindBuyButton(b, id, kind, price, ads, refresh));
  }

  private bindBuyButton(b: HTMLElement, id: string, kind: 'pack' | 'theme', price: number, ads: number, refresh: () => void) {
    b.addEventListener('click', async (e) => {
      e.stopPropagation();
      this.click();
      const mode = b.dataset.buy;
      const own = () => {
        if (kind === 'pack') {
          if (!save.packs.includes(id as PackId)) save.packs.push(id as PackId);
          save.pack = id as PackId;
        } else {
          if (!save.themes.includes(id as ThemeId)) save.themes.push(id as ThemeId);
          save.theme = id as ThemeId;
          this.act.settingsChanged();
        }
      };
      if (mode === 'equip') own();
      else if (mode === 'coins') {
        if (save.coins < price) return this.toast(t('needMore', { n: fmt(price - save.coins) }), ICON.coin);
        save.coins -= price;
        own();
        audio.newColor();
      } else if (mode === 'ad') {
        const ok = await this.act.rewardAd();
        if (!ok) return this.toast(t('adFailed'));
        const key = kind + '_' + id;
        save.adProgress[key] = (save.adProgress[key] ?? 0) + 1;
        if (save.adProgress[key] >= ads) {
          own();
          audio.newColor();
        }
      }
      persist();
      refresh();
    });
  }

  // ---------- color book ----------
  openBook() {
    const m = this.modal(
      'book',
      `<h2>${t('bookTitle')}</h2><div class="book-sub">${t('discovered', { n: save.discovered.length, m: ALL_COLORS.length })}</div><div class="book-grid"></div>`,
      { closable: true, cls: 'tall' },
    );
    const grid = m.querySelector('.book-grid') as HTMLElement;
    for (const c of ALL_COLORS) {
      const known = save.discovered.includes(c);
      const col = COLORS[c];
      const recipe = col.recipe.length
        ? col.recipe.map((r) => `<i style="background:${COLORS[r].hex}"></i>`).join('<em>+</em>')
        : `<small>${t('primary')}</small>`;
      const card = el(`<div class="book-item ${known ? '' : 'locked'}"><div class="bi-art"></div><b>${known ? colorName(c) : t('locked')}</b><div class="recipe">${recipe}</div></div>`);
      const art = card.querySelector('.bi-art') as HTMLElement;
      if (known) art.appendChild(blobCanvas(70, { cls: c, mood: c === 'N' ? 'sad' : 'happy', pack: save.pack }, 0.34));
      else art.innerHTML = `<div class="mystery">?</div>`;
      grid.appendChild(card);
    }
  }

  // ---------- settings ----------
  // ---------- neutral age screen (first launch) ----------
  openAgeGate(onDone: (year: number) => void) {
    const now = new Date().getFullYear();
    let opts = '';
    for (let y = now; y >= now - 100; y--) opts += `<option value="${y}">${y}</option>`;
    const m = this.modal(
      'age',
      `<div class="age-art"></div>
       <h2>${t('ageTitle')}</h2>
       <p class="age-sub">${t('ageSub')}</p>
       <select class="age-select" aria-label="${t('agePick')}">
        <option value="" selected disabled>${t('agePick')}</option>${opts}
       </select>
       <button class="btn big primary age-go" disabled>${t('ageGo')}</button>`,
      { cls: 'age-modal' },
    );
    const art = m.querySelector('.age-art')!;
    (['R', 'Y', 'B'] as ColorId[]).forEach((c) => art.appendChild(blobCanvas(64, { cls: c, mood: 'happy' })));
    const sel = m.querySelector('select') as HTMLSelectElement;
    const go = m.querySelector('.age-go') as HTMLButtonElement;
    sel.addEventListener('change', () => (go.disabled = !sel.value));
    go.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!sel.value) return;
      this.click();
      this.closeModal();
      onDone(Number(sel.value));
    });
  }

  openSettings() {
    const s = save.settings;
    const row = (key: keyof typeof s, icon: string, label: string) =>
      `<div class="set-row"><span class="set-ico">${icon}</span><span class="set-label">${label}</span><button class="switch ${s[key] ? 'on' : ''}" data-sw="${key}"><i></i></button></div>`;
    const m = this.modal(
      'settings',
      `<h2>${t('settings')}</h2>
       <div class="set-list">
         ${row('music', ICON.music, t('music'))}
         ${row('sfx', ICON.sound, t('sfx'))}
         ${row('haptics', ICON.vibrate, t('haptics'))}
         ${row('colorblind', ICON.eye, t('colorblind'))}
         <div class="set-row"><span class="set-ico">${ICON.globe}</span><span class="set-label">${t('language')}</span>
           <div class="seg"><button data-lang="tr" class="${getLang() === 'tr' ? 'on' : ''}">TR</button><button data-lang="en" class="${getLang() === 'en' ? 'on' : ''}">EN</button></div></div>
         <button class="link-row" data-link="privacy">${ICON.shield}<span>${t('privacy')}</span></button>
         ${privacyOptionsAvailable() ? `<button class="link-row" data-link="consent">${ICON.shield}<span>${t('privacyOptions')}</span></button>` : ''}
       </div>
       <div class="version">GOOMIX v${APP_VERSION}</div>`,
      { closable: true, cls: 'tall' },
    );
    this.bind(m, '[data-sw]', (b) => {
      const k = b.dataset.sw as keyof typeof s;
      (s[k] as boolean) = !s[k];
      persist();
      this.act.settingsChanged();
      b.classList.toggle('on', s[k] as boolean);
    });
    this.bind(m, '[data-lang]', (b) => {
      s.lang = b.dataset.lang as Lang;
      setLang(s.lang);
      persist();
      this.refreshTexts();
      this.openSettings();
    });
    this.bind(m, '[data-link]', (b) => {
      if (b.dataset.link === 'privacy') openUrl(PRIVACY_URL);
      else void showPrivacyOptions();
    });
  }

  // ---------- tutorial ----------
  openTutorial(first = false, onDone?: () => void) {
    const slides: Array<{ key: StrKey; draw: (ctx: CanvasRenderingContext2D, tm: number) => void }> = [
      {
        key: 'tut1',
        draw: (ctx, tm) => {
          const x = 130 + Math.sin(tm * 1.6) * 70;
          ctx.strokeStyle = 'rgba(59,39,102,0.25)';
          ctx.setLineDash([3, 12]);
          ctx.lineWidth = 6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x, 70);
          ctx.lineTo(x, 150);
          ctx.stroke();
          ctx.setLineDash([]);
          drawBlob(ctx, { x, y: 46, r: 26, cls: 'R', mood: 'wow', pack: save.pack });
          drawBlob(ctx, { x: 70, y: 160, r: 26, cls: 'B', flatten: 0.07, pack: save.pack });
          drawBlob(ctx, { x: 196, y: 156, r: 30, cls: 'Y', flatten: 0.07, pack: save.pack });
          // finger
          ctx.font = '44px system-ui';
          ctx.fillText('👆', x + 14, 120);
        },
      },
      {
        key: 'tut2',
        draw: (ctx, tm) => {
          const p = (tm % 2.4) / 2.4;
          if (p < 0.5) {
            const d = 60 * (1 - p * 2);
            drawBlob(ctx, { x: 130 - 24 - d, y: 110, r: 30, cls: 'B', pack: save.pack });
            drawBlob(ctx, { x: 130 + 24 + d, y: 110, r: 30, cls: 'B', pack: save.pack });
          } else {
            const s = 1 + Math.sin(Math.min(1, (p - 0.5) * 6) * Math.PI) * 0.12;
            drawBlob(ctx, { x: 130, y: 108, r: 40 * s, cls: 'B', mood: 'happy', pack: save.pack });
          }
        },
      },
      {
        key: 'tut3',
        draw: (ctx, tm) => {
          const p = (tm % 2.6) / 2.6;
          drawBlob(ctx, { x: 40, y: 110, r: 24, cls: 'R', pack: save.pack });
          ctx.fillStyle = '#3b2766';
          ctx.font = '700 32px Fredoka, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('+', 82, 122);
          drawBlob(ctx, { x: 124, y: 110, r: 24, cls: 'Y', pack: save.pack });
          ctx.fillText('=', 166, 122);
          const s = p > 0.3 ? 1 : 0.4 + p * 2;
          drawBlob(ctx, { x: 212, y: 108, r: 30 * s, cls: 'O', mood: 'happy', mixT: Math.max(0, 0.9 - p * 1.5), mixFrom: 'R', time: tm, pack: save.pack });
        },
      },
      {
        key: 'tut4',
        draw: (ctx, tm) => {
          ctx.fillStyle = '#fff';
          ctx.shadowColor = 'rgba(80,40,150,0.2)';
          ctx.shadowBlur = 12;
          roundRect(ctx, 50, 50, 160, 100, 24);
          ctx.fill();
          ctx.shadowBlur = 0;
          drawBlob(ctx, { x: 92, y: 96, r: 26, cls: 'G', mood: (tm % 2) < 1 ? 'happy' : 'idle', pack: save.pack });
          const have = 1 + Math.min(2, Math.floor((tm % 3) / 1));
          ctx.textAlign = 'left';
          ctx.font = '700 38px Fredoka, sans-serif';
          ctx.fillStyle = '#1c9447';
          ctx.fillText(String(have), 126, 104);
          const hw = ctx.measureText(String(have)).width;
          ctx.fillStyle = '#3b2766';
          ctx.font = '700 26px Fredoka, sans-serif';
          ctx.fillText('/3', 127 + hw, 108);
          ctx.fillStyle = 'rgba(60,30,110,0.09)';
          roundRect(ctx, 70, 128, 120, 9, 5);
          ctx.fill();
          ctx.fillStyle = '#2fcc63';
          roundRect(ctx, 70, 128, Math.max(9, 120 * (have / 3)), 9, 5);
          ctx.fill();
          ctx.font = '700 15px Fredoka, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#e8338e';
          ctx.fillText(t('ordersTitle'), 130, 34);
        },
      },
      {
        key: 'tut5',
        draw: (ctx, tm) => {
          // jar with blobs piling up to the red line
          ctx.strokeStyle = 'rgba(59,39,102,0.35)';
          ctx.lineWidth = 5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(70, 40);
          ctx.lineTo(70, 160);
          ctx.quadraticCurveTo(70, 182, 92, 182);
          ctx.lineTo(168, 182);
          ctx.quadraticCurveTo(190, 182, 190, 160);
          ctx.lineTo(190, 40);
          ctx.stroke();
          const warn = (tm % 2.4) > 1.2;
          ctx.strokeStyle = warn ? '#ff3d5a' : 'rgba(255,61,90,0.55)';
          ctx.setLineDash([8, 8]);
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(74, 62);
          ctx.lineTo(186, 62);
          ctx.stroke();
          ctx.setLineDash([]);
          const cols: ColorId[] = ['B', 'G', 'R', 'Y', 'P', 'O', 'BG'];
          const pos = [[100, 158], [146, 158], [122, 126], [168, 130], [94, 112], [150, 96], [124, 76]];
          pos.forEach(([x, y], k) => drawBlob(ctx, { x, y: y + (k === 6 && warn ? -6 : 0), r: 22, cls: cols[k], mood: warn && k > 3 ? 'worry' : 'idle', pack: save.pack }));
          if (warn) {
            ctx.fillStyle = '#ff3d5a';
            ctx.font = '700 18px Fredoka, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('!', 210, 66);
          }
        },
      },
    ];
    let i = 0;
    const m = this.modal(
      first ? 'tutorial-first' : 'tutorial',
      `<h2>${t('howTo')}</h2><canvas class="tut-canvas"></canvas><p class="tut-text"></p><div class="dots">${slides.map(() => '<i></i>').join('')}</div><button class="btn big primary tut-next"></button>`,
      { closable: !first, onClose: onDone },
    );
    const cv = m.querySelector('.tut-canvas') as HTMLCanvasElement;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = 260 * dpr;
    cv.height = 200 * dpr;
    const ctx = cv.getContext('2d')!;
    const text = m.querySelector('.tut-text') as HTMLElement;
    const next = m.querySelector('.tut-next') as HTMLButtonElement;
    const dots = m.querySelectorAll('.dots i');
    const show = () => {
      text.textContent = t(slides[i].key);
      next.innerHTML = `<span>${i === slides.length - 1 ? t('gotIt') : t('next_')}</span>`;
      dots.forEach((d, k) => d.classList.toggle('on', k === i));
    };
    show();
    const t0 = performance.now();
    const loop = () => {
      if (!cv.isConnected) return;
      const tm = (performance.now() - t0) / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, 260, 200);
      slides[i].draw(ctx, tm);
      requestAnimationFrame(loop);
    };
    loop();
    next.addEventListener('click', (e) => {
      e.stopPropagation();
      this.click();
      if (i < slides.length - 1) {
        i++;
        show();
      } else {
        save.tutorialDone = true;
        persist();
        this.closeModal();
      }
    });
  }
}
