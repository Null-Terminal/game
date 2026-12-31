import { loadAnimation } from "#engine/animation";

export const ladderSection = await loadAnimation(import("#game/sprites/terrain/ladder.webp"), {
  animation: import("#game/sprites/terrain/ladder.animation.json")
});
