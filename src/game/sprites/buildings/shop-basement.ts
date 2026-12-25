import { loadAnimation } from "#engine/animation";

export const shopBasement = await loadAnimation(import("#game/sprites/buildings/shop-basement.webp"), {
  animation: import("#game/sprites/buildings/shop-basement.animation.json")
});
