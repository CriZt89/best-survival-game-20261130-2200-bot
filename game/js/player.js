// player.js — Wren the forager: movement, vitals, gathering, eating.
import { clamp, dist } from './util.js';
import { WORLD_W, WORLD_H } from './world.js';

export const ITEMS = {
  wood: { name: 'Wood', icon: '🪵' },
  stone: { name: 'Stone', icon: '🪨' },
  fiber: { name: 'Fiber', icon: '🌿' },
  berry: { name: 'Berries', icon: '🫐' },
  mushroom: { name: 'Mushroom', icon: '🍄' },
  meal: { name: 'Cooked Meal', icon: '🍲' },
  torch: { name: 'Torch', icon: '🔥' },
};
export const HOTBAR = ['wood', 'stone', 'fiber', 'berry', 'mushroom', 'meal'];

export class Player {
  constructor() {
    this.x = WORLD_W / 2; this.y = WORLD_H / 2;
    this.r = 16;
    this.hp = 100; this.hunger = 100; this.stamina = 100;
    this.speed = 175;
    this.facing = 1; // 1 right, -1 left
    this.moving = false;
    this.swing = 0; // hatchet swing timer
    this.swingCd = 0;
    this.gatherT = 0; // hold-to-gather progress
    this.gatherTarget = null;
    this.inv = { wood: 0, stone: 0, fiber: 0, berry: 2, mushroom: 0, meal: 0, torch: 0 };
    this.selected = 3; // berries selected
    this.walkPhase = 0;
    this.hurtFlash = 0;
    this.dead = false;
  }

  update(dt, input, world, fx) {
    if (this.dead) return;
    let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    const len = Math.hypot(mx, my) || 1;
    mx /= len; my /= len;
    const sprint = input.sprint && this.stamina > 1 && (mx !== 0 || my !== 0);
    const sp = this.speed * (sprint ? 1.55 : 1) * (this.hunger < 25 ? 0.8 : 1);
    this.x = clamp(this.x + mx * sp * dt, 24, WORLD_W - 24);
    this.y = clamp(this.y + my * sp * dt, 24, WORLD_H - 24);
    this.moving = mx !== 0 || my !== 0;
    if (mx !== 0) this.facing = mx > 0 ? 1 : -1;
    if (this.moving) this.walkPhase += dt * (sprint ? 13 : 9);
    this.stamina = clamp(this.stamina + (sprint ? -16 : 11) * dt, 0, 100);

    // Hunger drains; starving drains health.
    this.hunger = clamp(this.hunger - dt * 0.55, 0, 100);
    if (this.hunger <= 0) this.hp = clamp(this.hp - dt * 2.2, 0, 100);
    // Slow regen when well fed and safe-ish.
    if (this.hunger > 60 && this.hp > 0 && this.hp < 100) this.hp = clamp(this.hp + dt * 0.8, 0, 100);
    if (this.hp <= 0) { this.dead = true; }
    if (this.hurtFlash > 0) this.hurtFlash -= dt;
    if (this.swing > 0) this.swing -= dt;
    if (this.swingCd > 0) this.swingCd -= dt;

    // Hold E near a resource to gather it.
    const near = world.nearestResource(this.x, this.y, 52);
    if (input.gather && near && !this.swing) {
      if (this.gatherTarget !== near.obj) { this.gatherTarget = near.obj; this.gatherT = 0; }
      this.gatherT += dt;
      const need = near.kind === 'tree' ? 0.9 : near.kind === 'rock' ? 1.1 : 0.45;
      if (this.gatherT >= need) {
        this.gatherT = 0;
        this.collect(near, world, fx);
      }
    } else {
      this.gatherT = 0; this.gatherTarget = null;
    }
  }

  collect(near, world, fx) {
    const o = near.obj;
    o.hp -= 1;
    if (near.kind === 'tree') { this.inv.wood += 2; fx.text(o.x, o.y - 30, '+2 🪵 Wood', '#ffd98a'); fx.sfx('chop'); }
    if (near.kind === 'rock') { this.inv.stone += 2; fx.text(o.x, o.y - 30, '+2 🪨 Stone', '#cfd6dd'); fx.sfx('chop'); }
    if (near.kind === 'bush') {
      const n = Math.min(2, o.berries); o.berries -= n;
      this.inv.berry += n; fx.text(o.x, o.y - 30, `+${n} 🫐 Berries`, '#e08ab8'); fx.sfx('pickup');
      if (o.berries <= 0) o.hp = 0;
    }
    if (near.kind === 'mushroom') { this.inv.mushroom += 1; fx.text(o.x, o.y - 30, '+1 🍄 Mushroom', '#e8a35c'); fx.sfx('pickup'); }
    if (o.hp <= 0) fx.text(o.x, o.y - 48, near.kind === 'tree' ? 'Tree felled!' : near.kind === 'rock' ? 'Rock cleared!' : 'Picked clean!', '#fff');
  }

