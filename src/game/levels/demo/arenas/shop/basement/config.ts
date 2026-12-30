import { shopInteriorConfig } from "#game/levels/demo/arenas/shop/interior/config";

export const shopBasementConfig = {
  backgroundColor: shopInteriorConfig.backgroundColor,
  music: { ...shopInteriorConfig.music, volume: 0.16 }
};
