import { Arenas } from "#engine/game";

import type { ArenaDefinition } from "#engine/game";

import { createTransitions } from "#game/levels/demo/arenas/transitions";
import { createDemoLayout } from "#game/levels/demo/layout";

export function createDemoArenas() {
  const layout = createDemoLayout();

  const arenas = Arenas.declare({
    street: async (): Promise<ArenaDefinition> => ({ objects: (await layout).street }),
    upper: async (): Promise<ArenaDefinition> => ({ objects: (await layout).upper }),
    background: async () => ({ objects: (await layout).background, autoUnload: false }),
    transitions: transitionSource
  });

  arenas.preload(arenas.refs.background, arenas.refs.street, arenas.refs.transitions);

  return arenas;

  function transitionSource(): ArenaDefinition {
    return { objects: createTransitions(arenas.refs), autoUnload: false };
  }
}
