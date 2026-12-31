import { loadAnimation } from "#engine/animation";

export const shopFacade = await loadAnimation(import("#game/sprites/buildings/shop-facade.webp"), {
  animation: import("#game/sprites/buildings/shop-facade.animation.json")
});
