import { loadAnimation } from "#engine/animation";

const doorEntry = await loadAnimation(import("#game/sprites/character/engineer-door.webp"), {
  animation: import("#game/sprites/character/door.animation.json")
});

export const { turnBack, turnSideways, stairAscent } = doorEntry.clips;

export const stairDescent = await loadAnimation(import("#game/sprites/character/engineer-stairs.webp"), {
  animation: import("#game/sprites/character/stairs.animation.json")
});
