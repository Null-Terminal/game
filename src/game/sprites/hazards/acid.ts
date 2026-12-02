import { loadAnimation } from "#engine/animation";

// Бульканье, CC0: https://freesound.org/people/AardsReal/sounds/842185/
// Шипение при контакте, CC0: https://freesound.org/people/bottles/sounds/382313/
export const acid = await loadAnimation(import("#game/sprites/hazards/acid.webp"), {
  animation: import("#game/sprites/hazards/acid.animation.json")
});
