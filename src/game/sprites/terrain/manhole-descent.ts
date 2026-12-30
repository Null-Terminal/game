import { loadAnimation } from "#engine/animation";

export const closedManhole = await loadAnimation(import("#game/sprites/terrain/manhole-closed.webp"), {
  animation: import("#game/sprites/terrain/manhole-closed.animation.json")
});

const manhole = await loadAnimation(import("#game/sprites/terrain/manhole-descent.webp"), {
  animation: import("#game/sprites/terrain/manhole-descent.animation.json")
});

export const { descent, ascent } = manhole.clips;
