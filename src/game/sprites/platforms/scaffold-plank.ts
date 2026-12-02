import { loadAnimation } from "#engine/animation";

// CC0: https://freesound.org/people/thomasanthony321/sounds/682772/
// CC0: https://freesound.org/people/IPaddeh/sounds/422857/
// CC0: https://freesound.org/people/utsuru/sounds/183453/
const sprite = import("#game/sprites/platforms/scaffold-plank.webp");
const spriteOptions = { removeBackground: true, tolerance: 30 };

const [intact, broken] = await Promise.all([
  loadAnimation(sprite, {
    sprite: spriteOptions,
    animation: import("#game/sprites/platforms/scaffold-plank.animation.json")
  }),

  loadAnimation(sprite, {
    sprite: spriteOptions,
    animation: import("#game/sprites/platforms/scaffold-plank-broken.animation.json")
  })
]);

export const scaffoldPlank = { intact, broken };
