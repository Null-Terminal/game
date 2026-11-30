import { loadAnimation } from "#engine/animation";

// CC0: https://freesound.org/people/steaq/sounds/442161/
const sprite = import("#game/sprites/interactables/terminal-ai.webp");
const spriteOptions = { removeBackground: true, tolerance: 30 };

const [idle, activate, deactivate] = await Promise.all([
  loadAnimation(sprite, { sprite: spriteOptions, animation: import("#game/sprites/interactables/terminal-ai.animation.json") }),
  loadAnimation(sprite, { sprite: spriteOptions, animation: import("#game/sprites/interactables/terminal-ai-activate.animation.json") }),
  loadAnimation(sprite, { sprite: spriteOptions, animation: import("#game/sprites/interactables/terminal-ai-deactivate.animation.json") })
]);

export const aiTerminal = { idle, activate, deactivate };
