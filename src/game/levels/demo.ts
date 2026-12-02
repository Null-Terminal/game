import { World } from "#engine/game";

import type { RenderCanvas } from "#engine/game";

import { PersonObject } from "#game/characters/person-object";
import { createDemoArenas } from "#game/levels/demo/arenas";
import { demoConfig } from "#game/levels/demo/config";
import { enableDebug } from "#game/levels/demo/layout";

import type { LevelOptions } from "#game/levels/types";

export function createLevel({ canvas, debug, showSeams }: LevelOptions): World {
  const player = World.of([[PersonObject, { ...demoConfig.playerSpawn }]]);

  if (debug) {
    enableDebug(player);
  }

  const arenas = createDemoArenas(showSeams, debug);
  preloadPersonAnimations(canvas);

  return new World({ persistentObjects: player, arenas });
}

function preloadPersonAnimations(canvas: RenderCanvas) {
  for (const animation of Object.values(PersonObject.animations)) {
    for (const flipX of [false, true]) {
      const frames = animation.getSpriteFrames({ flipX });

      for (let index = 0; index < animation.animation.length; index++) {
        canvas.preloadFrame(frames.get(index));
      }
    }
  }
}
