import { GameObject } from "#engine/game-objects";

import type { LoadedAnimation } from "#engine/animation";
import type { DefaultGameObjectOptions, GameObjectOptions } from "#engine/game-objects";

export interface PlankFragmentEffects {
  // Длительность затухания в миллисекундах
  fadeDuration: number;

  // Ускорение падения обломков в пикселях на секунду в квадрате
  dropAcceleration: number;
}

type PlankFragmentsOptions = GameObjectOptions<DefaultGameObjectOptions & PlankFragmentEffects & {
  animation: LoadedAnimation;
}>;

export class PlankFragmentsObject extends GameObject<PlankFragmentsOptions> {
  override init() {
    const { animation: sprite, fadeDuration, dropAcceleration } = this.options;

    const frames = sprite.getSpriteFrames();
    const frameEnds: number[] = [];

    let duration = 0;

    for (const { duration: frameDuration } of sprite.animation) {
      duration += frameDuration;
      frameEnds.push(duration);
    }

    let frameIndex = 0;

    const anchors = sprite.animation.at(0)?.anchors;

    const left = anchors?.["plankLeft"];
    const right = anchors?.["plankRight"];

    const referenceWidth = left != null && right != null && right.x > left.x ?
      (right.x - left.x) * sprite.scale :
      sprite.maxWidth;

    const scale = this.width / referenceWidth;

    const width = sprite.maxWidth * scale;
    const height = sprite.maxHeight * scale;

    const offsetX = (this.width - width) / 2;
    const offsetY = (this.height - height) / 2;

    const fadeTime = Math.min(fadeDuration, duration);

    this.animation.play(() => ({
      sounds: sprite.sounds,

      draw({ ctx, x, y, toCanvasTop, elapsed }) {
        while (frameIndex < frameEnds.length - 1 && elapsed >= frameEnds[frameIndex]!) {
          frameIndex++;
        }

        const { globalAlpha } = ctx;

        const opacity = fadeTime > 0 ?
          Math.max(0, Math.min(1, (duration - elapsed) / fadeTime)) :
          1;

        const time = elapsed / 1000;
        const drop = dropAcceleration * time * time / 2;

        try {
          ctx.globalAlpha = globalAlpha * opacity;
          ctx.drawFrame(frames.get(frameIndex), x + offsetX, toCanvasTop(y) + offsetY + drop, width, height);

        } finally {
          ctx.globalAlpha = globalAlpha;
        }
      },

      advance: (elapsed) => {
        if (elapsed >= duration) {
          this.destroy();
        }
      }
    }));
  }
}
