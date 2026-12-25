import { World } from "#engine/game";
import { BackgroundObject } from "#engine/game-objects";

import type { LoadedAnimation } from "#engine/animation";
import type { AnimationSource } from "#engine/game-objects";

import { PlatformObject } from "#game/platforms/platform-object";
import { worldAnchor } from "#game/levels/demo/arenas/shop/door";

const backdrop: AnimationSource = (go) => ({
  draw({ ctx }) {
    const { fillStyle } = ctx;
    ctx.fillStyle = "#090A0B";
    ctx.fillRect(0, 0, go.canvas.width, go.canvas.height);
    ctx.fillStyle = fillStyle;
  }
});

export function createRoom(animation: LoadedAnimation, name: string, floorName: string) {
  const origin = { x: 0, y: 0 };
  const { maxWidth: width, maxHeight: height } = animation;

  const topLeft = worldAnchor(animation, "roomTopLeft", origin);
  const bottomRight = worldAnchor(animation, "roomBottomRight", origin);

  const floorY = bottomRight.y;

  const objects = World.of([
    [BackgroundObject, { show: backdrop }],
    [BackgroundObject, { name, show: animation, ...origin }],
    [PlatformObject, { name: floorName, bbox: [0, 0, width, floorY], visitors: animation.visitors }],
    [PlatformObject, { bbox: [0, floorY, topLeft.x, height] }],
    [PlatformObject, { bbox: [bottomRight.x, floorY, width, height] }],
    [PlatformObject, { bbox: [0, topLeft.y, width, height] }]
  ]);

  return { origin, floorY, objects, cameraFocus: { x: width / 2, y: height / 2, lockY: true } };
}
