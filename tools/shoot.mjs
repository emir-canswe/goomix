// Screenshot tool with exact mobile device metrics (headless Edge/Chrome).
//   node tools/shoot.mjs <outDir> <width> <height> <dpr> <url> <name> [<url> <name>...]
// Requires the dev server (npm run dev) to be running.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { withBrowser } from './cdp-lib.mjs';

const [outDir, w, h, dpr, ...rest] = process.argv.slice(2);
if (!outDir || !rest.length) {
  console.log('usage: node tools/shoot.mjs <outDir> <w> <h> <dpr> <url> <name> [<url> <name>...]');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });
const jobs = [];
for (let i = 0; i < rest.length; i += 2) jobs.push({ url: rest[i], name: rest[i + 1] || `shot${i / 2}` });

await withBrowser(async (b) => {
  await b.device(Number(w), Number(h), Number(dpr));
  for (const job of jobs) {
    const wait = Number(new URL(job.url).searchParams.get('wait') ?? 2600);
    await b.goto(job.url, wait);
    const file = resolve(outDir, job.name + '.png');
    writeFileSync(file, await b.screenshot());
    console.log('saved', file);
  }
});
