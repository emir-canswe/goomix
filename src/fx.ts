// Particles, floating texts, flying blobs and screen shake.
import type { ColorId } from './colors';

export type PType = 'drop' | 'spark' | 'confetti' | 'ring' | 'star';

export interface Particle {
  type: PType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  rot: number;
  vr: number;
  g: number;
}

export interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  life: number;
  max: number;
  big: boolean;
}

export interface Flyer {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  r: number;
  cls: ColorId;
  t: number;
  dur: number;
  done?: () => void;
}

const MAX_P = 520;

export class Fx {
  parts: Particle[] = [];
  pops: Popup[] = [];
  flyers: Flyer[] = [];
  shake = 0;
  flash = 0;
  flashColor = '#ffffff';

  clear() {
    this.parts.length = 0;
    this.pops.length = 0;
    this.flyers.length = 0;
    this.shake = 0;
    this.flash = 0;
  }

  private add(p: Particle) {
    if (this.parts.length >= MAX_P) this.parts.shift();
    this.parts.push(p);
  }

  splash(x: number, y: number, color: string, n: number, power = 1, size = 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (180 + Math.random() * 520) * power;
      this.add({
        type: 'drop', x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 260 * power,
        life: 0, max: 0.5 + Math.random() * 0.5,
        size: (5 + Math.random() * 9) * size,
        color, rot: 0, vr: 0, g: 1900,
      });
    }
  }

  sparks(x: number, y: number, color: string, n: number, power = 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (120 + Math.random() * 380) * power;
      this.add({
        type: Math.random() < 0.5 ? 'star' : 'spark', x, y,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: 0, max: 0.45 + Math.random() * 0.45,
        size: 4 + Math.random() * 8, color,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, g: 200,
      });
    }
  }

  confetti(x: number, y: number, n: number, colors: string[], power = 1) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const s = (300 + Math.random() * 700) * power;
      this.add({
        type: 'confetti', x, y,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: 0, max: 1.2 + Math.random() * 0.9,
        size: 7 + Math.random() * 8,
        color: colors[Math.floor(Math.random() * colors.length)],
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 16, g: 1100,
      });
    }
  }

  ring(x: number, y: number, color: string, size: number, max = 0.45) {
    this.add({ type: 'ring', x, y, vx: 0, vy: 0, life: 0, max, size, color, rot: 0, vr: 0, g: 0 });
  }

  popup(x: number, y: number, text: string, color: string, size = 34, big = false, max = 1.0) {
    this.pops.push({ x, y, text, color, size, life: 0, max, big });
    if (this.pops.length > 24) this.pops.shift();
  }

  fly(f: Flyer) {
    this.flyers.push(f);
  }

  addShake(a: number) {
    this.shake = Math.min(28, this.shake + a);
  }

  update(dt: number) {
    for (const p of this.parts) {
      p.life += dt;
      p.vy += p.g * dt;
      if (p.type === 'confetti') {
        p.vx *= 1 - 1.6 * dt;
        p.vy *= 1 - 1.2 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
    this.parts = this.parts.filter((p) => p.life < p.max);
    for (const p of this.pops) p.life += dt;
    this.pops = this.pops.filter((p) => p.life < p.max);
    for (const f of this.flyers) {
      f.t += dt;
      if (f.t >= f.dur && f.done) {
        const d = f.done;
        f.done = undefined;
        d();
      }
    }
    this.flyers = this.flyers.filter((f) => f.t < f.dur);
    this.shake *= Math.pow(0.0009, dt);
    if (this.shake < 0.2) this.shake = 0;
    this.flash = Math.max(0, this.flash - dt * 2.5);
  }
}
