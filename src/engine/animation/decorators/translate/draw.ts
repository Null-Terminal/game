import type { AnimationDraw } from "#engine/animation/decorators/types";
import type { Motion } from "#engine/animation/decorators/translate/types";
import type { ObjectRenderPayload } from "#engine/game-objects/game-object/render";

export function drawTranslated(draw: AnimationDraw, frame: ObjectRenderPayload, dx: number, dy: number, motion?: Motion) {
  let progress = 1;

  if (motion != null) {
    const ms = motion.duration ?? Math.hypot(dx, dy) * 1000 / motion.speed;

    if (ms > 0) {
      progress = Math.min(frame.elapsed / ms, 1);
    }
  }

  const { ctx } = frame;
  ctx.save();

  try {
    ctx.translate(dx * progress, -dy * progress);
    draw(frame);

  } finally {
    ctx.restore();
  }
}
