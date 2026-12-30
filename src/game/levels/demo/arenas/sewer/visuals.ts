import type { AnimationFactory, LoadedAnimation } from "#engine/animation";

import { sewerConfig } from "#game/levels/demo/arenas/sewer/config";

export const sewerShaft = (pipe: LoadedAnimation): AnimationFactory => (go) => {
  const { hatch, tunnel, shaft } = sewerConfig;

  const wallFrame = pipe.getSpriteFrame(0);
  const wallHeight = hatch.surfaceY - tunnel.ceilingY + shaft.pipeOverlap;
  const wallWidth = go.width + shaft.wallThickness;
  const wallCount = Math.ceil(wallHeight / (pipe.maxHeight * wallWidth / pipe.maxWidth));
  const wallSectionHeight = wallHeight / wallCount;

  return {
    draw({ ctx, x, y, toCanvasTop }) {
      const top = toCanvasTop(y);
      const wallX = x + (go.width - wallWidth) / 2;

      for (let section = 0; section < wallCount; section++) {
        ctx.drawFrame(wallFrame, wallX, top + section * wallSectionHeight, wallWidth, wallSectionHeight);
      }
    }
  };
};
