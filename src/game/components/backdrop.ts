import type { FrameAnchor } from "#lib/animation-definition";

import { World } from "#engine/game";
import { BackgroundObject } from "#engine/game-objects";

import type { AnimationFactory, LoadedAnimation } from "#engine/animation";
import type { WorldObjects } from "#engine/game";

interface BackdropOptions {
  // Левый нижний угол спрайта в мире
  origin?: FrameAnchor;

  // Имя фона для отладки и инспектора
  name?: string;

  // Цвет заливки экрана под спрайтом, по умолчанию без заливки
  backgroundColor?: string;
}

const fill = (color: string): AnimationFactory => (go) => ({
  draw({ ctx }) {
    const { fillStyle } = ctx;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, go.canvas.width, go.canvas.height);
    ctx.fillStyle = fillStyle;
  }
});

export function createBackdrop(animation: LoadedAnimation, opts: BackdropOptions = {}) {
  const { origin = { x: 0, y: 0 }, name, backgroundColor } = opts;
  const { x, y } = origin;

  const objects: WorldObjects = [];

  if (backgroundColor !== undefined) {
    objects.push(...World.of([[BackgroundObject, { show: fill(backgroundColor) }]]));
  }

  objects.push(...World.of([
    [BackgroundObject, { ...(name === undefined ? {} : { name }), show: animation, x, y }]
  ]));

  const camera = {
    bounds: { left: x, bottom: y, right: x + animation.maxWidth, top: y + animation.maxHeight }
  };

  return { origin, objects, camera };
}
