// world.js — the vale itself: terrain, resources, day/night cycle, weather.
import { mulberry32, clamp, lerp, pick, smoothNoise } from './util.js';

export const WORLD_W = 2400;
export const WORLD_H = 1800;
export const DAY_LENGTH = 150; // seconds per full day

export class World {
  constructor(seed) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.time = 0.25 * DAY_LENGTH; // start at morning
    this.day = 1;
    this.rain = 0; // 0..1 rain intensity
    this.rainTimer = 40 + this.rng() * 60;
    this.trees = [];
    this.rocks = [];
    this.bushes = [];
    this.mushrooms = [];
    this.grass = [];
    this.structures = []; // campfires, walls, torches built by the player
    this.generate();
  }

  generate() {
    const rng = this.rng;
    const clearOf = (x, y, r) => {
      if (dist2(x, y, WORLD_W / 2, WORLD_H / 2) < 220 * 220) return false; // spawn clearing
      return true;
    };
    const place = (list, n, minR, maxR) => {
      let tries = 0;
      while (list.length < n && tries++ < n * 30) {
        const x = 60 + rng() * (WORLD_W - 120);
        const y = 60 + rng() * (WORLD_H - 120);
        if (!clearOf(x, y)) continue;
        if (this.pond && dist2(x, y, this.pond.x, this.pond.y) < (this.pond.r + 40) ** 2) continue;
        if (list.some((o) => dist2(x, y, o.x, o.y) < minR * minR)) continue;
        list.push({ x, y, r: minR + rng() * (maxR - minR), hp: 3, kind: 0, sway: rng() * Math.PI * 2 });
      }
    };
    // A still pond in the north-east corner.
    this.pond = { x: WORLD_W - 330, y: 300, r: 130 };
    place(this.trees, 90, 26, 34);
    this.trees.forEach((t) => { t.kind = Math.floor(rng() * 3); t.hp = 3; });
    place(this.rocks, 42, 20, 30);
    this.rocks.forEach((r) => { r.hp = 3; r.kind = Math.floor(rng() * 2); });
    place(this.bushes, 46, 18, 24);
    this.bushes.forEach((b) => { b.hp = 2; b.berries = 2 + Math.floor(rng() * 2); });
    place(this.mushrooms, 30, 10, 14);
    this.mushrooms.forEach((m) => { m.hp = 1; });
    for (let i = 0; i < 420; i++) {
      this.grass.push({ x: rng() * WORLD_W, y: rng() * WORLD_H, h: 6 + rng() * 10, ph: rng() * 6 });
    }
  }

  update(dt) {
    this.time += dt;
    if (this.time >= DAY_LENGTH) { this.time -= DAY_LENGTH; this.day += 1; }
    // Rain comes and goes in slow waves.
    this.rainTimer -= dt;
    if (this.rainTimer <= 0) {
      this.rain = this.rain > 0.3 ? 0 : 0.35 + this.rng() * 0.5;
      this.rainTimer = 30 + this.rng() * 70;
    }
  }

  get dayFrac() { return this.time / DAY_LENGTH; }
  get isNight() { const f = this.dayFrac; return f > 0.72 || f < 0.08; }
  get isDusk() { const f = this.dayFrac; return (f > 0.62 && f <= 0.72) || (f >= 0.08 && f < 0.16); }

  timeName() {
    const f = this.dayFrac;
    if (f < 0.08) return 'Deep Night';
    if (f < 0.16) return 'Dawn';
    if (f < 0.38) return 'Morning';
    if (f < 0.58) return 'Midday';
    if (f < 0.72) return 'Evening';
    if (f < 0.85) return 'Nightfall';
    return 'Deep Night';
  }

  // 0 = pitch dark, 1 = full daylight. Drives sky tint + light overlay.
  daylight() {
    const f = this.dayFrac;
    if (f < 0.08) return 0.12;
    if (f < 0.16) return lerp(0.12, 1, (f - 0.08) / 0.08);
    if (f < 0.62) return 1;
    if (f < 0.72) return lerp(1, 0.18, (f - 0.62) / 0.10);
    if (f < 0.85) return 0.18;
    return lerp(0.18, 0.12, (f - 0.85) / 0.15);
  }

  skyTint() {
    const d = this.daylight();
    if (d > 0.9) return { top: '#7ec8e8', bot: '#cfeeda' };
    if (d > 0.5) return { top: '#e8a35c', bot: '#f2d8a0' };
    return { top: '#0b1026', bot: '#1d2b4a' };
  }

  // Nearest gatherable resource of any kind within reach.
  nearestResource(x, y, reach) {
    let best = null, bestD = reach;
    const scan = (list, kind) => {
      for (const o of list) {
        if (o.hp <= 0) continue;
        const d = Math.hypot(o.x - x, o.y - y) - o.r;
        if (d < bestD) { bestD = d; best = { obj: o, kind }; }
      }
    };
    scan(this.trees, 'tree'); scan(this.rocks, 'rock');
    scan(this.bushes, 'bush'); scan(this.mushrooms, 'mushroom');
    return best;
  }

  addStructure(type, x, y) {
    const s = { type, x, y, r: type === 'wall' ? 26 : 20, hp: type === 'wall' ? 6 : 999, lit: true };
    this.structures.push(s);
    return s;
  }

  campfireNear(x, y, r) {
    return this.structures.some((s) => s.type === 'campfire' && Math.hypot(s.x - x, s.y - y) < r);
  }

  // --- drawing ---
  drawGround(ctx, cam) {
    const { x: cx, y: cy, w, h } = cam;
    for (let ty = Math.floor(cy / 120); ty <= Math.floor((cy + h) / 120); ty++) {
      for (let tx = Math.floor(cx / 120); tx <= Math.floor((cx + w) / 120); tx++) {
        const n = smoothNoise(tx * 0.7 + 3, ty * 0.7 + 7);
        const g = n > 0.62 ? '#3d5a2e' : n > 0.45 ? '#46682f' : '#527a35';
        ctx.fillStyle = g;
        ctx.fillRect(tx * 120, ty * 120, 120, 120);
        if (n > 0.55 && n < 0.58) { ctx.fillStyle = '#6b8f3e'; ctx.fillRect(tx * 120 + 30, ty * 120 + 40, 26, 10); }
      }
    }
    // Pond.
    const p = this.pond;
    ctx.fillStyle = '#3f7fa8';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * 0.72, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5ea8cc';
    ctx.beginPath(); ctx.ellipse(p.x - 12, p.y - 8, p.r * 0.7, p.r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r + 4, p.r * 0.72 + 4, 0, 0, Math.PI * 2); ctx.stroke();
  }

  drawGrass(ctx, cam) {
    ctx.strokeStyle = '#5d8a37'; ctx.lineWidth = 2;
    for (const g of this.grass) {
      if (g.x < cam.x - 20 || g.x > cam.x + cam.w + 20 || g.y < cam.y - 20 || g.y > cam.y + cam.h + 20) continue;
      const sway = Math.sin(this.time * 1.4 + g.ph) * 2;
      ctx.beginPath(); ctx.moveTo(g.x, g.y); ctx.lineTo(g.x + sway, g.y - g.h); ctx.stroke();
    }
  }

  drawResources(ctx) {
    for (const t of this.trees) {
      if (t.hp <= 0) { drawStump(ctx, t); continue; }
      const sway = Math.sin(this.time * 0.9 + t.sway) * 2;
      ctx.fillStyle = '#5a3d22'; ctx.fillRect(t.x - 5, t.y - 6, 10, 26);
      const greens = ['#2e6b2f', '#357a33', '#2a5e2b'];
      ctx.fillStyle = greens[t.kind];
      ctx.beginPath(); ctx.moveTo(t.x + sway - 26, t.y - 2);
      ctx.lineTo(t.x + sway, t.y - 58); ctx.lineTo(t.x + sway + 26, t.y - 2); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(t.x + sway - 19, t.y - 26);
      ctx.lineTo(t.x + sway, t.y - 74); ctx.lineTo(t.x + sway + 19, t.y - 26); ctx.closePath(); ctx.fill();
    }
    for (const r of this.rocks) {
      if (r.hp <= 0) continue;
      ctx.fillStyle = r.kind ? '#8d8d94' : '#7a7a80';
      ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#a9a9b0';
      ctx.beginPath(); ctx.ellipse(r.x - 5, r.y - 5, r.r * 0.45, r.r * 0.3, -0.4, 0, Math.PI * 2); ctx.fill();
    }
    for (const b of this.bushes) {
      if (b.hp <= 0) continue;
      ctx.fillStyle = '#3f7a2e';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c94f6d';
      for (let i = 0; i < b.berries; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.6;
        ctx.beginPath(); ctx.arc(b.x + Math.cos(a) * 10, b.y + Math.sin(a) * 7, 3.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    for (const m of this.mushrooms) {
      if (m.hp <= 0) continue;
      ctx.fillStyle = '#e8ddc0'; ctx.fillRect(m.x - 2, m.y - 4, 4, 8);
      ctx.fillStyle = '#d96a3b';
      ctx.beginPath(); ctx.arc(m.x, m.y - 4, 8, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(m.x - 4, m.y - 9, 2, 2); ctx.fillRect(m.x + 2, m.y - 7, 2, 2);
    }
  }

  drawStructures(ctx) {
    for (const s of this.structures) {
      if (s.type === 'campfire') {
        ctx.fillStyle = '#6e6e6e';
        ctx.beginPath(); ctx.arc(s.x, s.y, 18, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#4a4a4a';
        ctx.beginPath(); ctx.arc(s.x, s.y, 12, 0, Math.PI * 2); ctx.fill();
        const fl = 10 + Math.sin(this.time * 9 + s.x) * 3;
        ctx.fillStyle = '#ff9a2e';
        ctx.beginPath(); ctx.moveTo(s.x - 9, s.y + 4); ctx.quadraticCurveTo(s.x, s.y - fl - 12, s.x + 9, s.y + 4); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffe08a';
        ctx.beginPath(); ctx.moveTo(s.x - 5, s.y + 4); ctx.quadraticCurveTo(s.x, s.y - fl, s.x + 5, s.y + 4); ctx.closePath(); ctx.fill();
      } else if (s.type === 'wall') {
        ctx.fillStyle = '#7a5a30';
        ctx.fillRect(s.x - 26, s.y - 14, 52, 14);
        ctx.fillStyle = '#8f6c3a';
        ctx.fillRect(s.x - 26, s.y - 14, 52, 5);
        ctx.fillStyle = '#5a3d22';
        for (let i = -1; i <= 1; i++) ctx.fillRect(s.x + i * 17 - 1, s.y - 14, 2, 14);
      } else if (s.type === 'torch') {
        ctx.fillStyle = '#5a3d22'; ctx.fillRect(s.x - 2, s.y - 2, 4, 18);
        ctx.fillStyle = '#ffb347';
        ctx.beginPath(); ctx.arc(s.x, s.y - 6, 6 + Math.sin(this.time * 8) * 1.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  drawWeather(ctx, cam) {
    if (this.rain < 0.05) return;
    ctx.strokeStyle = 'rgba(180,200,230,0.5)'; ctx.lineWidth = 1;
    const n = Math.floor(this.rain * 90);
    for (let i = 0; i < n; i++) {
      const rx = cam.x + ((i * 137.5 + this.time * 300) % cam.w);
      const ry = cam.y + ((i * 89.3 + this.time * 520) % cam.h);
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 4, ry + 14); ctx.stroke();
    }
  }
}

function dist2(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
function drawStump(ctx, t) {
  ctx.fillStyle = '#6b4a26';
  ctx.beginPath(); ctx.ellipse(t.x, t.y + 8, 12, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#a87c44';
  ctx.beginPath(); ctx.ellipse(t.x, t.y + 7, 8, 4, 0, 0, Math.PI * 2); ctx.fill();
}
