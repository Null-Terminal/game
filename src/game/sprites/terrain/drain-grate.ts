import { loadAnimation } from "#engine/animation";

export const drainGrate = await loadAnimation(import("#game/sprites/terrain/drain-grate.webp"), {
  animation: import("#game/sprites/terrain/drain-grate.animation.json")
});
