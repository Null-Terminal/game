import type { FrameAnchor } from "#lib/animation-definition";
import type { EventChannel } from "#lib/event-emitter";

import { alignmentOffset } from "#engine/game-objects/game-object/render/alignment";
import { AnimatedSprite } from "#engine/game-objects/game-object/render/sprite";
import { ifAlive } from "#engine/game-objects/decorators";
import { ServantObject } from "#engine/game-objects/servant-object";

import type { AnimationFrames, LoadedAnimation, PatternAxis } from "#engine/animation";
import type { PatternFrame, SpriteFrame } from "#engine/animation/frame";
import type { RenderPayload } from "#engine/game";
import type { AnimationTarget } from "#engine/game-objects/game-object/animation";
import type { GameObject } from "#engine/game-objects/game-object";

import type * as t from "#engine/game-objects/game-object/render/types";

export class GameObjectRender<T extends GameObject = GameObject> extends ServantObject<T> implements AnimationTarget {
  readonly alignX: t.AlignmentX = "left";
  readonly alignY: t.AlignmentY = "bottom";

  visualOffsetX = 0;
  visualOffsetY = 0;

  readonly #listeners = new Set<Destructor>();
  readonly #payload = this.#createPayload();
  #spritePayload?: t.ReusableRenderPayload;

  #drawHook: ((payload: t.ObjectRenderPayload) => void) | null = null;
  #redrawSubscription: Destructor | null = null;
  #drawHookStart: number | null = null;

  #spriteFrames: { animation: LoadedAnimation; frames: AnimationFrames<SpriteFrame> } | null = null;
  #patternFrames: Partial<Record<PatternAxis | "full", t.PatternFrameVariant>> | null = null;

  constructor(go: T) {
    super(go);
  }

  isVisibleInViewport(left: number, top: number, right: number, bottom: number): boolean {
    const { width, height } = this.go.canvas.canvas;
    return left < right && top < bottom && left < width && right > 0 && top < height && bottom > 0;
  }

  drawBitmap(payload: t.BitmapRenderPayload) {
    const { bbox, width, height } = this.go;
    const { ctx, x, y, toCanvasTop } = payload;

    const top = toCanvasTop(y);

    // Декоратор может переместить в кадр спрайт за пределами видимой области
    if (!payload.decorated) {
      const drawWidth = bbox == null ? payload.animation.maxWidth * payload.scale : width;
      const drawHeight = bbox == null ? payload.animation.maxHeight * payload.scale : height;

      if (this.#isBitmapCulled(x, top + height - drawHeight, drawWidth, drawHeight)) {
        return;
      }
    }

    if (bbox != null) {
      const frame = this.getPatternFrame(payload, width, height);
      ctx.drawFrame(frame, 0, 0, width, height, x, top, width, height);

    } else {
      const frame = this.getSpriteFrame(payload);
      ctx.drawFrame(frame, x, top + height - frame.height, frame.width, frame.height);
    }
  }

  @ifAlive
  sprite(animation: t.SpriteSource, opts?: t.AnimatedSpriteOptions): AnimatedSprite {
    const payload = this.#spritePayload ??= this.#createPayload();
    const sprite = new AnimatedSprite(this.go, animation, payload, opts);

    if (!sprite.destroyed) {
      const stop = () => sprite.destroy();
      this.#listeners.add(stop);
      sprite.onDestroy(() => this.#listeners.delete(stop));
    }

    return sprite;
  }

  @ifAlive
  on(
    event: EventChannel<RenderPayload>,
    listener: (payload: RenderPayload, elapsed: number) => void,
    { pauseOnSuspend = false }: t.RenderListenerOptions = {}
  ): Destructor {
    const { go } = this;

    let elapsed = 0;
    let lastNow = 0;

    const handle = (frame: RenderPayload) => {
      if (lastNow !== 0) {
        elapsed += Math.max(0, frame.now - lastNow) * go.effects.speed;
      }

      lastNow = frame.now;
      listener(frame, elapsed);
    };

    const subscription = event.on(handle);

    const { status } = go;
    const syncSubscription = () => {
      if (status.sleeping || (pauseOnSuspend && status.suspended)) {
        subscription.sleep();

      } else {
        lastNow = 0;
        subscription.wake();
      }
    };

    const sleep = status.events.sleepChange.on(syncSubscription);
    const suspend = pauseOnSuspend ? status.events.suspendChange.on(syncSubscription) : null;
    syncSubscription();

    const stop = () => {
      if (this.#listeners.delete(stop)) {
        sleep.dispose();
        suspend?.dispose();
        subscription.dispose();
      }
    };

    this.#listeners.add(stop);
    return stop;
  }

  @ifAlive
  setDrawHook(draw: (payload: t.ObjectRenderPayload) => void): Destructor {
    const { go } = this;

    this.#drawHook = draw;
    this.#drawHookStart = null;

    const payload = this.#payload;

    this.#redrawSubscription ??= this.on(go.redrawEvent, (frame, elapsed) => {
      if (this.#drawHook == null) {
        return;
      }

      this.#drawHookStart ??= elapsed;
      const playbackElapsed = elapsed - this.#drawHookStart;

      const { width, height } = go;
      const { scale } = go.effects;
      let { x, y } = go;

      if ((this.alignX !== "left" || this.alignY !== "bottom") && go.bbox == null) {
        const { source } = go.animation;

        if (source != null && typeof source !== "function") {
          x += alignmentOffset(this.alignX, width - source.maxWidth * scale);
          y += alignmentOffset(this.alignY, height - source.maxHeight * scale);
        }
      }

      payload.update(frame, playbackElapsed, x + this.visualOffsetX, y + this.visualOffsetY);
      payload.width = width;
      payload.height = height;
      payload.scale = scale;

      this.#drawHook(payload);
    });

