import { loadAnimation } from "#engine/animation";

// Звук подбора канистры и аптечки, CC0: https://freesound.org/people/mrickey13/sounds/518850/
export const fuelCanister = await loadAnimation(import("#game/sprites/interactables/fuel-canister.webp"), {
  sprite: { removeBackground: true, tolerance: 30 },
  animation: import("#game/sprites/interactables/fuel-canister.animation.json")
});
