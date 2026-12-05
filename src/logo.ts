import { drawBlob } from './draw';

// GOOMIX wordmark. The double "O" are two of the blob mascots.
export function logoSvg(cls = 'logo'): string {
  const outline = '#3b1d6e';
  const letters: Array<[string, number, number, string, string]> = [
    ['G', 74, -7, '#ff6b81', '#ff3d5a'],
    ['M', 386, 4, '#5fe08f', '#2fcc63'],
    ['I', 476, -4, '#74b4ff', '#3b8cff'],
    ['X', 552, 7, '#c79bff', '#a65bff'],
  ];
  const blob = (cx: number, cy: number, light: string, base: string, dark: string, look: number, id: string) => `
    <defs><radialGradient id="${id}" cx="35%" cy="30%" r="80%">
      <stop offset="0" stop-color="${light}"/><stop offset=".5" stop-color="${base}"/><stop offset="1" stop-color="${dark}"/>
    </radialGradient></defs>
    <circle cx="${cx}" cy="${cy}" r="50" fill="${outline}" stroke="${outline}" stroke-width="26"/>
    <circle cx="${cx}" cy="${cy}" r="50" fill="url(#${id})" stroke="#fff" stroke-width="11"/>
    <ellipse cx="${cx - 18}" cy="${cy - 24}" rx="15" ry="8" fill="#fff" opacity=".8" transform="rotate(-35 ${cx - 18} ${cy - 24})"/>
    <ellipse cx="${cx - 15 + look}" cy="${cy - 2}" rx="7" ry="9.5" fill="${outline}"/>
    <ellipse cx="${cx + 15 + look}" cy="${cy - 2}" rx="7" ry="9.5" fill="${outline}"/>
    <circle cx="${cx - 17 + look}" cy="${cy - 6}" r="2.8" fill="#fff"/>
    <circle cx="${cx + 13 + look}" cy="${cy - 6}" r="2.8" fill="#fff"/>
    <ellipse cx="${cx - 29}" cy="${cy + 10}" rx="8" ry="4.5" fill="#ff5a96" opacity=".45"/>
    <ellipse cx="${cx + 29}" cy="${cy + 10}" rx="8" ry="4.5" fill="#ff5a96" opacity=".45"/>
    <path d="M${cx - 9 + look} ${cy + 11} q4.5 6 9 0 q4.5 6 9 0" fill="none" stroke="${outline}" stroke-width="3.6" stroke-linecap="round"/>`;
  const txt = letters
    .map(
      ([ch, x, rot, light, base], i) => `
    <defs><linearGradient id="lg${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${base}"/></linearGradient></defs>
    <g transform="rotate(${rot} ${x} 110)">
      <text x="${x}" y="160" stroke="${outline}" stroke-width="28" fill="${outline}">${ch}</text>
      <text x="${x}" y="160" stroke="#fff" stroke-width="12" fill="url(#lg${i})">${ch}</text>
    </g>`,
    )
    .join('');
  const drips = `
    <path d="M362 168 q0 26 9 26 q9 0 9 -26z" fill="#2fcc63" stroke="${outline}" stroke-width="5"/>
    <path d="M556 166 q0 20 7 20 q7 0 7 -20z" fill="#a65bff" stroke="${outline}" stroke-width="5"/>`;
  return `<svg class="${cls}" viewBox="0 0 620 215" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="GOOMIX">
    <g font-family="Fredoka, system-ui, sans-serif" font-weight="700" font-size="152" text-anchor="middle" stroke-linejoin="round" paint-order="stroke">
      ${drips}
      ${txt}
    </g>
    ${blob(174, 112, '#ffc27a', '#ff9124', '#d4620a', 3, 'bo1')}
    ${blob(282, 108, '#fff09a', '#ffd23a', '#d9a400', -3, 'bo2')}
  </svg>`;
}

/** Canvas version of the wordmark (uses the loaded Fredoka font). w = width in px. */
export function drawLogo(ctx: CanvasRenderingContext2D, cx: number, top: number, w: number) {
  const outline = '#3b1d6e';
  const k = w / 620;
  ctx.save();
  ctx.translate(cx - w / 2, top);
  ctx.scale(k, k);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // drips
  const drip = (x: number, y: number, len: number, wd: number, col: string) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x, y + len, x + wd / 2, y + len);
    ctx.quadraticCurveTo(x + wd, y + len, x + wd, y);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 5;
    ctx.fill();
    ctx.stroke();
  };
  drip(362, 168, 26, 18, '#2fcc63');
  drip(556, 166, 20, 14, '#a65bff');
  const letters: Array<[string, number, number, string, string]> = [
    ['G', 74, -7, '#ff6b81', '#ff3d5a'],
    ['M', 386, 4, '#5fe08f', '#2fcc63'],
    ['I', 476, -4, '#74b4ff', '#3b8cff'],
    ['X', 552, 7, '#c79bff', '#a65bff'],
  ];
  ctx.font = '700 152px Fredoka, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  for (const [ch, x, rot, light, base] of letters) {
    ctx.save();
    ctx.translate(x, 110);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.translate(-x, -110);
    ctx.strokeStyle = outline;
    ctx.lineWidth = 28;
    ctx.strokeText(ch, x, 160);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 12;
    ctx.strokeText(ch, x, 160);
    const g = ctx.createLinearGradient(0, 50, 0, 160);
    g.addColorStop(0, light);
    g.addColorStop(1, base);
    ctx.fillStyle = g;
    ctx.fillText(ch, x, 160);
    ctx.restore();
  }
  for (const [bx, by, cls] of [[174, 112, 'O'], [282, 108, 'Y']] as const) {
    ctx.fillStyle = outline;
    ctx.beginPath();
    ctx.arc(bx, by, 63, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(bx, by, 55.5, 0, Math.PI * 2);
    ctx.fill();
    drawBlob(ctx, { x: bx, y: by, r: 50, cls, mood: 'idle', outline: false, lookX: cls === 'O' ? 0.5 : -0.5 });
  }
  ctx.restore();
}
