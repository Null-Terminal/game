import { loadAnimation } from "#engine/animation";

const sprintSprite = import("#game/sprites/character/sprint.webp");

const groundSprite = import("#game/sprites/character/engineer.webp");
const stopSprite = import("#game/sprites/character/engineer-stop.webp");

export const [run, sneak, sprintStart, sprint, stop, fastStop] = await Promise.all([
  loadAnimation(groundSprite, {
    animation: import("#game/sprites/character/run.animation.json")
  }),

  loadAnimation(groundSprite, {
    animation: import("#game/sprites/character/sneak.animation.json")
  }),

  loadAnimation(sprintSprite, {
    animation: import("#game/sprites/character/sprint-start.animation.json")
  }),

  loadAnimation(sprintSprite, {
    animation: import("#game/sprites/character/sprint.animation.json")
  }),

  loadAnimation(stopSprite, {
    animation: import("#game/sprites/character/stop.animation.json")
  }),

  loadAnimation(stopSprite, {
    animation: import("#game/sprites/character/fast-stop.animation.json")
  })
]);
