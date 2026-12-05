// Paint color model. Every blob stores how many unit drops of Red / Yellow / Blue
// it contains (RYB, the painter's color wheel). Its named color is the nearest
// entry of the 12-color wheel (+ Mud when all three primaries are mixed).

export type ColorId =
  | 'R' | 'Y' | 'B'
  | 'O' | 'G' | 'P'
  | 'RO' | 'YO' | 'YG' | 'BG' | 'BP' | 'RP'
  | 'N';

export type RYB = [number, number, number];

export interface PaintColor {
  id: ColorId;
  ryb: RYB;
  hex: string;
  light: string;
  dark: string;
  /** 1 primary, 2 secondary, 3 tertiary, 2 mud */
  tier: number;
  /** recipe shown in the color book */
  recipe: ColorId[];
}

const BASE: Array<[ColorId, RYB, string, number, ColorId[]]> = [
  ['R', [1, 0, 0], '#ff3d5a', 1, []],
  ['Y', [0, 1, 0], '#ffd23a', 1, []],
  ['B', [0, 0, 1], '#3b8cff', 1, []],
  ['O', [1, 1, 0], '#ff9124', 2, ['R', 'Y']],
  ['G', [0, 1, 1], '#2fcc63', 2, ['Y', 'B']],
  ['P', [1, 0, 1], '#a65bff', 2, ['R', 'B']],
  ['RO', [2, 1, 0], '#ff5f2e', 3, ['R', 'R', 'Y']],
  ['YO', [1, 2, 0], '#ffb31f', 3, ['Y', 'Y', 'R']],
  ['YG', [0, 2, 1], '#a3dc2e', 3, ['Y', 'Y', 'B']],
  ['BG', [0, 1, 2], '#14c4bd', 3, ['B', 'B', 'Y']],
  ['BP', [1, 0, 2], '#6457ff', 3, ['B', 'B', 'R']],
  ['RP', [2, 0, 1], '#f04aa6', 3, ['R', 'R', 'B']],
  ['N', [1, 1, 1], '#9b6a4c', 2, ['R', 'Y', 'B']],
];

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}

export function mixHex(a: string, b: string, t: number): string {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}

export const COLORS: Record<ColorId, PaintColor> = {} as Record<ColorId, PaintColor>;
for (const [id, ryb, hex, tier, recipe] of BASE) {
  COLORS[id] = {
    id,
    ryb,
    hex,
    light: mixHex(hex, '#ffffff', 0.55),
    dark: mixHex(hex, '#1a0b2e', 0.38),
    tier,
    recipe,
  };
}

export const ALL_COLORS: ColorId[] = BASE.map((b) => b[0]);
export const PRIMARIES: ColorId[] = ['R', 'Y', 'B'];
export const SECONDARIES: ColorId[] = ['O', 'G', 'P'];
export const TERTIARIES: ColorId[] = ['RO', 'YO', 'YG', 'BG', 'BP', 'RP'];

const NORM: Array<[ColorId, number, number, number]> = BASE.map(([id, [r, y, b]]) => {
  const s = r + y + b;
  return [id, r / s, y / s, b / s];
});

/** Nearest named color for a set of RYB unit counts. */
export function classify(c: RYB): ColorId {
  const s = c[0] + c[1] + c[2];
  if (s <= 0) return 'N';
  const r = c[0] / s, y = c[1] / s, b = c[2] / s;
  let best: ColorId = 'N';
  let bd = Infinity;
  for (const [id, nr, ny, nb] of NORM) {
    const d = (r - nr) ** 2 + (y - ny) ** 2 + (b - nb) ** 2;
    if (d < bd - 1e-9) {
      bd = d;
      best = id;
    }
  }
  return best;
}

export function primaryCounts(id: ColorId): RYB {
  if (id === 'N') return [1, 1, 1];
  return id === 'R' ? [1, 0, 0] : id === 'Y' ? [0, 1, 0] : [0, 0, 1];
}
