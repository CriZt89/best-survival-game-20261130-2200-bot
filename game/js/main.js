// main.js — Emberfall Vale: game loop, input, camera, lighting and rendering.
// Wren the forager must survive 5 days: gather by day, build fire before dark,
// cook, and drive off the gloomwolves that hunt at night.
import { World, DAY_LENGTH } from './world.js';
import { Player, HOTBAR } from './player.js';
import { WolfPack } from './enemies.js';
import { Hud } from './hud.js';
import { craft as doCraft } from './crafting.js';
import { Sfx } from './audio.js';
import { clamp } from './util.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 1280, H = 720;

class Fx {
  constructor(game) { this.game = game; this.texts = []; }
  text(x, y, str, color) { this.texts.push({ x, y, str, color, t: 1.4 }); }
  sfx(name) { this.game.sfx.play(name); }
  toast(msg) { this.game.hud.toast(msg); }
  update(dt) {
    for (const t of this.texts) { t.y -= 26 * dt; t.t -= dt; }
    this.texts = this.texts.filter((t) => t.t > 0);
  }
  draw(ctx) {
    ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'center';
    for (const t of this.texts) {
      ctx.globalAlpha = Math.min(1, t.t);
      ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
      ctx.strokeText(t.str, t.x, t.y);
      ctx.fillStyle = t.color; ctx.fillText(t.str, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }
}

class Game {
  constructor(seed) {
    this.seed = seed;
    this.sfx = new Sfx();
    this.cam = { x: 0, y: 0, w: W, h: H };
    this.reset(seed);
    this.hud = new Hud(this);
    this.fx = new Fx(this);
    this.input = { up: false, down: false, left: false, right: false, sprint: false, gather: false };
    this.craftOpen = false;
    this.started = false;
    this.over = false;
    this.won = false;
    this.kills = 0;
    this.darkCanvas = document.createElement('canvas');
    this.darkCanvas.width = W; this.darkCanvas.height = H;
    this.bindInput();
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
    // Debug / screenshot hooks (used by the maker's own screenshot script).
    window.__game = {
      game: this,
      setTime: (frac) => { this.world.time = frac * DAY_LENGTH; },
      setDay: (d) => { this.world.day = d; },
      spawnWolf: (dx, dy) => { this.wolves.wolves.push({ x: this.player.x + dx, y: this.player.y + dy, r: 15, hp: 34, maxHp: 34, speed: 120, facing: 1, anim: 0, biteCd: 0, fade: 1.2, shade: 0.7, hitCd: 0 }); },
      give: (k, n) => { this.player.inv[k] = (this.player.inv[k] || 0) + n; },
      openCraft: () => this.toggleCraft(true),
      start: () => this.start(),
    };
    this.applyShotMode();
  }

  reset(seed) {
    this.world = new World(seed);
    this.player = new Player();
    this.wolves = new WolfPack(seed);
    this.kills = 0;
    this.over = false; this.won = false;
    this.cam.x = this.player.x - W / 2; this.cam.y = this.player.y - H / 2;
  }

  start() {
    this.sfx.ensure();
    this.started = true;
    this.hud.hideTitle();
    this.hud.toast('🌲 Day 1 — gather wood, stone and berries before dusk.');
  }

  restart() {
    this.reset(this.seed + 7);
    document.getElementById('end-screen').classList.add('hidden');
    this.started = true;
    this.hud.hideTitle();
    this.hud.toast('🌲 A new dawn — gather, build, survive.');
  }

  craft(recipeId) {
    return doCraft(recipeId, this.player, this.world, this.fx);
  }

  toggleCraft(open) {
    this.craftOpen = open;
    this.hud.toggleCraft(open);
    if (open) this.hud.refresh(this.player, this.world);
  }

  bindInput() {
    const keymap = {
      KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
      KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
      ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyE: 'gather',
    };
    window.addEventListener('keydown', (e) => {
      if (keymap[e.code]) { this.input[keymap[e.code]] = true; e.preventDefault(); }
      if (e.key >= '1' && e.key <= '6') {
        this.player.selected = Number(e.key) - 1;
        const msg = this.player.useSelected(this.world, this.fx);
        if (msg) this.hud.toast(msg);
        this.hud.refresh(this.player, this.world);
      }
      if (e.code === 'KeyC' || e.code === 'Escape') this.toggleCraft(!this.craftOpen);
      if (e.code === 'KeyR' && this.over) this.restart();
    });
    window.addEventListener('keyup', (e) => {
      if (keymap[e.code]) this.input[keymap[e.code]] = false;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.started || this.over) return;
      this.sfx.ensure();
      const rect = canvas.getBoundingClientRect();
      const wx = this.cam.x + ((e.clientX - rect.left) / rect.width) * W;
      const wy = this.cam.y + ((e.clientY - rect.top) / rect.height) * H;
      this.player.facing = wx >= this.player.x ? 1 : -1;
      this.player.swingHatchet(this.fx);
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  applyShotMode() {
    const q = new URLSearchParams(location.search);
    const shot = q.get('shot');
    if (!shot) return;
    this.started = true;
    this.hud.hideTitle();
    if (shot === 'day') {
      this.world.time = 0.42 * DAY_LENGTH; // bright midday
      this.player.inv = { wood: 6, stone: 4, fiber: 3, berry: 5, mushroom: 2, meal: 1, torch: 0 };
      this.player.x += 40; this.player.y += 30;
    } else if (shot === 'night') {
      this.world.time = 0.80 * DAY_LENGTH; // deep night
      this.world.day = 2;
      this.player.inv = { wood: 8, stone: 6, fiber: 4, berry: 4, mushroom: 1, meal: 1, torch: 1 };
      this.world.addStructure('campfire', this.player.x + 70, this.player.y + 40);
      this.world.addStructure('wall', this.player.x - 90, this.player.y - 30);
      this.world.addStructure('torch', this.player.x + 120, this.player.y - 60);
      window.__game.spawnWolf(190, 60);
      window.__game.spawnWolf(-210, 90);
      this.hud.toast('🐺 Night of day 2 — the fire holds them back… barely.');
    } else if (shot === 'craft') {
      this.world.time = 0.30 * DAY_LENGTH; // morning
      this.player.inv = { wood: 12, stone: 8, fiber: 6, berry: 6, mushroom: 3, meal: 1, torch: 1 };
      this.world.addStructure('campfire', this.player.x + 80, this.player.y + 30);
      this.world.addStructure('wall', this.player.x - 80, this.player.y + 10);
      this.toggleCraft(true);
      this.hud.toast('🔨 Crafting — turn the morning haul into safety.');
    }
  }

  loop(t) {
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    if (this.started && !this.over) this.update(dt);
    this.render();
    requestAnimationFrame((tt) => this.loop(tt));
  }

  update(dt) {
    this.world.update(dt);
    this.player.update(dt, this.input, this.world, this.fx);
    this.wolves.update(dt, this.world, this.player, this.fx);
    this.fx.update(dt);
    // Count wolves driven off.
    for (const w of this.wolves.wolves) {
      if (w.hp <= 0 && !w.counted) { w.counted = true; this.kills += 1; }
    }
    // Walls block wolves: push them out of wall circles.
    for (const s of this.world.structures) {
      if (s.type !== 'wall') continue;
      for (const w of this.wolves.wolves) {
        const dx = w.x - s.x, dy = w.y - s.y, d = Math.hypot(dx, dy);
        if (d < s.r + w.r && d > 0) { w.x = s.x + (dx / d) * (s.r + w.r); w.y = s.y + (dy / d) * (s.r + w.r); }
      }
    }
    // Win at the dawn of day 6; lose on death.
    if (this.world.day >= 6 && !this.over) {
      this.over = true; this.won = true;
      this.sfx.play('win');
      this.hud.showEnd(true, this.world.day, this.kills);
    } else if (this.player.dead && !this.over) {
      this.over = true; this.won = false;
      this.sfx.play('lose');
      this.hud.showEnd(false, this.world.day, this.kills);
    }
    this.hud.refresh(this.player, this.world);
  }

  render() {
    const p = this.player;
    this.cam.x = clamp(p.x - W / 2, 0, 2400 - W);
    this.cam.y = clamp(p.y - H / 2, 0, 1800 - H);
    const cam = this.cam;
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    // Sky-tinted ground.
    this.world.drawGround(ctx, cam);
    this.world.drawGrass(ctx, cam);
    this.world.drawResources(ctx);
    this.world.drawStructures(ctx);
    this.wolves.draw(ctx);
    this.player.draw(ctx);
    this.fx.draw(ctx);
    ctx.restore();

    // Night darkness + firelight.
    const dark = 1 - this.world.daylight();
    if (dark > 0.03) {
      const dc = this.darkCanvas.getContext('2d');
      dc.clearRect(0, 0, W, H);
      dc.fillStyle = `rgba(6,10,28,${0.82 * dark})`;
      dc.fillRect(0, 0, W, H);
      dc.globalCompositeOperation = 'destination-out';
      const punch = (sx, sy, r, a) => {
        const g = dc.createRadialGradient(sx, sy, 8, sx, sy, r);
        g.addColorStop(0, `rgba(0,0,0,${a})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        dc.fillStyle = g;
        dc.beginPath(); dc.arc(sx, sy, r, 0, Math.PI * 2); dc.fill();
      };
      punch(p.x - cam.x, p.y - cam.y, 150, 0.85);
      for (const s of this.world.structures) {
        if (s.type === 'campfire') punch(s.x - cam.x, s.y - cam.y, 230, 0.95);
        if (s.type === 'torch') punch(s.x - cam.x, s.y - cam.y, 120, 0.9);
      }
      dc.globalCompositeOperation = 'source-over';
      ctx.drawImage(this.darkCanvas, 0, 0);
    }

    // Rain streaks over everything.
    this.world.drawWeather(ctx, cam);

    // Fireflies at night.
    if (this.world.isNight) {
      ctx.fillStyle = 'rgba(220,255,140,0.8)';
      for (let i = 0; i < 14; i++) {
        const fx0 = ((i * 211 + this.world.time * 12) % (W + 40)) - 20;
        const fy = 120 + ((i * 157) % 420) + Math.sin(this.world.time * 2 + i) * 12;
        ctx.beginPath(); ctx.arc(fx0, fy, 2, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Vignette.
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.85);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    // Low-health heartbeat tint.
    if (p.hp < 30 && !p.dead) {
      ctx.fillStyle = `rgba(160,10,10,${0.10 + 0.08 * Math.sin(this.world.time * 6)})`;
      ctx.fillRect(0, 0, W, H);
    }
  }
}

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 20261130);
new Game(seed);