    return this.#clearDrawHook;
  }

  clear() {
    this.#clearDrawHook();

    this.#redrawSubscription?.();
    this.#redrawSubscription = null;

    this.visualOffsetX = 0;
    this.visualOffsetY = 0;

    for (const stop of this.#listeners) {
      stop();
    }
  }

  protected getPatternFrame(payload: t.BitmapRenderPayload, width: number, height: number, axis?: PatternAxis): PatternFrame {
    const { effects } = this.go;
    const { animation, frameIndex } = payload;

    const variants = this.#patternFrames ??= {};

    const key = axis ?? "full";
    const variant = variants[key];

    const samePattern = variant?.animation === animation && variant.width === width && variant.height === height;

    if (samePattern && variant.frames.matches(effects)) {
      return variant.frames.get(frameIndex);
    }

    const frames = axis == null ?
      animation.getPatternFrames(width, height, effects) :
      animation.getPatternFrames(width, height, axis, effects);

    variants[key] = { animation, width, height, frames };
    return frames.get(frameIndex);
  }

  // Координаты точки одиночного кадра на холсте
  protected getFrameAnchorPosition(payload: t.BitmapRenderPayload, anchor: FrameAnchor): t.CanvasPosition {
    const { height } = this.go;

    const sprite = this.getSpriteFrame(payload);

    const { scale, flipX, flipY } = sprite.effects;

    const offsetX = anchor.x * scale;
    const offsetY = anchor.y * scale;

    return {
      x: payload.x + (flipX ? sprite.width - offsetX : offsetX),
      y: payload.toCanvasTop(payload.y) + height - sprite.height +
        (flipY ? sprite.height - offsetY : offsetY)
    };
  }

  protected getSpriteFrame(payload: t.BitmapRenderPayload): SpriteFrame {
    const { effects } = this.go;
    const { animation, frameIndex } = payload;

    let variant = this.#spriteFrames;

    if (variant?.animation !== animation || !variant.frames.matches(effects)) {
      variant = { animation, frames: animation.getSpriteFrames(effects) };
      this.#spriteFrames = variant;
    }

    return variant.frames.get(frameIndex);
  }

  #createPayload(): t.ReusableRenderPayload {
    const { go } = this;

    let nested: t.ReusableRenderPayload | undefined;

    let originX = 0;
    let originY = 0;
    let cameraX = 0;
    let cameraY = 0;

    const payload: t.ReusableRenderPayload = {
      ctx: undefined!,
      locked: false,

      now: 0,
      delta: 0,
      elapsed: 0,

      x: 0,
      y: 0,
      width: 0,
      height: 0,
      scale: 1,

      getNested: () => nested ??= this.#createPayload(),

      update(frame, elapsed, x, y) {
        const { camera } = go.game;

        originX = x;
        originY = y;

        cameraX = camera.x;
        cameraY = camera.y;

        payload.ctx = frame.ctx;
        payload.now = frame.now;
        payload.delta = frame.delta;
        payload.elapsed = elapsed;
        payload.x = payload.getScreenX();
        payload.y = payload.getScreenY();
      },

      getScrollOffsetX: (factor = 1) => factor === 1 ? Math.round(cameraX) : cameraX * factor,
      getScrollOffsetY: (factor = 1) => factor === 1 ? Math.round(cameraY) : cameraY * factor,
      getScreenX: (factor = 1) => originX - payload.getScrollOffsetX(factor),
      getScreenY: (factor = 1) => originY - payload.getScrollOffsetY(factor),
      toCanvasTop: (y) => payload.ctx.canvas.height - y - payload.height
    };

    return payload;
  }

  readonly #clearDrawHook = () => {
    this.#drawHook = null;
    this.#drawHookStart = null;
    this.#spriteFrames = null;
    this.#patternFrames = null;
  };

  #isBitmapCulled(x: number, top: number, width: number, height: number): boolean {
    const finiteBounds =
      Number.isFinite(x) && Number.isFinite(top) &&
      Number.isFinite(width) && Number.isFinite(height);

    return finiteBounds && !this.isVisibleInViewport(x, top, x + width, top + height);
  }
}
