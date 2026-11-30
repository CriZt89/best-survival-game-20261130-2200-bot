// enemies.js — gloomwolves: the night's threat. They hunt by scent,
// shy away from campfire light, and can be driven off with the hatchet.
import { clamp, dist, mulberry32 } from './util.js';
import { WORLD_W, WORLD_H } from './world.js';

export class WolfPack {
  constructor(seed) {
    this.rng = mulberry32(seed ^ 0x9e3779b9);
    this.wolves = [];
    this.howlTimer = 20;
  }

  update(dt, world, player, fx) {
    // Spawn 2 + day wolves shortly after nightfall, up to a cap.
    if (world.isNight && this.wolves.length < Math.min(2 + world.day, 6)) {
      if (this.rng() < dt * 0.25) this.spawnNear(player);
    }
    if (world.isNight && this.howlTimer > 0) {
      this.howlTimer -= dt;
      if (this.howlTimer <= 0) { fx.sfx('howl'); fx.toast('🐺 A howl rolls through the dark…'); this.howlTimer = 45 + this.rng() * 30; }
    }
    for (const w of this.wolves) {
      if (w.hp <= 0) continue;
      w.anim += dt * 8;
      if (w.hitCd > 0) w.hitCd -= dt;
      const d = dist(w.x, w.y, player.x, player.y);
      const nearFire = world.campfireNear(w.x, w.y, 150);
      const fear = nearFire ? 1 : 0;
      let tx = player.x, ty = player.y;
      if (fear) { // Flee the firelight.
        const a = Math.atan2(w.y - player.y, w.x - player.x);
        tx = w.x + Math.cos(a) * 120; ty = w.y + Math.sin(a) * 120;
      }
      const dx = tx - w.x, dy = ty - w.y, len = Math.hypot(dx, dy) || 1;
      const sp = w.speed * (d < 220 && !fear ? 1.25 : 1);
      w.x = clamp(w.x + (dx / len) * sp * dt, 20, WORLD_W - 20);
      w.y = clamp(w.y + (dy / len) * sp * dt, 20, WORLD_H - 20);
      w.facing = dx > 0 ? 1 : -1;
      // Bite when close.
      if (d < 34 && !player.dead) {
        if (w.biteCd <= 0) {
          w.biteCd = 1.1;
          player.hurt(9 + Math.floor(world.day / 2), w.x, w.y, fx);
          fx.text(player.x, player.y - 44, '🐺 bite!', '#ff6b5e');
        }
      }
      if (w.biteCd > 0) w.biteCd -= dt;
      // Hatchet hits.
      if (player.swing > 0.12 && d < 62) {
        const ang = Math.atan2(player.y - w.y, player.x - w.x);
        const fang = Math.atan2(0, player.facing);
        if (Math.abs(ang - fang) < 1.3 || d < 40) this.hitWolf(w, 34, player, fx);
      }
    }
    // Dawn burns the pack off; corpses fade.
    if (!world.isNight) this.wolves = this.wolves.filter((w) => w.hp > 0 && this.rng() > dt * 0.2);
    else this.wolves = this.wolves.filter((w) => w.hp > 0 || w.fade > 0);
    for (const w of this.wolves) if (w.hp <= 0) w.fade -= dt;
  }

  spawnNear(player) {
    const a = this.rng() * Math.PI * 2;
    const r = 420 + this.rng() * 200;
    const x = clamp(player.x + Math.cos(a) * r, 30, WORLD_W - 30);
    const y = clamp(player.y + Math.sin(a) * r, 30, WORLD_H - 30);
    this.wolves.push({
      x, y, r: 15, hp: 34, maxHp: 34, speed: 118 + this.rng() * 22,
      facing: 1, anim: 0, biteCd: 0, hitCd: 0, fade: 1.2, shade: 0.55 + this.rng() * 0.3,
    });
  }

  hitWolf(w, dmg, player, fx) {
    if (w.hp <= 0 || w.hitCd > 0) return;
    w.hitCd = 0.3;
    w.hp -= dmg;
    const d = dist(w.x, w.y, player.x, player.y) || 1;
    w.x = clamp(w.x + ((w.x - player.x) / d) * 30, 20, WORLD_W - 20);
    w.y = clamp(w.y + ((w.y - player.y) / d) * 30, 20, WORLD_H - 20);
    fx.text(w.x, w.y - 26, `-${dmg}`, '#ffd98a'); fx.sfx('hit');
    if (w.hp <= 0) { fx.text(w.x, w.y - 40, '🐺 driven off!', '#fff'); fx.sfx('wolfDown'); }
  }

  draw(ctx) {
    for (const w of this.wolves) {
      if (w.hp <= 0 && w.fade <= 0) continue;
      ctx.save();
      if (w.hp <= 0) ctx.globalAlpha = Math.max(0, w.fade);
      ctx.translate(w.x, w.y);
      const bob = Math.sin(w.anim) * 1.5;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(0, 12, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
      // Body — dark slate fur with a pale belly.
      ctx.fillStyle = `rgb(${38 + w.shade * 20},${40 + w.shade * 20},${52 + w.shade * 20})`;
      ctx.beginPath(); ctx.ellipse(0, bob * 0.4, 18, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6b6f7a';
      ctx.beginPath(); ctx.ellipse(0, 3 + bob * 0.4, 12, 6, 0, 0, Math.PI * 2); ctx.fill();
      // Head, ears, snout.
      const hx = w.facing * 18;
      ctx.fillStyle = `rgb(${38 + w.shade * 20},${40 + w.shade * 20},${52 + w.shade * 20})`;
      ctx.beginPath(); ctx.arc(hx, -4 + bob * 0.4, 9, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(hx - 6, -10); ctx.lineTo(hx - 3, -19); ctx.lineTo(hx, -10); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(hx + 2, -10); ctx.lineTo(hx + 5, -19); ctx.lineTo(hx + 8, -10); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#4a4e5c';
      ctx.beginPath(); ctx.ellipse(hx + w.facing * 8, -1 + bob * 0.4, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
      // Glowing eyes — the threat reads in the dark.
      ctx.fillStyle = '#ffcf3f';
      ctx.fillRect(hx + w.facing * 2 - 4, -7 + bob * 0.4, 2.6, 2.6);
      ctx.fillRect(hx + w.facing * 2 + 2, -7 + bob * 0.4, 2.6, 2.6);
      // Tail.
      ctx.strokeStyle = `rgb(${38 + w.shade * 20},${40 + w.shade * 20},${52 + w.shade * 20})`;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-w.facing * 16, -2); ctx.quadraticCurveTo(-w.facing * 26, -8 + bob, -w.facing * 24, 2); ctx.stroke();
      // Health pips when hurt.
      if (w.hp < w.maxHp && w.hp > 0) {
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(-14, -30, 28, 4);
        ctx.fillStyle = '#ff5a4a'; ctx.fillRect(-14, -30, 28 * (w.hp / w.maxHp), 4);
      }
      ctx.restore();
    }
  }
}
