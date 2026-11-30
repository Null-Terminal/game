import { isInRange } from "#utils/validators";
import { SeededRandom } from "#utils/seeded-random";

import { EventEmitter, handler } from "#lib/event-emitter";

import type { RenderContext } from "#engine/rendering";

export interface LightningOptions {
  // Задержка до первого разряда, интервал и длительность вспышки в миллисекундах
  initialDelay: number;
  interval: readonly [number, number];
  duration: readonly [number, number];

  // Сила вспышки от 0 до 1 и вероятность повторного импульса
  strength: readonly [number, number];
  doubleFlashChance: number;

  // Диапазон числа боковых ветвей
  branches: readonly [number, number];

  // Левая и правая границы появления в долях ширины экрана
  horizontalRange: readonly [number, number];

  // Начальное значение генератора случайных чисел
  seed: number;

  // Количество форм молнии, которые переиспользуются по кругу
  poolSize?: number;

  // Длина полоски и сторона квадратной текстуры ореола в пикселях
  lightTextureSize?: number;
}

export interface LightningBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface LightningStrike {
  image: ImageBitmap;
  bounds: LightningBounds;
  imageX: number;
  imageY: number;
  glowX: number;
  glowY: number;
  glowRadius: number;
}

export class Lightning {
  readonly options: Readonly<Required<LightningOptions>>;

  readonly emitter = new EventEmitter({
    strike: handler<void>()
  });

  readonly events = this.emitter.events;

  // Координаты узлов основного разряда: до 16 точек по два числа
  readonly #points = new Float32Array(32);
  readonly #releaseTexture: (image: ImageBitmap) => void;
  readonly #timingRandom: SeededRandom;
  readonly #shapeRandom: SeededRandom;
  readonly #strikes: LightningStrike[] = [];

  #nextStrike: number;
  #strikeStartedAt = -Infinity;

  #duration = 0;
  #strength = 0;
  #doubleFlash = false;

  #canvas: OffscreenCanvas | null = null;
  #skyLight: ImageBitmap | null = null;
  #glow: ImageBitmap | null = null;
  #strike: LightningStrike | null = null;
  #strikeIndex = 0;

  constructor(opts: LightningOptions, releaseTexture: (image: ImageBitmap) => void) {
    const { poolSize = 10, lightTextureSize = 256 } = opts;

    const invalidTiming =
      !isInRange(opts.initialDelay, 0, Infinity) ||
      !Lightning.#validRange(opts.interval, 0, Infinity) ||
      !Lightning.#validRange(opts.duration, 166, Infinity);

    const invalidFlash =
      !Lightning.#validRange(opts.strength, 0, 1) ||
      !isInRange(opts.doubleFlashChance, 0, 1);

    const invalidShape =
      !Lightning.#validRange(opts.branches, 0, 8) ||
      !opts.branches.every(Number.isInteger) ||
      !Lightning.#validRange(opts.horizontalRange, 0, 1);

    const hasInvalidOptions =
      !Number.isFinite(opts.seed) || invalidTiming || invalidFlash || invalidShape;

    if (hasInvalidOptions) {
      throw new RangeError("Lightning options contain an invalid seed, delay, range, or probability");
    }

    const invalidPool = !Number.isSafeInteger(poolSize) || poolSize < 1;
    const invalidLightTexture = !Number.isSafeInteger(lightTextureSize) || lightTextureSize < 1;
    if (invalidPool || invalidLightTexture) {
      throw new RangeError("Lightning pool size and light texture size must be positive integers");
    }

    this.options = {
      ...opts,
      poolSize,
      lightTextureSize,
      interval: [opts.interval[0], opts.interval[1]],
      duration: [opts.duration[0], opts.duration[1]],
      strength: [opts.strength[0], opts.strength[1]],
      branches: [opts.branches[0], opts.branches[1]],
      horizontalRange: [opts.horizontalRange[0], opts.horizontalRange[1]]
    };

    this.#timingRandom = new SeededRandom(opts.seed);
    this.#shapeRandom = new SeededRandom(opts.seed);
    this.#releaseTexture = releaseTexture;
    this.#nextStrike = opts.initialDelay;
  }

  reset() {
    this.#nextStrike = this.options.initialDelay;
    this.#strikeStartedAt = -Infinity;
    this.#timingRandom.reset(this.options.seed);
    this.#strike = null;
    this.#strikeIndex = 0;
  }

  clear() {
    this.#canvas = null;
    this.#releasePool();
    this.#releaseImage(this.#skyLight);
    this.#releaseImage(this.#glow);
    this.#skyLight = null;
    this.#glow = null;
    this.reset();
  }

