import { foldDeps } from "#utils/fold-deps";

import type { WorldObjects } from "#engine/game";

import { demoConfig } from "#game/levels/demo/config";

const deps = {
  game: import("#engine/game"),
  objects: import("#engine/game-objects"),

  platform: import("#game/platforms/platform-object"),
  fallingPlatform: import("#game/platforms/falling-platform-object"),

  scaffoldFrame: import("#game/sprites/platforms/scaffold-frame"),
  scaffoldPlank: import("#game/sprites/platforms/scaffold-plank")
};

// Ярусы нумеруются от земли с нуля, обе границы включены
export async function createScaffolding(firstTier: number, lastTier: number) {
  const {
    World,
    BackgroundObject,
    PlatformObject,
    FallingPlatformObject,
    scaffoldFrame,
    scaffoldPlank
  } = await foldDeps(deps);

  const { x: left, frameTiles, planks } = demoConfig.scaffolding;
  const right = left + frameTiles * scaffoldFrame.maxWidth;
  const firstPlankX = left + planks.offsetX;

  const fragilePlank = {
    show: scaffoldPlank.intact,
    showBroken: scaffoldPlank.split,
    showCrushed: scaffoldPlank.crushed,
    fallAfterSeconds: planks.fallAfterSeconds
  };

  const frames: WorldObjects = [];
  const platforms: WorldObjects = [];

  for (let tier = firstTier; tier <= lastTier; tier++) {
    const bottom = demoConfig.groundY + tier * scaffoldFrame.maxHeight;
    const top = bottom + scaffoldFrame.maxHeight;

    // Конечный bbox запекает повтор кадра по всей ширине ряда
    frames.push(...World.of([[BackgroundObject, {
      show: scaffoldFrame,
      stretch: "w",
      bbox: [left, bottom, right, top]
    }]]));

    const y = top + planks.offsetY;
    const fragileColumns = planks.fragileColumnsByTier[tier];

    for (let column = 0; column < planks.count; column++) {
      const x = firstPlankX + column * planks.spacing;

      if (fragileColumns?.includes(column)) {
        platforms.push(...World.of([[FallingPlatformObject, { ...fragilePlank, x, y }]]));
      } else {
        platforms.push(...World.of([[PlatformObject, { show: scaffoldPlank.intact, x, y }]]));
      }
    }
  }

  return { frames, platforms };
}
