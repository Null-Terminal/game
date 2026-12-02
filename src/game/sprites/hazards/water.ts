import { loadAnimation } from "#engine/animation";

// Мокрые шаги, CC0: https://freesound.org/people/pascalcolors/sounds/787465/
export const water = await loadAnimation(import("#game/sprites/hazards/water.webp"), {
  animation: import("#game/sprites/hazards/water.animation.json")
});
