import { isInRange } from "#utils/validators";

import type * as t from "#lib/animation-definition/types";

export type * from "#lib/animation-definition/types";

export class AnimationDefinition {
  static fromJSON(json: string): AnimationDefinition {
    let data = JSON.parse(json);

    if ("frames" in data) {
      try {
        data = this.fromTexturePacker(data);

      } catch (cause) {
        throw new TypeError(`${this.constructor.name}: TexturePacker parse failed`, { cause });
      }
    }

    if (typeof data !== "object" || !("sprites" in data) || !Array.isArray(data.sprites)) {
      const got = data === null ? "null" : typeof data;
      throw new TypeError(`${this.constructor.name}: expected object with "sprites" array, got ${got}`);
    }

    return new AnimationDefinition(data);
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

    const order = animation.params?.order ?? "forward";

    switch (order) {
      case "forward":
      case "ping-pong":
      case "random":
        break;

      default:
        throw new RangeError(`Unknown animation order: ${order}`);
    }

    this.params = {
      speed: 1,
      scale: 1,
      opacity: 1,
      loopFrom: 0,
      ...animation.params,
      order
    };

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

  toDataURL() {
    const data = encodeURIComponent(JSON.stringify({ params: this.params, sprites: this.#sprites }));
    return `data:application/json,${data}`;
  }

  [Symbol.iterator]() {
    return this.#sprites.values();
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
