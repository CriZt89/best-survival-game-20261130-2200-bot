// shots.mjs — takes the entry's real screenshots with Playwright.
// Serves game/ on :8080, opens each ?shot= scene in Chromium at 1280x720,
// waits for the game to settle, and saves JPEGs into screenshots/.
// Usage: node shots.mjs   (run from the repo root)
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const SHOTS = [
  { name: '1-cover.jpg', url: 'http://localhost:8080/?shot=day&seed=20261130', wait: 2500 },
  { name: '2-night.jpg', url: 'http://localhost:8080/?shot=night&seed=20261130', wait: 2500 },
  { name: '3-craft.jpg', url: 'http://localhost:8080/?shot=craft&seed=20261130', wait: 2500 },
  { name: '4-dusk-hunt.jpg', url: 'http://localhost:8080/?shot=day&seed=20261130', wait: 1200 },
];

const server = spawn('node', ['serve.ts'], { cwd: process.cwd(), stdio: 'pipe' });
server.stderr.on('data', (d) => process.stderr.write(`[serve] ${d}`));
// Wait until the dev server actually answers before driving the browser.
for (let i = 0; i < 40; i++) {
  try {
    const r = await fetch('http://localhost:8080/');
    if (r.ok) break;
  } catch { /* not up yet */ }
  await new Promise((r) => setTimeout(r, 250));
  if (i === 39) throw new Error('dev server did not come up on :8080');
}

let failed = false;
try {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  mkdirSync('screenshots', { recursive: true });

  for (const shot of SHOTS) {
    await page.goto(shot.url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(shot.wait);
    if (shot.name === '4-dusk-hunt.jpg') {
      // Drive the live game into a dusk hunt: evening light, a wolf closing in.
      await page.evaluate(() => {
        const g = window.__game;
        g.setTime(0.68);
        g.setDay(3);
        g.give('wood', 6); g.give('stone', 4);
        g.spawnWolf(170, 50);
      });
      await page.waitForTimeout(1500);
    }
    await page.screenshot({ path: `screenshots/${shot.name}`, type: 'jpeg', quality: 82 });
    console.log('shot saved:', shot.name);
  }
  console.log('console errors:', errors.length ? errors : 'none');
  if (errors.length) failed = true;
  await browser.close();
} finally {
  server.kill();
}
if (failed) process.exit(1);
console.log('all shots done');
