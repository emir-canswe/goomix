// Minimal DevTools-protocol driver for headless Edge/Chrome (no dependencies).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const CANDIDATES = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
];

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function withBrowser(fn) {
  const bin = process.env.BROWSER_BIN || CANDIDATES.find((p) => existsSync(p));
  if (!bin) throw new Error('No Edge/Chrome found. Set BROWSER_BIN.');
  const port = 9300 + Math.floor(Math.random() * 500);
  const proc = spawn(bin, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--mute-audio', '--no-first-run',
    '--no-default-browser-check', `--user-data-dir=${join(tmpdir(), 'goomix-cdp-' + port)}`,
    `--remote-debugging-port=${port}`, 'about:blank',
  ], { stdio: 'ignore' });
  try {
    let target = null;
    for (let i = 0; i < 80 && !target; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        target = list.find((t) => t.type === 'page') ?? null;
      } catch {
        /* starting */
      }
      if (!target) await sleep(250);
    }
    if (!target) throw new Error('browser did not start');
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));
    let id = 0;
    const pending = new Map();
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      }
    };
    const send = (method, params = {}) =>
      new Promise((res, rej) => {
        const mid = ++id;
        pending.set(mid, (m) => (m.error ? rej(new Error(method + ': ' + m.error.message)) : res(m.result)));
        ws.send(JSON.stringify({ id: mid, method, params }));
      });
    await send('Page.enable');
    await send('Runtime.enable');
    const api = {
      send,
      async device(w, h, dpr = 3) {
        await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: true });
        await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      },
      async goto(url, wait = 2500) {
        await send('Page.navigate', { url });
        await sleep(wait);
      },
      async eval(expr) {
        const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'eval failed');
        return r.result.value;
      },
      async transparent() {
        await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
      },
      async waitTitle(title, ms = 15000) {
        const t0 = Date.now();
        while (Date.now() - t0 < ms) {
          if ((await api.eval('document.title')) === title) return;
          await sleep(100);
        }
        throw new Error('timeout waiting for ' + title);
      },
      async screenshot() {
        const { data } = await send('Page.captureScreenshot', { format: 'png' });
        return Buffer.from(data, 'base64');
      },
    };
    const out = await fn(api);
    ws.close();
    return out;
  } finally {
    proc.kill();
  }
}
