import { loadAnimation } from "#engine/animation";

export const stay = await loadAnimation(import("#game/sprites/character/engineer-idle.webp"), {
  animation: import("#game/sprites/character/stay.animation.json")
});
