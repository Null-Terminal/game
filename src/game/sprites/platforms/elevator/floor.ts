import { loadAnimation } from "#engine/animation";

// CC0: https://freesound.org/people/LeCASUAL/sounds/442414/
export const elevatorFloor = await loadAnimation(import("#game/sprites/platforms/elevator/floor.webp"), {
  sprite: { removeBackground: true, tolerance: 30 },
  animation: import("#game/sprites/platforms/elevator/floor.animation.json")
});
