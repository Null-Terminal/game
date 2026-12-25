import { Arenas } from "#engine/game";

import type { ArenaDefinition } from "#engine/game";

import { createTransitions } from "#game/levels/demo/arenas/transitions";
import { createShop, createShopEntrance, createShopBasement } from "#game/levels/demo/arenas/shop";
import { streetConfig } from "#game/levels/demo/arenas/street/config";
import { createDemoLayout } from "#game/levels/demo/layout";

export function createDemoArenas() {
  const layout = createDemoLayout();

  const arenas = Arenas.declare({
    street: async (): Promise<ArenaDefinition> => {
      const { street } = await layout;
      const entrance = createShopEntrance(arenas.refs.shop, street.shopFacade);

      return {
        objects: [...street.objects, ...entrance.objects],
        music: streetConfig.music,
        arrivals: {
          default: { spawn: entrance.spawn },
          fromBasement: { spawn: entrance.basementSpawn }
        }
      };
    },

    shop: async (): Promise<ArenaDefinition> => ({
      ...await createShop(arenas.refs.street, arenas.refs.basement),
      keepLoadedOnArrival: []
    }),

    basement: (): Promise<ArenaDefinition> => createShopBasement(arenas.refs.shop, arenas.refs.street),
    upper: async (): Promise<ArenaDefinition> => ({ objects: (await layout).upper }),
    background: async () => ({ objects: (await layout).background, autoUnload: false }),
    transitions: (): ArenaDefinition => ({ objects: createTransitions(arenas.refs), autoUnload: false })
  });

  arenas.preload(arenas.refs.background, arenas.refs.street, arenas.refs.transitions);

  return arenas;
}
