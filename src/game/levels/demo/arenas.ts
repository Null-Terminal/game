import { Arenas } from "#engine/game";

import type { ArenaDefinition } from "#engine/game";

import { createTransitions } from "#game/levels/demo/arenas/transitions";
import { createDemoLayout, enableDebug } from "#game/levels/demo/layout";

export function createDemoArenas(showSeams = false, debug = false) {
  const layout = createDemoLayout(showSeams).then((value) => {
    if (debug) {
      enableDebug(value.background);
      enableDebug(value.street);
      enableDebug(value.upper);
    }

    return value;
  });

  const arenas = Arenas.declare({
    street: async (): Promise<ArenaDefinition> => ({ objects: (await layout).street }),
    upper: async (): Promise<ArenaDefinition> => ({ objects: (await layout).upper }),
    background: async () => ({ objects: (await layout).background, autoUnload: false }),
    transitions: transitionSource
  });

  arenas.preload(arenas.refs.background, arenas.refs.street, arenas.refs.transitions);

  return arenas;

  function transitionSource(): ArenaDefinition {
    const objects = createTransitions(arenas.refs);

    if (debug) {
      enableDebug(objects);
    }

    return { objects, autoUnload: false };
  }
}
