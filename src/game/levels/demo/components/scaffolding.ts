import { foldDeps } from "#utils/fold-deps";

import type { WorldObjects } from "#engine/game";

const deps = {
  game: import("#engine/game"),
  objects: import("#engine/game-objects"),

  platform: import("#game/platforms/platform-object"),
  fallingPlatform: import("#game/platforms/falling-platform-object"),
  scaffoldFrame: import("#game/sprites/platforms/scaffold-frame"),
  scaffoldPlank: import("#game/sprites/platforms/scaffold-plank")
};

const frameX = 2730;
const frameY = 225;
const frameTiles = 11;
const tierHeight = 300;

const firstPlankX = 3020;
const firstPlankY = 543;
const columnWidth = 250;
const columnCount = 6;

// Колонки с хрупкими досками по ярусам. Нумерация начинается с нуля
const fragileColumnsByTier: ReadonlyArray<readonly number[]> = [[2, 4], [3, 5], [1, 4], [2, 5]];

export async function createScaffolding(firstTier: number, lastTier: number) {
  const { World, BackgroundObject, PlatformObject, FallingPlatformObject, scaffoldFrame, scaffoldPlank } = await foldDeps(deps);
  const frames: WorldObjects = [];
  const platforms: WorldObjects = [];
  const right = frameX + frameTiles * scaffoldFrame.maxWidth;

  for (let tier = firstTier; tier <= lastTier; tier++) {
    const bottom = frameY + tier * tierHeight;

    // Конечный bbox запекает повтор кадра по всей ширине ряда
    frames.push(...World.of([[BackgroundObject, {
      show: scaffoldFrame,
      stretch: "w",
      bbox: [frameX, bottom, right, bottom + scaffoldFrame.maxHeight]
    }]]));

    const y = firstPlankY + tier * tierHeight;
    const fragileColumns = fragileColumnsByTier[tier];

    for (let column = 0; column < columnCount; column++) {
      const x = firstPlankX + column * columnWidth;

      if (fragileColumns?.includes(column)) {
        platforms.push(...World.of([[FallingPlatformObject, {
          show: scaffoldPlank.intact,
          showBroken: scaffoldPlank.split,
          showCrushed: scaffoldPlank.crushed,
          fallAfterSeconds: 0.35,
          x,
          y
        }]]));

      } else {
        platforms.push(...World.of([[PlatformObject, { show: scaffoldPlank.intact, x, y }]]));
      }
    }
  }

  return { frames, platforms };
}
