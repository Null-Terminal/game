import { loadAnimation } from "#engine/animation";

// Гул, CC0: https://freesound.org/people/qubodup/sounds/861960/
export const hoverDisc = await loadAnimation(import("#game/sprites/platforms/hover-disc.webp"), {
  sprite: { removeBackground: true, tolerance: 30 },
  animation: import("#game/sprites/platforms/hover-disc.animation.json")
});
