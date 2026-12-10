import { loadAnimation } from "#engine/animation";

const sprite = import("#game/sprites/character/engineer-fall.webp");

export const [jump, fall, land, down] = await Promise.all([
  loadAnimation(sprite, { animation: import("#game/sprites/character/jump.animation.json") }),
  loadAnimation(sprite, { animation: import("#game/sprites/character/fall.animation.json") }),
  loadAnimation(import("#game/sprites/character/down-up.webp"), {
    animation: import("#game/sprites/character/land.animation.json")
  }),
  loadAnimation(import("#game/sprites/character/engineer-idle.webp"), {
    animation: import("#game/sprites/character/down.animation.json")
  })
]);
