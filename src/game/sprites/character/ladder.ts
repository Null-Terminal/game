import { loadAnimation } from "#engine/animation";

const sprite = import("#game/sprites/character/engineer-ladder.webp");

export const [ladderIdle, climbLadder] = await Promise.all([
  loadAnimation(sprite, { animation: import("#game/sprites/character/ladder-idle.animation.json") }),
  loadAnimation(sprite, { animation: import("#game/sprites/character/ladder.animation.json") })
]);
