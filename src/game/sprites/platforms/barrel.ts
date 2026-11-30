import { loadAnimation } from "#engine/animation";

// CC0: https://freesound.org/people/Oilcan03/sounds/786977/
// CC0: https://freesound.org/people/GiocoSound/sounds/421141/
export const barrel = await loadAnimation(import("#game/sprites/platforms/barrel.webp"), {
  sprite: { removeBackground: true, tolerance: 30 },
  animation: import("#game/sprites/platforms/barrel.animation.json")
});
