import { cache } from "#utils/decorators/cache";

import type { AnimationDefinition } from "#lib/animation-definition";

import { resolveVisitors } from "#engine/game-objects/visitors";
import { resolveAnimationHooks } from "#engine/animation/hooks";
import { resolveAnimationDecorators } from "#engine/animation/decorators";

import { AnimationAnchor } from "#engine/animation/animation-anchor";
import { PatternFrame, SpriteFrame } from "#engine/animation/frame";

import type { LoadedSound } from "#engine/audio";
import type { AnimationFrames, FrameEffects, PatternAxis } from "#engine/animation/types";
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
  readonly decorator;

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

  readonly #spriteFrames = new Map<string, AnimationFrames<SpriteFrame>>();
  readonly #patternFrames = new Map<string, AnimationFrames<PatternFrame>>();
  #anchors?: Map<string, AnimationAnchor>[];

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
    this.decorator = resolveAnimationDecorators(animation.params.decorators);
  }

  anchor(name: string, frameIndex = 0): AnimationAnchor {
    if (!Number.isInteger(frameIndex) || frameIndex < 0 || frameIndex >= this.animation.length) {
      throw new RangeError(`Invalid frame index ${frameIndex} for anchor "${name}"`);
    }

    const cached = this.#anchors?.[frameIndex]?.get(name);

    if (cached != null) {
      return cached;
    }

    const frame = this.animation.at(frameIndex)!;

    if (frame.anchors == null || !Object.hasOwn(frame.anchors, name)) {
      throw new Error(`Missing sprite anchor "${name}" in frame ${frameIndex} of "${this.name}"`);
    }

    const anchor = new AnimationAnchor(frame.anchors[name]!, frame.height, this.scale);
    const frames = this.#anchors ??= [];

    const anchors = frames[frameIndex] ??= new Map<string, AnimationAnchor>();
    anchors.set(name, anchor);

    return anchor;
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

  getSpriteFrames(effects: FrameEffects = DEFAULT_FRAME_EFFECTS): AnimationFrames<SpriteFrame> {
    const key = this.#getEffectsKey(effects);
    const fromCache = this.#spriteFrames.get(key);

    if (fromCache != null) {
      return fromCache;
    }

    const opacity = effects.opacity ?? this.animation.params.opacity;
    const scale = effects.scale ?? 1;
    const flipX = this.#flipX(effects);
    const flipY = this.#flipY(effects);

    const frames: (SpriteFrame | undefined)[] = [];
    const bakedEffects = { opacity, scale: this.scale * scale, flipX, flipY };

    const variant: AnimationFrames<SpriteFrame> = {
      get: (index) => frames[index] ??= this.#createSpriteFrame(index, bakedEffects),

      matches: (next) => (
        (next.opacity ?? this.animation.params.opacity) === opacity &&
        (next.scale ?? 1) === scale &&
        this.#flipX(next) === flipX &&
        this.#flipY(next) === flipY
      )
    };

    this.#spriteFrames.set(key, variant);
    return variant;
  }

  getSpriteFrame(index: number, effects?: FrameEffects): SpriteFrame {
    return this.getSpriteFrames(effects).get(index);
  }

  getPatternFrames(width: number, height: number, effects?: FrameEffects): AnimationFrames<PatternFrame>;
  getPatternFrames(width: number, height: number, axis: PatternAxis, effects?: FrameEffects): AnimationFrames<PatternFrame>;
  getPatternFrames(
    width: number,
    height: number,
    axisOrEffects: PatternAxis | FrameEffects = DEFAULT_FRAME_EFFECTS,
    effects: FrameEffects = DEFAULT_FRAME_EFFECTS
  ): AnimationFrames<PatternFrame> {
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
    const frames: (PatternFrame | undefined)[] = [];
    const region = axis == null ? undefined : this.animation.params.repeat?.[axis];

    const variant: AnimationFrames<PatternFrame> = {
      get: (index) => frames[index] ??= new PatternFrame(spriteFrames.get(index), width, height, axis != null, region),
      matches: spriteFrames.matches
    };

    this.#patternFrames.set(key, variant);
    return variant;
  }

  getPatternFrame(index: number, width: number, height: number, effects?: FrameEffects): PatternFrame;
  getPatternFrame(index: number, width: number, height: number, axis: PatternAxis, effects?: FrameEffects): PatternFrame;
  getPatternFrame(
    index: number,
    width: number,
    height: number,
    axisOrEffects: PatternAxis | FrameEffects = DEFAULT_FRAME_EFFECTS,
    effects?: FrameEffects
  ): PatternFrame {
    const frames = typeof axisOrEffects === "string" ?
      this.getPatternFrames(width, height, axisOrEffects, effects) :
      this.getPatternFrames(width, height, axisOrEffects);

    return frames.get(index);
  }

  #createSpriteFrame(index: number, effects: Required<FrameEffects>): SpriteFrame {
    const sprite = this.animation.at(index);

    if (sprite == null) {
      throw new Error(`${this.constructor.name}: Sprite frame ${index} not found (total: ${this.animation.length})`);
    }

    return new SpriteFrame(this.image, sprite, effects);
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

  #flipX(effects: FrameEffects): boolean {
    return this.animation.params.flipX ?? effects.flipX ?? false;
  }

  #flipY(effects: FrameEffects): boolean {
    return this.animation.params.flipY ?? effects.flipY ?? false;
  }

  #getEffectsKey(effects: FrameEffects) {
    const opacity = effects.opacity ?? this.animation.params.opacity;
    return `${opacity}-${effects.scale ?? 1}-${this.#flipX(effects)}-${this.#flipY(effects)}`;
  }
}
