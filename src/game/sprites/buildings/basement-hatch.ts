import { loadAnimation } from "#engine/animation";

export const basementHatch = await loadAnimation(import("#game/sprites/buildings/basement-hatch.webp"), {
  animation: import("#game/sprites/buildings/basement-hatch.animation.json")
});
