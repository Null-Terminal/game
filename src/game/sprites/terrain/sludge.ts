import { loadAnimation } from "#engine/animation";

export const [sludge, sludgeBubbles] = await Promise.all([
  loadAnimation(import("#game/sprites/terrain/sludge.webp"), {
    animation: import("#game/sprites/terrain/sludge.animation.json")
  }),

  loadAnimation(import("#game/sprites/terrain/sludge-bubbles.webp"), {
    animation: import("#game/sprites/terrain/sludge-bubbles.animation.json")
  })
]);
