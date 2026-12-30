import { Arenas } from "#engine/game";

import type { ArenaDefinition } from "#engine/game";

import { createTransitions } from "#game/levels/demo/arenas/transitions";
import { createShop, createShopBasement } from "#game/levels/demo/arenas/shop";
import { createSewer } from "#game/levels/demo/arenas/sewer";
import { createStreet } from "#game/levels/demo/arenas/street";
import { createDemoLayout } from "#game/levels/demo/layout";

export function createDemoArenas() {
  const layout = createDemoLayout();

  const arenas = Arenas.declare({
    street: async (): Promise<ArenaDefinition> => createStreet((await layout).street, arenas.refs.shop, arenas.refs.sewer),

    shop: (): Promise<ArenaDefinition> => createShop(arenas.refs.street, arenas.refs.basement),
    basement: (): Promise<ArenaDefinition> => createShopBasement(arenas.refs.shop, arenas.refs.street),
    sewer: (): Promise<ArenaDefinition> => createSewer(arenas.refs.street),

    upper: async (): Promise<ArenaDefinition> => ({ objects: (await layout).upper }),
    background: async () => ({ objects: (await layout).background, autoUnload: false }),
    transitions: (): ArenaDefinition => ({ objects: createTransitions(arenas.refs), autoUnload: false })
  });

  arenas.preload(arenas.refs.background, arenas.refs.street, arenas.refs.transitions);

  return arenas;
}
