import { loadAnimation } from "#engine/animation";

export const sewerPipe = await loadAnimation(import("#game/sprites/terrain/sewer-pipe.webp"), {
  animation: import("#game/sprites/terrain/sewer-pipe.animation.json")
});
