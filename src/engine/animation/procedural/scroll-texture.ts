import type { LoadedAnimation } from "#engine/animation/loaded-animation";
import type { AnimationFactory } from "#engine/animation/types";

export interface ScrollTextureOptions {
  // Скорость в пикселях в секунду, положительное значение сдвигает текстуру влево
  speed: number;

  // Масштаб по ширине, по высоте текстура заполняет объект
  scale?: number;
}

// Повторяет первый кадр по горизонтали в пределах видимой части объекта
export function scrollTexture(texture: LoadedAnimation, opts: ScrollTextureOptions): AnimationFactory {
  const { speed, scale = 1 } = opts;
  const tileWidth = texture.maxWidth * scale;

  if (!Number.isFinite(speed) || !Number.isFinite(tileWidth) || tileWidth <= 0) {
    throw new RangeError("Expected finite scroll speed and positive tile width");
  }

  const image = texture.getSpriteFrame(0);
  const sourceScale = image.width / tileWidth;
  const speedPerMs = speed / 1000;

  return () => ({
    sounds: texture.sounds,

    draw({ ctx, x, y, width, height, elapsed, toCanvasTop }) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(height)) {
        return;
      }

      const left = Math.max(0, x);
      const right = Math.min(ctx.canvas.width, x + width);
      const top = toCanvasTop(y);

      if (left >= right || top >= ctx.canvas.height || top + height <= 0) {
        return;
      }

      const origin = x - elapsed * speedPerMs % tileWidth;
      const first = origin + Math.floor((left - origin) / tileWidth) * tileWidth;

      for (let tile = first; tile < right; tile += tileWidth) {
        const start = Math.max(tile, left);
        const end = Math.min(tile + tileWidth, right);
        const span = end - start;

        ctx.drawFrame(
          image,
          (start - tile) * sourceScale, 0, span * sourceScale, image.height,
          start, top, span, height
        );
      }
    }
  });
}
