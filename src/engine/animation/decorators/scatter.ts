import { SeededRandom } from "#utils/seeded-random";

import { decorate } from "#engine/animation/decorators/decorate";

import type { DecoratedAnimation } from "#engine/animation/decorators/decorated-animation";
import type { DecoratorInput } from "#engine/animation/decorators/types";
import type { AnimationSource } from "#engine/animation/types";
import type { AnimatedSprite, SpriteSource } from "#engine/game-objects";

interface Range {
  min: number;
  max: number;
}

export interface ScatterOptions {
  // Расстояние между источниками в пикселях
  spacing: number;

  // Положение источника внутри интервала, по умолчанию посередине
  offset?: number;

  // Отступ от верхнего и нижнего краёв в пикселях
  inset?: number;

  // Скорость сноса в пикселях в секунду, положительное значение направлено влево
  speed?: number;

  // Пауза между запусками одного источника в миллисекундах
  pauseMs: Range;

  // Диапазон масштаба спрайтов
  scale?: Range;

  // Начальное значение генератора для воспроизводимой расстановки
  seed?: number;
}

interface Source {
  pause: number;
  delay: number;
  scale: number;
  depth: number;
  startAt: number | null;
  sprite: AnimatedSprite | null;
}

// Распределяет спрайты поверх основной анимации и проигрывает их с разными паузами
export function scatter<T extends AnimationSource>(
  animation: DecoratorInput<T>,
  sprite: SpriteSource,
  opts: ScatterOptions
): DecoratedAnimation<T> {
  const { spacing, offset = 0.5, inset = 0, speed = 0 } = opts;
  const { seed = 0, pauseMs, scale = { min: 1, max: 1 } } = opts;

  if (!Number.isFinite(spacing) || spacing <= 0 || !Number.isFinite(inset) || inset < 0) {
    throw new RangeError("Expected positive spacing and non-negative inset");
  }

  if (!Number.isFinite(offset) || offset < 0 || offset > 1) {
    throw new RangeError("Expected scatter offset between 0 and 1");
  }

  if (!Number.isFinite(speed) || !Number.isFinite(seed)) {
    throw new RangeError("Expected finite scatter speed and seed");
  }

  validateRange(pauseMs, "pauseMs");
  validateRange(scale, "scale");

  if (scale.min === 0) {
    throw new RangeError("Expected positive sprite scale");
  }

  const speedPerMs = speed / 1000;

  return decorate(animation, (go, draw, onDestroy) => {
    const random = new SeededRandom(seed);
    const sources: Source[] = [];

    let first = 0;
    let end = 0;
    let destroyed = false;

    function setVisibleRange(from: number, to: number) {
      if (first === from && end === to) {
        return;
      }

      for (let i = first; i < end; i++) {
        if (i < from || i >= to) {
          const source = sources[i]!;
          source.sprite?.destroy();
          source.sprite = null;
          source.startAt = null;
        }
      }

      while (sources.length < to) {
        const pause = pauseMs.min + random.next() * (pauseMs.max - pauseMs.min);

        sources.push({
          pause,
          scale: scale.min + random.next() * (scale.max - scale.min),
          delay: random.next() * pause,
          depth: random.next(),
          startAt: null,
          sprite: null
        });
      }

      first = from;
      end = to;
    }

    onDestroy(() => {
      destroyed = true;
      setVisibleRange(0, 0);
    });

    return (frame) => {
      draw(frame);

      if (destroyed) {
        return;
      }

      const { ctx, x, y, width, height, elapsed } = frame;

      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(height)) {
        setVisibleRange(0, 0);
        return;
      }

      const left = Math.max(0, x);
      const right = Math.min(ctx.canvas.width, x + width);
      const top = frame.toCanvasTop(y);

      if (left >= right || top >= ctx.canvas.height || top + height <= 0) {
        setVisibleRange(0, 0);
        return;
      }

      const from = Math.floor((left - x) / spacing);
      const to = Math.min(Math.floor(width / spacing), Math.ceil((right - x) / spacing));

      setVisibleRange(from, to);

      const originX = x + frame.getScrollOffsetX();
      const originY = y + frame.getScrollOffsetY() + height;
      const spread = Math.max(0, height - 2 * inset);

      for (let i = first; i < end && !destroyed; i++) {
        const source = sources[i]!;
        source.startAt ??= elapsed + source.delay;

        if (elapsed < source.startAt) {
          continue;
        }

        const active = source.sprite ??= go.render.sprite(sprite, {
          once: true,
          anchorX: "center",
          anchorY: "center",
          effects: { scale: source.scale }
        });

        // Хук запуска спрайта может сменить анимацию владельца
        if (destroyed) {
          active.destroy();
          return;
        }

        const time = elapsed - source.startAt;
        active.advance(time);

        if (active.finished) {
          active.destroy();
          source.sprite = null;
          source.startAt = elapsed + source.pause;
          continue;
        }

        const dx = (i + offset) * spacing - time * speedPerMs;
        const depth = height / 2 + (source.depth - 0.5) * spread;

        active.draw(frame, originX + dx, originY - depth);
      }
    };
  });
}

function validateRange({ min, max }: Range, name: string) {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max < min) {
    throw new RangeError(`Invalid scatter ${name} range`);
  }
}
