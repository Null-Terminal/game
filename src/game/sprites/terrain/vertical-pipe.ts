import { loadAnimation } from "#engine/animation";

export const verticalPipe = await loadAnimation(import("#game/sprites/terrain/vertical-pipe.webp"), {
  animation: import("#game/sprites/terrain/vertical-pipe.animation.json")
});
