import { loadAnimation } from "#engine/animation";

const sprite = import("#game/sprites/character/engineer-flight.webp");

export const [takeoff, fly, flyForward, flyEnd, flyFall] = await Promise.all([
  loadAnimation(sprite, {
    animation: import("#game/sprites/character/takeoff.animation.json")
  }),

  loadAnimation(sprite, {
    animation: import("#game/sprites/character/fly.animation.json")
  }),

  loadAnimation(sprite, {
    animation: import("#game/sprites/character/fly-forward.animation.json")
  }),

  loadAnimation(sprite, {
    animation: import("#game/sprites/character/fly-end.animation.json")
  }),

  loadAnimation(sprite, {
    animation: import("#game/sprites/character/fly-fall.animation.json")
  })
]);
