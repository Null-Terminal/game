import { loadAnimation } from "#engine/animation";

export const shopInterior = await loadAnimation(import("#game/sprites/buildings/shop-interior.webp"), {
  animation: import("#game/sprites/buildings/shop-interior.animation.json")
});