  resize() {
    this.#releasePool();
    this.#canvas = null;
    this.#strikeStartedAt = -Infinity;
  }

  draw(ctx: RenderContext, elapsed: number, width: number, height: number, collectBounds = false): LightningBounds | null {
    if (elapsed >= this.#nextStrike) {
      this.#startStrike(elapsed, width, height);
    }

    const age = elapsed - this.#strikeStartedAt;

    if (age < 0 || age >= this.#duration) {
      return null;
    }

    const { image, bounds, imageX, imageY, glowX, glowY, glowRadius } = this.#strike!;
    const skyLight = this.#skyLight ??= this.#buildSkyLight();
    const glow = this.#glow ??= this.#buildGlow();
    const smoothing = ctx.imageSmoothingEnabled;
    ctx.save();
    ctx.globalAlpha = this.#flashOpacity(age) * this.#strength;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(skyLight, 0, 0, width, height);
    ctx.drawImage(glow, glowX - glowRadius, glowY - glowRadius, glowRadius * 2, glowRadius * 2);
    ctx.imageSmoothingEnabled = smoothing;
    ctx.drawImage(image, imageX, imageY);
    ctx.restore();

    return collectBounds ? bounds : null;
  }

  #startStrike(elapsed: number, width: number, height: number) {
    const { interval, duration, strength, doubleFlashChance } = this.options;

    this.#strikeStartedAt = elapsed;
    this.#nextStrike = elapsed + interval[0] + this.#timingRandom.next() * (interval[1] - interval[0]);

    this.#duration = duration[0] + this.#timingRandom.next() * (duration[1] - duration[0]);
    this.#strength = strength[0] + this.#timingRandom.next() * (strength[1] - strength[0]);
    this.#doubleFlash = this.#timingRandom.next() < doubleFlashChance;

