import { loadAnimation } from "#engine/animation";

const atlas = import("#game/sprites/terrain/new-year.webp");

export const [newYearTree, newYearGreeting] = await Promise.all([
  loadAnimation(atlas, { animation: import("#game/sprites/terrain/new-year-tree.animation.json") }),
  loadAnimation(atlas, { animation: import("#game/sprites/terrain/new-year-greeting.animation.json") })
]);
