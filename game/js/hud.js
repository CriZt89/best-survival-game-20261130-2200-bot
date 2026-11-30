// hud.js — the HUD, craft menu, toasts, title and end screens (DOM layer).
import { ITEMS, HOTBAR } from './player.js';
import { RECIPES, canAfford, costText } from './crafting.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor(game) {
    this.game = game;
    this.toastTimer = null;
    this.buildHotbar();
    this.buildCraftList();
    $('start-btn').addEventListener('click', () => game.start());
    $('again-btn').addEventListener('click', () => game.restart());
  }

  buildHotbar() {
    const bar = $('hotbar');
    bar.innerHTML = '';
    HOTBAR.forEach((key, i) => {
      const d = document.createElement('div');
      d.className = 'slot'; d.id = `slot-${i}`;
      d.innerHTML = `<span class="icon">${ITEMS[key].icon}</span><span class="count">0</span><br><span class="key">${i + 1} · ${ITEMS[key].name}</span>`;
      bar.appendChild(d);
    });
  }

  buildCraftList() {
    const list = $('craft-list');
    list.innerHTML = '';
    for (const r of RECIPES) {
      const row = document.createElement('div');
      row.className = 'craft-row';
      row.innerHTML = `<div><b>${r.name}</b><br><span class="cost">${costText(r.cost)}${r.needsFire ? ' · 🔥 needs campfire' : ''}</span><br><span style="font-size:12px;opacity:.85">${r.desc}</span></div>`;
      const btn = document.createElement('button');
      btn.textContent = 'Craft';
      btn.addEventListener('click', () => {
        const msg = this.game.craft(r.id);
        this.toast(msg);
        this.refresh(this.game.player, this.game.world);
      });
      row.appendChild(btn);
      row.dataset.recipe = r.id;
      list.appendChild(row);
    }
  }

  refresh(player, world) {
    $('hp-fill').style.width = `${player.hp}%`;
    $('hp-num').textContent = Math.ceil(player.hp);
    $('hunger-fill').style.width = `${player.hunger}%`;
    $('hunger-num').textContent = Math.ceil(player.hunger);
    $('stam-fill').style.width = `${player.stamina}%`;
    $('stam-num').textContent = Math.ceil(player.stamina);
    $('day-label').textContent = `Day ${world.day} / 5`;
    $('time-label').textContent = world.timeName() + (world.rain > 0.3 ? ' · 🌧 Rain' : '');
    const f = world.dayFrac;
    $('sun-marker').style.left = `${8 + f * 88}px`;
    $('sun-marker').style.opacity = world.isNight ? 0.25 : 1;
    $('moon-marker').style.opacity = world.isNight ? 1 : 0.3;
    $('objective-sub').textContent =
      world.day >= 6 ? 'Dawn breaks — you survived!' :
      world.isNight ? 'Night! Stay near firelight — wolves hunt.' :
      world.isDusk ? 'Dusk falls — light a fire before dark.' :
      'Gather by day. Light a fire before dark.';
    HOTBAR.forEach((key, i) => {
      const slot = $(`slot-${i}`);
      slot.querySelector('.count').textContent = player.inv[key] || 0;
      slot.classList.toggle('selected', player.selected === i);
    });
    // Craft affordability.
    for (const row of document.querySelectorAll('.craft-row')) {
      const r = RECIPES.find((x) => x.id === row.dataset.recipe);
      const btn = row.querySelector('button');
      btn.disabled = !canAfford(player.inv, r.cost) ||
        (r.needsFire && !world.campfireNear(player.x, player.y, 130));
    }
  }

  toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.style.opacity = 1;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { t.style.opacity = 0; }, 2600);
  }

  toggleCraft(open) {
    $('craft-panel').classList.toggle('hidden', !open);
  }

  showTitle() {
    $('title-screen').classList.remove('hidden');
    $('end-screen').classList.add('hidden');
  }

  hideTitle() { $('title-screen').classList.add('hidden'); }

  showEnd(won, day, kills) {
    $('end-screen').classList.remove('hidden');
    $('end-title').textContent = won ? '🌅 YOU SURVIVED!' : '🥀 THE VALE CLAIMS YOU';
    $('end-text').textContent = won
      ? `Dawn of day 6 breaks over Emberfall Vale. You gathered, built, cooked and outlasted the gloomwolves for ${day - 1} days — the vale is yours, Wren.`
      : `You fell on day ${day}, with ${kills} ${kills === 1 ? 'wolf' : 'wolves'} driven off. The vale keeps its secrets… for now. Gather more, build sooner, eat often — and try again.`;
  }
}
