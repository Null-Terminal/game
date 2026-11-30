import { cache } from "#utils/decorators/cache";

import type { AnimationDefinition } from "#lib/animation-definition";

import { resolveVisitors } from "#engine/game-objects/visitors";
import { resolveAnimationHooks } from "#engine/animation/hooks";

import type { LoadedSound } from "#engine/audio";
import type { BitmapFrames, FrameEffects, PatternAxis } from "#engine/animation/types";
import type { BBoxTuple } from "#engine/rtree";

const MAX_REPEAT_PATTERN_SIZE = 1024;
const DEFAULT_FRAME_EFFECTS: FrameEffects = {};

export class LoadedAnimation<S extends Record<string, LoadedSound> = Record<string, LoadedSound>> {
  name = "";

  readonly image;
  readonly animation: Readonly<AnimationDefinition>;
  readonly sounds: Readonly<S>;

  readonly visitors;
  readonly hooks;

  @cache
  get maxWidth(): number {
    return this.#maxWidth * this.scale;
  }

  @cache
  get maxHeight(): number {
    return this.#maxHeight * this.scale;
  }

  get collisionBounds() {
    return this.animation.params.collisionBounds;
  }

  @cache
  get scale(): number {
    const { params } = this.animation;

    let scaleX = 0;
    let scaleY = 0;

    if (params.maxWidth != null) {
      scaleX = params.maxWidth / this.#maxWidth;
    }

    if (params.maxHeight != null) {
      scaleY = params.maxHeight / this.#maxHeight;
    }

    if (scaleX > 0 && scaleY > 0) {
      return Math.min(scaleX, scaleY) * params.scale;
    }

    return (scaleX || scaleY || 1) * params.scale;
  }

  readonly #spriteFrames = new Map<string, BitmapFrames>();
  readonly #patternFrames = new Map<string, BitmapFrames>();

  @cache
  get #maxWidth(): number {
    let maxWidth = 0;

    for (const sprite of this.animation) {
      maxWidth = Math.max(maxWidth, sprite.width);
    }

