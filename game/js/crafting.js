// crafting.js — recipes: what gathering is for. Fire answers the night,
// walls answer the wolves, meals answer hunger.
import { ITEMS } from './player.js';

export const RECIPES = [
  {
    id: 'campfire', name: '🏕️ Campfire', cost: { wood: 5, stone: 3 },
    desc: 'Light + warmth. Gloomwolves will not cross its glow. Cook meals beside it.',
    needsFire: false,
  },
  {
    id: 'wall', name: '🪵 Wooden Wall', cost: { wood: 4 },
    desc: 'A stout log wall. Wolves cannot pass through it.',
    needsFire: false,
  },
  {
    id: 'torch', name: '🔥 Torch', cost: { wood: 2, fiber: 1 },
    desc: 'A hand torch that lights your steps at night.',
    needsFire: false,
  },
  {
    id: 'meal', name: '🍲 Cooked Meal', cost: { berry: 2, mushroom: 1 },
    desc: 'Hearty stew. Restores 55 hunger and 18 health. Needs a campfire nearby.',
    needsFire: true,
  },
];

export function canAfford(inv, cost) {
  return Object.entries(cost).every(([k, v]) => (inv[k] || 0) >= v);
}

export function costText(cost) {
  return Object.entries(cost).map(([k, v]) => `${v} ${ITEMS[k].icon} ${ITEMS[k].name}`).join(' + ');
}

export function craft(recipeId, player, world, fx) {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return 'Unknown recipe.';
  if (!canAfford(player.inv, recipe.cost)) return `Not enough: ${costText(recipe.cost)}.`;
  if (recipe.needsFire && !world.campfireNear(player.x, player.y, 130)) {
    return 'You need a campfire nearby to cook.';
  }
  for (const [k, v] of Object.entries(recipe.cost)) player.inv[k] -= v;
  if (recipeId === 'campfire') {
    world.addStructure('campfire', player.x + player.facing * 46, player.y + 20);
    fx.sfx('craft'); fx.toast('🏕️ Campfire lit! Its glow keeps the wolves back.');
    return 'Campfire built — the night just got safer.';
  }
  if (recipeId === 'wall') {
    world.addStructure('wall', player.x + player.facing * 46, player.y);
    fx.sfx('craft'); return 'Wooden wall raised.';
  }
  if (recipeId === 'torch') {
    player.inv.torch += 1;
    world.addStructure('torch', player.x + player.facing * 40, player.y + 14);
    fx.sfx('craft'); return 'Torch planted — it burns beside you.';
  }
  if (recipeId === 'meal') {
    player.inv.meal += 1;
    fx.sfx('cook'); fx.toast('🍲 A meal simmers over the fire…');
    return 'Cooked meal ready. Press its hotbar key to eat.';
  }
  return 'Crafted.';
}