    const index = this.#strikeIndex;
    this.#strikes[index] ??= this.#buildStrike(width, height);
    this.#strike = this.#strikes[index];
    this.#strikeIndex = (this.#strikeIndex + 1) % this.options.poolSize;
    this.emitter.emit(this.events.strike);
  }

  #flashOpacity(age: number) {
    // Первая вспышка, короткая пауза и второй импульс заканчиваются через 55, 115 и 165 мс
    if (age < 55) {
      return 1;
    }

    if (this.#doubleFlash) {
      if (age < 115) {
        return 0.15;
      }

      if (age < 165) {
        return 0.7;
      }

      return 0.7 * (this.#duration - age) / (this.#duration - 165);
    }

    // Одиночная вспышка плавно угасает после первого импульса
    return 0.45 * (this.#duration - age) / (this.#duration - 55);
  }

  #buildStrike(width: number, height: number): LightningStrike {
    const [left, right] = this.options.horizontalRange;
    const startX = width * (left + this.#shapeRandom.next() * (right - left));
    const startY = -10 + this.#shapeRandom.next() * height * 0.18;
    const endY = Math.min(height * (0.35 + this.#shapeRandom.next() * 0.4), height - 100);
    const segments = 7 + Math.floor(this.#shapeRandom.next() * 9);
    const lean = (this.#shapeRandom.next() - 0.5) * Math.min(width * 0.3, 180);
    const jitter = 15 + this.#shapeRandom.next() * 70;

    const glowX = startX + lean * 0.5;
    const glowY = (startY + endY) * 0.5;
    const glowRadius = Math.max(width * 0.45, height * 0.6) * (0.8 + this.#shapeRandom.next() * 0.5);

    let x = startX;
    const bounds: LightningBounds = { left: x, top: startY, right: x, bottom: startY };
    const bolt = new Path2D();
    bolt.moveTo(x, startY);
    this.#points[0] = x;
    this.#points[1] = startY;

    for (let i = 1; i <= segments; i++) {
      x = Math.max(4, Math.min(width - 4, x + lean / segments + (this.#shapeRandom.next() - 0.5) * jitter));
      const y = startY + (endY - startY) * i / segments;

      this.#points[i * 2] = x;
      this.#points[i * 2 + 1] = y;
      this.#includePoint(bounds, x, y);
      bolt.lineTo(x, y);
    }

    const branches = this.#buildBranches(segments, bounds);

    // Оставляем запас для размытой обводки за пределами геометрии разряда
    const padding = 48;
    const imageX = Math.max(0, Math.floor(bounds.left - padding));
    const imageY = Math.max(0, Math.floor(bounds.top - padding));
    const imageWidth = Math.max(1, Math.min(width, Math.ceil(bounds.right + padding)) - imageX);
    const imageHeight = Math.max(1, Math.min(height, Math.ceil(bounds.bottom + padding)) - imageY);

    const canvas = this.#canvas ??= new OffscreenCanvas(imageWidth, imageHeight);
    if (canvas.width !== imageWidth) {
      canvas.width = imageWidth;
    }
    if (canvas.height !== imageHeight) {
      canvas.height = imageHeight;
    }

    const ctx = canvas.getContext("2d")!;
    ctx.save();
    ctx.translate(-imageX, -imageY);
    ctx.lineJoin = "miter";
    ctx.shadowColor = "#9CB8FF";
    ctx.shadowBlur = 18;
    ctx.strokeStyle = "#879FE0";
    ctx.lineWidth = 6;
    ctx.stroke(bolt);

    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#EEF5FF";
    ctx.lineWidth = 2;
    ctx.stroke(bolt);

    ctx.shadowBlur = 8;
    ctx.lineWidth = 1;
    for (const branch of branches) {
      ctx.stroke(branch);
    }
    ctx.restore();

    const debugPadding = 18;
    bounds.left = Math.max(0, bounds.left - debugPadding);
    bounds.top = Math.max(0, bounds.top - debugPadding);
    bounds.right = Math.min(width, bounds.right + debugPadding);
    bounds.bottom = Math.min(height, bounds.bottom + debugPadding);

    return { image: canvas.transferToImageBitmap(), bounds, imageX, imageY, glowX, glowY, glowRadius };
  }

  #releasePool() {
    for (const { image } of this.#strikes) {
      this.#releaseImage(image);
    }
    this.#strikes.length = 0;
    this.#strike = null;
    this.#strikeIndex = 0;
    this.#shapeRandom.reset(this.options.seed);
  }

  #releaseImage(image: ImageBitmap | null) {
    if (image != null) {
      this.#releaseTexture(image);
      image.close();
    }
  }

  #buildSkyLight() {
    const canvas = new OffscreenCanvas(1, this.options.lightTextureSize);
    const ctx = canvas.getContext("2d")!;
    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, "rgba(195, 210, 255, 0.27)");
    gradient.addColorStop(0.65, "rgba(170, 192, 245, 0.13)");
    gradient.addColorStop(1, "rgba(150, 175, 235, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.transferToImageBitmap();
  }

  #buildGlow() {
    const { lightTextureSize } = this.options;
    const canvas = new OffscreenCanvas(lightTextureSize, lightTextureSize);
    const ctx = canvas.getContext("2d")!;
    const center = lightTextureSize / 2;
    const gradient = ctx.createRadialGradient(center, center, 0, center, center, center);
    gradient.addColorStop(0, "rgba(185, 202, 255, 0.32)");
    gradient.addColorStop(1, "rgba(185, 202, 255, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.transferToImageBitmap();
  }

  #buildBranches(segments: number, bounds: LightningBounds) {
    const [minBranches, maxBranches] = this.options.branches;
    const count = minBranches + Math.floor(this.#shapeRandom.next() * (maxBranches - minBranches + 1));
    const branches: Path2D[] = [];

    for (let i = 0; i < count; i++) {
      const point = 2 + Math.floor(this.#shapeRandom.next() * (segments - 3));
      const x = this.#points[point * 2]!;
      const y = this.#points[point * 2 + 1]!;
      const direction = this.#shapeRandom.next() < 0.5 ? -1 : 1;
      const length = 35 + this.#shapeRandom.next() * 65;
      const middleX = x + direction * length * 0.45;
      const middleY = y + length * 0.35;
      const endX = x + direction * length;
      const endY = y + length * 0.7;

      const branch = new Path2D();
      branch.moveTo(x, y);
      branch.lineTo(middleX, middleY);
      branch.lineTo(endX, endY);
      branches.push(branch);

      this.#includePoint(bounds, middleX, middleY);
      this.#includePoint(bounds, endX, endY);
    }

    return branches;
  }

  #includePoint(bounds: LightningBounds, x: number, y: number) {
    bounds.left = Math.min(bounds.left, x);
    bounds.top = Math.min(bounds.top, y);
    bounds.right = Math.max(bounds.right, x);
    bounds.bottom = Math.max(bounds.bottom, y);
  }

  static #validRange(range: readonly [number, number], min: number, max: number) {
    return isInRange(range[0], min, max) && isInRange(range[1], min, max) && range[0] <= range[1];
  }
}
