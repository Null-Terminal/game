import { isInRange, isPositive } from "#utils/validators";

import type * as t from "#lib/animation-definition/types";

export type * from "#lib/animation-definition/types";

export class AnimationDefinition {
  static fromRaw(animation: t.RawAnimation): AnimationDefinition {
    // Имена и параметры расширений проверяют их фабрики при загрузке
    return new AnimationDefinition(animation as t.Animation);
  }

  static fromJSON(json: string): AnimationDefinition {
    let data = JSON.parse(json);

    if (data === null || typeof data !== "object") {
      const got = data === null ? "null" : typeof data;
      throw new TypeError(`${this.name}: expected object with "sprites" array, got ${got}`);
    }

    if ("frames" in data) {
      try {
        data = this.fromTexturePacker(data);

      } catch (cause) {
        throw new TypeError(`${this.name}: TexturePacker parse failed`, { cause });
      }
    }

    if (!Array.isArray(data.sprites)) {
      throw new TypeError(`${this.name}: expected object with "sprites" array`);
    }

    return this.fromRaw(data);
  }

  static fromTexturePacker(data: t.TexturePacker): { sprites: t.SpriteDescriptor[] } {
    const sprites: t.SpriteDescriptor[] = [];

    for (const { frame, duration } of Object.values(data.frames)) {
      sprites.push({
        x: frame.x,
        y: frame.y,
        width: frame.w,
        height: frame.h,
        duration,
        spriteId: ""
      });
    }

    return { sprites };
  }

  readonly params: Readonly<t.AnimationParameters>;

  get length(): number {
    return this.#sprites.length;
  }

  get totalFrameDurationSeconds(): number {
    return this.#sprites.reduce((total, frame) => total + frame.duration, 0) / 1000;
  }

  readonly #sprites: readonly t.SpriteDescriptor[];

  constructor(animation: t.Animation) {
    this.#sprites = animation.sprites;

    this.params = {
      speed: 1,
      scale: 1,
      opacity: 1,
      loopFrom: 0,
      order: "forward",
      ...animation.params
    };

    this.#validatePlayback();
    this.#validateRegion(this.params.collisionBounds, "collisionBounds");

    for (const axis of ["width", "height"] as const) {
      this.#validateRegion(this.params.repeat?.[axis], `repeat.${axis}`);
    }
  }

  isEmpty() {
    return this.#sprites.length === 0;
  }

  at(index: number): Readonly<t.SpriteDescriptor> | undefined {
    return this.#sprites.at(index);
  }

  randomIndex(): number {
    return Math.floor(Math.random() * this.#sprites.length);
  }

  *clips(): IterableIterator<[string, AnimationDefinition]> {
    // У клипов собственные хуки и порядок воспроизведения
    const { clips, hooks: _hooks, ...params } = this.params;

    if (clips == null) {
      return;
    }

    for (const [name, clip] of Object.entries(clips)) {
      const { from, to } = clip;

      if (![from, to].every((index) => Number.isInteger(index) && index >= 0 && index < this.length)) {
        throw new RangeError(`Invalid frame range for clip "${name}": ${from}..${to}`);
      }

      const sprites = this.#sprites.slice(Math.min(from, to), Math.max(from, to) + 1);

      if (from > to) {
        sprites.reverse();
      }

      const clipParams: t.RawAnimationParameters = {
        ...params,
        speed: clip.speed ?? params.speed,
        scale: clip.scale ?? params.scale,
        opacity: clip.opacity ?? params.opacity,
        order: clip.order ?? "forward",
        loopFrom: clip.loopFrom ?? 0
      };

      if (clip.flipX != null) {
        clipParams.flipX = clip.flipX;
      }

      if (clip.flipY != null) {
        clipParams.flipY = clip.flipY;
      }

      if (clip.frameDurationRange != null) {
        clipParams.frameDurationRange = clip.frameDurationRange;
      }

      if (clip.hooks != null) {
        clipParams.hooks = clip.hooks;
      }

      if (clip.decorators != null) {
        clipParams.decorators = [...(params.decorators ?? []), ...clip.decorators];
      }

      yield [name, AnimationDefinition.fromRaw({ sprites, params: clipParams })];
    }
  }

  toDataURL() {
    const data = encodeURIComponent(JSON.stringify({ params: this.params, sprites: this.#sprites }));
    return `data:application/json,${data}`;
  }

  [Symbol.iterator]() {
    return this.#sprites.values();
  }

  #validatePlayback() {
    const { order, speed, scale, opacity, loopFrom, frameDurationRange } = this.params;

    if (order !== "forward" && order !== "ping-pong" && order !== "random") {
      throw new RangeError(`Unknown animation order: ${order}`);
    }

    if (!isPositive(speed)) {
      throw new RangeError("Animation speed must be positive and finite");
    }

    if (!isPositive(scale)) {
      throw new RangeError("Animation scale must be positive and finite");
    }

    if (!isInRange(opacity, 0, 1)) {
      throw new RangeError("Animation opacity must be between 0 and 1");
    }

    // Пустое определение в редакторе сохраняет начальное значение loopFrom
    if (loopFrom !== 0 && (!Number.isInteger(loopFrom) || loopFrom < 0 || loopFrom >= this.length)) {
      throw new RangeError(`Invalid loopFrom: ${loopFrom} for ${this.length} frames`);
    }

    if (frameDurationRange !== undefined) {
      if (!Array.isArray(frameDurationRange) || frameDurationRange.length !== 2) {
        throw new RangeError("frameDurationRange must contain two values");
      }

      const [min, max] = frameDurationRange;
      if (!Number.isInteger(min) || !Number.isInteger(max) || min <= 0 || max < min) {
        throw new RangeError("frameDurationRange must satisfy 0 < min <= max in integer milliseconds");
      }
    }

    for (const [index, sprite] of this.#sprites.entries()) {
      if (!isPositive(sprite?.duration)) {
        throw new RangeError(`Frame ${index} duration must be positive and finite`);
      }

      if (sprite.anchors != null) {
        this.#validateAnchors(sprite.anchors, index);
      }
    }
  }

  #validateAnchors(anchors: t.FrameAnchors, index: number) {
    for (const [name, anchor] of Object.entries(anchors)) {
      const { x, y, width = 0, height = 0 } = anchor;

      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        throw new RangeError(`Anchor "${name}" in frame ${index} must have finite coordinates`);
      }

      if (!isInRange(width, 0, Infinity) || !isInRange(height, 0, Infinity)) {
        throw new RangeError(`Anchor "${name}" in frame ${index} must have finite non-negative dimensions`);
      }
    }
  }

  #validateRegion(region: t.SpriteRegion | undefined, name: string) {
    if (region == null) {
      return;
    }

    const { x, y, width, height } = region;

    const validSize =
      isInRange(x, 0, Infinity) &&
      isInRange(y, 0, Infinity) &&
      Number.isFinite(width) && width > 0 &&
      Number.isFinite(height) && height > 0;

    if (!validSize || this.#sprites.some((sprite) => x + width > sprite.width || y + height > sprite.height)) {
      throw new RangeError(`${name} must fit within every sprite frame`);
    }
  }
}
