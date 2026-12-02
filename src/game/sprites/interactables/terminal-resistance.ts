import { loadAnimation } from "#engine/animation";

// CC0: https://freesound.org/people/steaq/sounds/442161/
const sprite = import("#game/sprites/interactables/terminal-resistance.webp");
const spriteOptions = { removeBackground: true, tolerance: 30 };

const [idle, activate, deactivate] = await Promise.all([
  loadAnimation(sprite, { sprite: spriteOptions, animation: import("#game/sprites/interactables/terminal-resistance.animation.json") }),
  loadAnimation(sprite, { sprite: spriteOptions, animation: import("#game/sprites/interactables/terminal-resistance-activate.animation.json") }),
  loadAnimation(sprite, { sprite: spriteOptions, animation: import("#game/sprites/interactables/terminal-resistance-deactivate.animation.json") })
]);

export const resistanceTerminal = { idle, activate, deactivate };
