import { loadAnimation } from "#engine/animation";

// CC0: https://freesound.org/people/thomasanthony321/sounds/682772/
// CC0: https://freesound.org/people/IPaddeh/sounds/422857/
// CC0: https://freesound.org/people/utsuru/sounds/183453/
const sprite = import("#game/sprites/platforms/scaffold-plank.webp");
const spriteOptions = { removeBackground: true, tolerance: 30 };

const [intact, split, crushed] = await Promise.all([
  loadAnimation(sprite, {
    sprite: spriteOptions,
    animation: import("#game/sprites/platforms/scaffold-plank.animation.json")
  }),

  loadAnimation(import("#game/sprites/platforms/scaffold-plank-split.webp"), {
    animation: import("#game/sprites/platforms/scaffold-plank-split.animation.json")
  }),

  loadAnimation(import("#game/sprites/platforms/scaffold-plank-crush.webp"), {
    animation: import("#game/sprites/platforms/scaffold-plank-crush.animation.json")
  })
]);

export const scaffoldPlank = { intact, split, crushed };