    return maxWidth;
  }

  @cache
  get #maxHeight(): number {
    let maxHeight = 0;

    for (const sprite of this.animation) {
      maxHeight = Math.max(maxHeight, sprite.height);
    }

    return maxHeight;
  }

  constructor(image: ImageBitmap, animation: AnimationDefinition, sounds?: Readonly<S>) {
    this.image = image;
    this.animation = animation;
    this.sounds = sounds ?? ({} as S);
    this.visitors = resolveVisitors(this);
    this.hooks = resolveAnimationHooks(this);
  }

  getCollisionBounds(bbox: BBoxTuple, effectScale = 1): BBoxTuple {
    const bounds = this.collisionBounds;

    if (bounds == null) {
      return bbox;
    }

    const { x, y, width, height } = bounds;

    const scale = this.scale * effectScale;
    const spriteWidth = this.maxWidth * effectScale;
    const spriteHeight = this.maxHeight * effectScale;

    const [left, bottom, right, top] = bbox;

    return [
      left + x * scale,
      bottom + (spriteHeight - (y + height) * scale),
      right - (spriteWidth - (x + width) * scale),
      top - y * scale
    ];
  }

  getSpriteFrames(effects: FrameEffects = DEFAULT_FRAME_EFFECTS): BitmapFrames {
    const key = this.#getEffectsKey(effects);
    const fromCache = this.#spriteFrames.get(key);

    if (fromCache != null) {
      return fromCache;
    }

    const opacity = effects.opacity ?? this.animation.params.opacity;
    const scale = effects.scale ?? 1;
    const flipX = effects.flipX ?? false;
    const flipY = effects.flipY ?? false;

    const frames: (ImageBitmap | undefined)[] = [];
    const bakedEffects = { opacity, scale, flipX, flipY };

    const variant: BitmapFrames = {
      get: (index) => frames[index] ??= this.#bakeSpriteFrame(index, bakedEffects),

      matches: (next) => (
        (next.opacity ?? this.animation.params.opacity) === opacity &&
        (next.scale ?? 1) === scale &&
        (next.flipX ?? false) === flipX &&
        (next.flipY ?? false) === flipY
      )
    };

    this.#spriteFrames.set(key, variant);
    return variant;
  }

  getSpriteFrame(index: number, effects?: FrameEffects): ImageBitmap {
    return this.getSpriteFrames(effects).get(index);
  }

  getPatternFrames(width: number, height: number, effects?: FrameEffects): BitmapFrames;
  getPatternFrames(width: number, height: number, axis: PatternAxis, effects?: FrameEffects): BitmapFrames;
  getPatternFrames(
    width: number,
    height: number,
    axisOrEffects: PatternAxis | FrameEffects = DEFAULT_FRAME_EFFECTS,
    effects: FrameEffects = DEFAULT_FRAME_EFFECTS
  ): BitmapFrames {
    const axis = typeof axisOrEffects === "string" ? axisOrEffects : null;
    effects = typeof axisOrEffects === "string" ? effects : axisOrEffects;

    width = this.#resolveSize(width);
    height = this.#resolveSize(height);

    if (axis != null) {
      width = Math.min(width, MAX_REPEAT_PATTERN_SIZE);
      height = Math.min(height, MAX_REPEAT_PATTERN_SIZE);
    }

    const key = `${this.#getEffectsKey(effects)}-${width}-${height}-${axis ?? ""}`;
    const fromCache = this.#patternFrames.get(key);

    if (fromCache != null) {
      return fromCache;
    }

    const spriteFrames = this.getSpriteFrames(effects);
    const frames: (ImageBitmap | undefined)[] = [];
    const variant: BitmapFrames = {
      get: (index) =>
        frames[index] ??= this.#bakePatternFrame(index, width, height, axis, spriteFrames),

      matches: spriteFrames.matches
    };

    this.#patternFrames.set(key, variant);
    return variant;
  }

  getPatternFrame(index: number, width: number, height: number, effects?: FrameEffects): ImageBitmap;
  getPatternFrame(index: number, width: number, height: number, axis: PatternAxis, effects?: FrameEffects): ImageBitmap;
  getPatternFrame(
    index: number,
    width: number,
    height: number,
    axisOrEffects: PatternAxis | FrameEffects = DEFAULT_FRAME_EFFECTS,
    effects?: FrameEffects
  ): ImageBitmap {
    const frames = typeof axisOrEffects === "string" ?
      this.getPatternFrames(width, height, axisOrEffects, effects) :
      this.getPatternFrames(width, height, axisOrEffects);

    return frames.get(index);
  }

  #bakePatternFrame(
    index: number,
    width: number,
    height: number,
    axis: PatternAxis | null,
    spriteFrames: BitmapFrames
  ): ImageBitmap {
    const image = spriteFrames.get(index);
    const sprite = this.animation.at(index);

    if (sprite == null) {
      throw new Error(`${this.constructor.name}: Sprite frame ${index} not found (total: ${this.animation.length})`);
    }

    const region = axis == null ? null : this.animation.params.repeat?.[axis];

    const cellWidth = this.#getRepeatCellSize(region?.width, sprite.width, image.width);
    const cellHeight = this.#getRepeatCellSize(region?.height, sprite.height, image.height);

    if (axis != null) {
      width = Math.max(cellWidth, Math.floor(width / cellWidth) * cellWidth);
      height = Math.max(cellHeight, Math.floor(height / cellHeight) * cellHeight);
    }

    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d")!;

    let source: CanvasImageSource = image;

    if (region != null) {
      const fragment = new OffscreenCanvas(cellWidth, cellHeight);
      const fragmentCtx = fragment.getContext("2d")!;

      fragmentCtx.drawImage(
        image,
        region.x * image.width / sprite.width,
        region.y * image.height / sprite.height,
        region.width * image.width / sprite.width,
        region.height * image.height / sprite.height,
        0, 0, cellWidth, cellHeight
      );

      source = fragment;
    }

    ctx.fillStyle = ctx.createPattern(source, "repeat")!;
    ctx.fillRect(0, 0, width, height);

    return canvas.transferToImageBitmap();
  }

  #bakeSpriteFrame(index: number, effects: Required<FrameEffects>): ImageBitmap {
    const sprite = this.animation.at(index);

    if (sprite == null) {
      throw new Error(`${this.constructor.name}: Sprite frame ${index} not found (total: ${this.animation.length})`);
    }

    const resolvedScale = this.scale * effects.scale;

    const spriteWidth = sprite.width * resolvedScale;
    const spriteHeight = sprite.height * resolvedScale;

    const canvas = new OffscreenCanvas(spriteWidth, spriteHeight);
    const ctx = canvas.getContext("2d")!;

    const flipX = effects.flipX ? -1 : 1;
    const flipY = effects.flipY ? -1 : 1;

    ctx.scale(flipX, flipY);
    ctx.globalAlpha = effects.opacity;

    ctx.drawImage(
      this.image,

      sprite.x,
      sprite.y,
      sprite.width,
      sprite.height,

      0,
      0,
      spriteWidth * flipX,
      spriteHeight * flipY
    );

    return canvas.transferToImageBitmap();
  }

  #resolveSize(size: number): number {
    if (size < 32) {
      return 32;
    }

    if (size < 64) {
      return 64;
    }

    if (size < 128) {
      return 128;
    }

    if (size < 256) {
      return 256;
    }

    if (size < 512) {
      return 512;
    }

    if (size < 1024) {
      return 1024;
    }

    return size;
  }

  #getRepeatCellSize(regionSize: number | undefined, frameSize: number, imageSize: number) {
    return regionSize == null ? imageSize : Math.max(1, Math.round(regionSize * imageSize / frameSize));
  }

  #getEffectsKey(effects: FrameEffects) {
    const { opacity, scale, flipX, flipY } = effects;

    const effectiveOpacity = opacity ?? this.animation.params.opacity;

    return `${effectiveOpacity}-${scale ?? 1}-${flipX ?? false}-${flipY ?? false}`;
  }
}