  swingHatchet(fx) {
    if (this.swingCd > 0 || this.dead) return false;
    this.swing = 0.28; this.swingCd = 0.38;
    fx.sfx('swing');
    return true;
  }

  useSelected(world, fx) {
    const key = HOTBAR[this.selected];
    if (key === 'berry' && this.inv.berry > 0) {
      this.inv.berry -= 1; this.hunger = clamp(this.hunger + 22, 0, 100);
      fx.text(this.x, this.y - 34, '+22 🍖', '#ffc46b'); fx.sfx('eat'); return 'Ate berries — hunger +22.';
    }
    if (key === 'mushroom' && this.inv.mushroom > 0) {
      this.inv.mushroom -= 1; this.hunger = clamp(this.hunger + 14, 0, 100); this.hp = clamp(this.hp + 4, 0, 100);
      fx.text(this.x, this.y - 34, '+14 🍖 +4 ❤', '#e8a35c'); fx.sfx('eat'); return 'Ate a mushroom — hunger +14, health +4.';
    }
    if (key === 'meal' && this.inv.meal > 0) {
      this.inv.meal -= 1; this.hunger = clamp(this.hunger + 55, 0, 100); this.hp = clamp(this.hp + 18, 0, 100);
      fx.text(this.x, this.y - 34, '+55 🍖 +18 ❤', '#ffd98a'); fx.sfx('eat'); return 'Ate a cooked meal — hunger +55, health +18.';
    }
    return null;
  }

  hurt(amount, fromX, fromY, fx) {
    if (this.dead || this.hurtFlash > 0) return;
    this.hp = clamp(this.hp - amount, 0, 100);
    this.hurtFlash = 0.45;
    const d = dist(this.x, this.y, fromX, fromY) || 1;
    this.x = clamp(this.x + ((this.x - fromX) / d) * 26, 24, WORLD_W - 24);
    this.y = clamp(this.y + ((this.y - fromY) / d) * 26, 24, WORLD_H - 24);
    fx.text(this.x, this.y - 34, `-${amount} ❤`, '#ff6b5e'); fx.sfx('hurt');
    if (this.hp <= 0) this.dead = true;
  }

  draw(ctx) {
    const bob = this.moving ? Math.sin(this.walkPhase) * 2 : 0;
    const flash = this.hurtFlash > 0 && Math.floor(this.hurtFlash * 14) % 2 === 0;
    ctx.save();
    ctx.translate(this.x, this.y + bob * 0.3);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(0, 14, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
    // Body — green forager cloak.
    ctx.fillStyle = flash ? '#ff8a7a' : '#3f7a34';
    ctx.beginPath(); ctx.ellipse(0, 2, 12, 14, 0, 0, Math.PI * 2); ctx.fill();
    // Belt + satchel.
    ctx.fillStyle = '#6b4a26'; ctx.fillRect(-12, 4, 24, 4);
    ctx.fillStyle = '#a87c44'; ctx.fillRect(this.facing * 8 - 4, 2, 8, 8);
    // Head + hood.
    ctx.fillStyle = flash ? '#ffb0a0' : '#f0c08a';
    ctx.beginPath(); ctx.arc(0, -14, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2e5a26';
    ctx.beginPath(); ctx.arc(0, -15, 10, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-10, -16); ctx.lineTo(0, -30); ctx.lineTo(10, -16); ctx.closePath(); ctx.fill();
    // Eyes.
    ctx.fillStyle = '#1c1c1c';
    ctx.fillRect(this.facing * 3 - 4, -15, 2.4, 2.4); ctx.fillRect(this.facing * 3 + 2, -15, 2.4, 2.4);
    // Hatchet in hand, swings on attack.
    const sw = this.swing > 0 ? Math.sin((0.28 - this.swing) / 0.28 * Math.PI) * -1.5 : 0;
    ctx.save();
    ctx.translate(this.facing * 14, 2);
    ctx.rotate(this.facing * (0.5 + sw));
    ctx.strokeStyle = '#6b4a26'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -16); ctx.stroke();
    ctx.fillStyle = '#b9c4cc'; ctx.fillRect(-6, -20, 12, 6);
    ctx.restore();
    ctx.restore();

    // Gather progress ring.
    if (this.gatherTarget) {
      const need = 0.9;
      ctx.strokeStyle = 'rgba(255,220,150,0.9)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(this.x, this.y - 26, 14, -Math.PI / 2, -Math.PI / 2 + (this.gatherT / need) * Math.PI * 2); ctx.stroke();
    }
  }
}
