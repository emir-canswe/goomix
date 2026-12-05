// Balance simulator: plays many games headlessly (AI player and random player)
// and prints how long they last and what they score.
//   node tools/sim.mjs [runs]
// Requires the dev server (npm run dev) to be running.
import { withBrowser } from './cdp-lib.mjs';

const runs = Number(process.argv[2] ?? 5);
const script = `(() => {
  const { game } = window.__goomix;
  function run(mode, ai, cap) {
    game.frozen = false; game.demo = true; game.ev = {}; game.autoplay = ai; game.start(mode);
    let t = 0, next = 0.8;
    while (game.state === 'playing' && t < cap) {
      if (!ai && t > next && game.canDrop()) { game.setAim(80 + Math.random() * 560); game.dropX = game.aimX; game.release(); next = t + 1.0; }
      game.update(1 / 60); t += 1 / 60;
    }
    return { secs: Math.round(t), score: game.score, drops: game.drops, orders: game.ordersDone, level: game.level };
  }
  const out = { endlessAI: [], endlessRandom: [], dailyAI: [], dailyRandom: [] };
  for (let i = 0; i < ${runs}; i++) {
    out.endlessAI.push(run('endless', true, 1500));
    out.endlessRandom.push(run('endless', false, 1500));
    out.dailyAI.push(run('daily', true, 600));
    out.dailyRandom.push(run('daily', false, 600));
  }
  return out;
})()`;

const res = await withBrowser(async (b) => {
  await b.device(390, 844, 1);
  await b.goto('http://localhost:5173/?shot=none', 2500);
  return b.eval(script);
});
const avg = (a, k) => Math.round(a.reduce((s, x) => s + x[k], 0) / a.length);
for (const [k, list] of Object.entries(res)) {
  console.log(
    k.padEnd(14),
    `avg secs ${String(avg(list, 'secs')).padStart(5)}  drops ${String(avg(list, 'drops')).padStart(5)}  score ${String(avg(list, 'score')).padStart(6)}  orders ${avg(list, 'orders')}  level ${avg(list, 'level')}`,
    '| scores:', list.map((x) => x.score).join(', '),
  );
}
