import { loadAnimation } from "#engine/animation";

export const soil = await loadAnimation(import("#game/sprites/terrain/soil.webp"), {
  animation: import("#game/sprites/terrain/soil.animation.json")
});
