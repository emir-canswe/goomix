import { JAR, GRAVITY, radiusFor } from './config';
import { classify, type ColorId, type RYB } from './colors';

export type BlobKind = 'paint' | 'water' | 'rainbow';

export interface Blob {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ox: number;
  oy: number;
  r: number;
  tr: number;
  c: RYB;
  v: number;
  cls: ColorId;
  kind: BlobKind;
  fresh: boolean;
  age: number;
  sinceMerge: number;
  dead: boolean;
  touching: number;
  // jelly springs
  sq: number;
  sqv: number;
  w3: number;
  w3v: number;
  w3p: number;
  // face / fx
  blink: number;
  nextBlink: number;
  mixT: number;
  mixFrom: ColorId;
  happy: number;
  spin: number;
}

let nextId = 1;

export function makeBlob(x: number, y: number, c: RYB, kind: BlobKind = 'paint'): Blob {
  const v = c[0] + c[1] + c[2];
  const r = radiusFor(v);
  const cls = classify(c);
  return {
    id: nextId++,
    x, y, vx: 0, vy: 0, ox: x, oy: y,
    r, tr: r,
    c, v, cls, kind,
    fresh: false,
    age: 0,
    sinceMerge: 1,
    dead: false,
    touching: 0,
    sq: 0, sqv: 0,
    w3: 0, w3v: 0, w3p: Math.random() * 6.28,
    blink: 0,
    nextBlink: 1 + Math.random() * 4,
    mixT: 0,
    mixFrom: cls,
    happy: 0,
    spin: (Math.random() - 0.5) * 0.3,
  };
}

export function setCounts(b: Blob, c: RYB) {
  b.c = c;
  b.v = c[0] + c[1] + c[2];
  b.tr = radiusFor(b.v);
  b.cls = classify(c);
}

export function poke(b: Blob, amount: number) {
  b.sqv += amount * 9;
  b.w3v += amount * 5 * (Math.random() > 0.5 ? 1 : -1);
}

export interface Contact {
  fresh: Blob;
  other: Blob | null;
  speed: number;
}

const SUB = 8;
const ITER = 2;
/** max positional push per pair per iteration (prevents blobs being launched) */
const MAX_PUSH = 5;
const MAX_SPEED = 1600;

export class World {
  blobs: Blob[] = [];
  gravity = GRAVITY;
  timeScale = 1;
  contacts: Contact[] = [];

  add(b: Blob) {
    this.blobs.push(b);
    return b;
  }

  clear() {
    this.blobs.length = 0;
    this.contacts.length = 0;
  }

  removeDead() {
    if (this.blobs.some((b) => b.dead)) this.blobs = this.blobs.filter((b) => !b.dead);
  }

  step(dt: number) {
    dt *= this.timeScale;
    const h = dt / SUB;
    const blobs = this.blobs;
    const n = blobs.length;
    for (let s = 0; s < SUB; s++) {
      for (let i = 0; i < n; i++) {
        const b = blobs[i];
        if (b.dead) continue;
        b.vy += this.gravity * h;
        b.ox = b.x;
        b.oy = b.y;
        b.x += b.vx * h;
        b.y += b.vy * h;
        b.touching = 0;
      }
      for (let it = 0; it < ITER; it++) {
        for (let i = 0; i < n; i++) {
          const a = blobs[i];
          if (a.dead) continue;
          for (let j = i + 1; j < n; j++) {
            const b = blobs[j];
            if (b.dead) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const min = a.r + b.r;
            const d2 = dx * dx + dy * dy;
            if (d2 >= min * min) continue;
            const d = Math.sqrt(d2) || 0.0001;
            const nx = dx / d;
            const ny = dy / d;
            const overlap = Math.min(MAX_PUSH, min - d);
            if (a.fresh !== b.fresh) {
              const f = a.fresh ? a : b;
              const o = a.fresh ? b : a;
              if (!this.contacts.some((c) => c.fresh === f)) {
                this.contacts.push({ fresh: f, other: o, speed: Math.hypot(f.vx - o.vx, f.vy - o.vy) });
              }
            }
            const ma = a.r * a.r;
            const mb = b.r * b.r;
            const wa = mb / (ma + mb);
            const wb = ma / (ma + mb);
            a.x -= nx * overlap * wa;
            a.y -= ny * overlap * wa;
            b.x += nx * overlap * wb;
            b.y += ny * overlap * wb;
            a.touching++;
            b.touching++;
          }
        }
        for (let i = 0; i < n; i++) {
          const b = blobs[i];
          if (!b.dead) this.walls(b);
        }
      }
      for (let i = 0; i < n; i++) {
        const b = blobs[i];
        if (b.dead) continue;
        b.vx = (b.x - b.ox) / h;
        b.vy = (b.y - b.oy) / h;
        const sp = b.vx * b.vx + b.vy * b.vy;
        if (sp > MAX_SPEED * MAX_SPEED) {
          const k = MAX_SPEED / Math.sqrt(sp);
          b.vx *= k;
          b.vy *= k;
        }
        // never fly upward fast: goo is heavy
        if (b.vy < -700) b.vy = -700;
        // goo is a bit sticky: damp blobs that rest on something
        const damp = b.touching > 0 ? 0.985 : 0.9996;
        b.vx *= damp;
        b.vy *= b.touching > 0 ? 0.993 : 1;
      }
    }
  }

  private walls(b: Blob) {
    const { left, right, bottom, corner } = JAR;
    let floor = false;
    if (b.x - b.r < left) {
      b.x = left + b.r;
      b.touching++;
    }
    if (b.x + b.r > right) {
      b.x = right - b.r;
      b.touching++;
    }
    if (b.y + b.r > bottom) {
      b.y = bottom - b.r;
      floor = true;
    }
    const cy = bottom - corner;
    if (b.y > cy) {
      const cxL = left + corner;
      const cxR = right - corner;
      const cx = b.x < cxL ? cxL : b.x > cxR ? cxR : NaN;
      if (!Number.isNaN(cx)) {
        const dx = b.x - cx;
        const dy = b.y - cy;
        const d = Math.hypot(dx, dy) || 0.0001;
        const maxD = Math.max(0, corner - b.r);
        if (d > maxD) {
          b.x = cx + (dx / d) * maxD;
          b.y = cy + (dy / d) * maxD;
          floor = true;
        }
      }
    }
    if (floor) {
      b.touching++;
      if (b.fresh && !this.contacts.some((c) => c.fresh === b)) {
        this.contacts.push({ fresh: b, other: null, speed: Math.abs(b.vy) });
      }
    }
  }
}
