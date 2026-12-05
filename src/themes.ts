import type { PackId, ThemeId } from './storage';

export interface Theme {
  id: ThemeId;
  bg: string[];
  bokeh: string[];
  dots: string;
  glass: string;
  glassEdge: string;
  ink: string;
  card: string;
  cardInk: string;
  glow: boolean;
  price: number;
  ads: number;
  statusDark: boolean;
}

export const THEMES: Record<ThemeId, Theme> = {
  studio: {
    id: 'studio',
    bg: ['#ffe9f1', '#f3e4ff', '#dcd6ff'],
    bokeh: ['#ff9ec7', '#ffd36e', '#8fc7ff', '#b79bff'],
    dots: 'rgba(120, 80, 200, 0.06)',
    glass: 'rgba(255,255,255,0.32)',
    glassEdge: 'rgba(255,255,255,0.95)',
    ink: '#3b2766',
    card: 'rgba(255,255,255,0.86)',
    cardInk: '#3b2766',
    glow: false,
    price: 0,
    ads: 0,
    statusDark: true,
  },
  mint: {
    id: 'mint',
    bg: ['#e3fff3', '#d7f6ff', '#d2e3ff'],
    bokeh: ['#7ff0c4', '#b6f36b', '#7fd3ff', '#ffe08a'],
    dots: 'rgba(30, 120, 110, 0.07)',
    glass: 'rgba(255,255,255,0.34)',
    glassEdge: 'rgba(255,255,255,0.95)',
    ink: '#1d4250',
    card: 'rgba(255,255,255,0.88)',
    cardInk: '#1d4250',
    glow: false,
    price: 400,
    ads: 2,
    statusDark: true,
  },
  sunset: {
    id: 'sunset',
    bg: ['#ffd9a8', '#ffadb9', '#b39bff'],
    bokeh: ['#ffe36e', '#ff7aa8', '#ff9a5a', '#c9a7ff'],
    dots: 'rgba(140, 40, 90, 0.07)',
    glass: 'rgba(255,255,255,0.28)',
    glassEdge: 'rgba(255,255,255,0.9)',
    ink: '#4a1f4f',
    card: 'rgba(255,255,255,0.84)',
    cardInk: '#4a1f4f',
    glow: false,
    price: 800,
    ads: 3,
    statusDark: true,
  },
  night: {
    id: 'night',
    bg: ['#24124a', '#140b33', '#0a0720'],
    bokeh: ['#ff3fb4', '#3fd8ff', '#8a5bff', '#ffe14f'],
    dots: 'rgba(160, 140, 255, 0.07)',
    glass: 'rgba(140,120,255,0.10)',
    glassEdge: 'rgba(170,150,255,0.85)',
    ink: '#ffffff',
    card: 'rgba(40,24,90,0.82)',
    cardInk: '#ffffff',
    glow: true,
    price: 600,
    ads: 3,
    statusDark: false,
  },
};

export const THEME_ORDER: ThemeId[] = ['studio', 'mint', 'sunset', 'night'];

export interface Pack {
  id: PackId;
  price: number;
  ads: number;
}

export const PACKS: Record<PackId, Pack> = {
  classic: { id: 'classic', price: 0, ads: 0 },
  kitty: { id: 'kitty', price: 300, ads: 2 },
  bunny: { id: 'bunny', price: 500, ads: 3 },
  party: { id: 'party', price: 750, ads: 4 },
  cool: { id: 'cool', price: 0, ads: 3 },
  crown: { id: 'crown', price: 2500, ads: 0 },
};

export const PACK_ORDER: PackId[] = ['classic', 'kitty', 'bunny', 'party', 'cool', 'crown'];
