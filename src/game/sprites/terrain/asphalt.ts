import { loadAnimation } from "#engine/animation";

// CC0: https://bigsoundbank.com/footsteps-shoe-on-concrete-s0514.html
// CC0: https://bigsoundbank.com/jumping-on-concrete-2-s1836.html
export const asphalt = await loadAnimation(import("#game/sprites/terrain/asphalt.webp"), {
  animation: import("#game/sprites/terrain/asphalt.animation.json")
});
