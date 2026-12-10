import type { FrameAnchor } from "#lib/animation-definition";
import type { EventChannel } from "#lib/event-emitter";

import { AnimationLayer, LoadedAnimation } from "#engine/animation";
import { ifAlive } from "#engine/game-objects/decorators";
import { ServantObject } from "#engine/game-objects/servant-object";

import type { AnimationFrames, PatternAxis, SpriteAnchorX, SpriteAnchorY } from "#engine/animation";
import type { RenderPayload } from "#engine/game";
import type { RenderContext } from "#engine/rendering";
import type { GameObject, PlayableAnimation } from "#engine/game-objects/game-object";

import type * as t from "#engine/game-objects/game-object/render/types";

export type * from "#engine/game-objects/game-object/render/types";

export class GameObjectRender<T extends GameObject = GameObject> extends ServantObject<T> {
  get nowPlaying(): PlayableAnimation | null {
    return this.#playing;
  }

  readonly #payload: t.ObjectRenderPayload;
  readonly #listeners = new Set<Destructor>();

  #originX = 0;
  #originY = 0;
  #cameraX = 0;
  #cameraY = 0;
  #visualOffsetX = 0;
  #visualOffsetY = 0;

  #redraw: ((payload: t.ObjectRenderPayload) => void) | null = null;
  #redrawSubscription: Destructor | null = null;
  #redrawElapsedStart: number | null = null;

  #playing: PlayableAnimation | null = null;
  #onRedrawStop: Destructor | null = null;
  #onBitmapCulled: ((elapsed: number) => void) | null = null;

  #spriteFrames: { animation: LoadedAnimation; frames: AnimationFrames } | null = null;
  #patternFrames: Partial<Record<PatternAxis | "full", t.PatternFrameVariant>> | null = null;

  constructor(go: T) {
    super(go);

    // Переиспользуем объект между кадрами, чтобы снизить нагрузку на сборщик мусора
    this.#payload = {
      ctx: null as RenderContext | null,
      now: 0,

      delta: 0,
      elapsed: 0,

      x: 0,
      y: 0,

      getScrollOffsetX: (factor = 1) => factor === 1 ? Math.round(this.#cameraX) : this.#cameraX * factor,
      getScrollOffsetY: (factor = 1) => factor === 1 ? Math.round(this.#cameraY) : this.#cameraY * factor,

      getScreenX: (factor = 1) => this.#originX - this.#payload.getScrollOffsetX(factor),
      getScreenY: (factor = 1) => this.#originY - this.#payload.getScrollOffsetY(factor),

      toCanvasTop: (y: number) => go.canvas.canvas.height - y - go.height
    } as t.ObjectRenderPayload;
  }

  isVisibleInViewport(left: number, top: number, right: number, bottom: number): boolean {
    const { width, height } = this.go.canvas.canvas;
    return left < right && top < bottom && left < width && right > 0 && top < height && bottom > 0;
  }

  drawBitmap(payload: t.BitmapRenderPayload) {
    const { bbox, width, height } = this.go;
    const { ctx, x, y, toCanvasTop } = payload;

    const top = toCanvasTop(y);

    if (this.#isBitmapCulled(x, top, width, height)) {
      return;
    }

    if (bbox != null) {
      const frame = this.getPatternFrame(payload, width, height);
      ctx.drawFrame(frame, 0, 0, width, height, x, top, width, height);

    } else {
      const frame = this.getSpriteFrame(payload);
      ctx.drawFrame(frame, x, top + height - frame.height, frame.width, frame.height);
    }
  }

  sprite(animation: LoadedAnimation, anchorX: SpriteAnchorX = "left", anchorY: SpriteAnchorY = "bottom") {
    return new AnimationLayer(animation, this.go.game.camera, this.go.effects, anchorX, anchorY);
  }

  setVisualOffsetX(offset: number) {
    this.#visualOffsetX = offset;
  }

  setVisualOffsetY(offset: number) {
    this.#visualOffsetY = offset;
  }

  @ifAlive
  on(
    event: EventChannel<RenderPayload>,
    listener: (payload: RenderPayload, elapsed: number) => void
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

    const syncSubscription = (sleeping: boolean) => {
      if (sleeping) {
        subscription.sleep();

      } else {
        lastNow = 0;
        subscription.wake();
      }
    };

    const statusSubscription = go.status.events.sleepChange.on(syncSubscription);
    syncSubscription(go.status.sleeping);

    const stop = () => {
      if (this.#listeners.delete(stop)) {
        statusSubscription.dispose();
        subscription.dispose();
      }
    };

    this.#listeners.add(stop);
    return stop;
  }

  @ifAlive
  onRedraw(
    draw: (payload: t.ObjectRenderPayload) => void,
    animation: PlayableAnimation | null = null,
    callbacks?: t.RedrawCallbacks
  ) {
    const { go } = this;

    this.stopRedraw();
    this.#playing = animation;

    this.#redraw = draw;
    this.#redrawElapsedStart = null;
    this.#onRedrawStop = callbacks?.onStop ?? null;
    this.#onBitmapCulled = callbacks?.onBitmapCulled ?? null;

    const payload = this.#payload;

    this.#redrawSubscription ??= this.on(go.redrawEvent, (frame, elapsed) => {
      if (this.#redraw == null) {
        return;
      }

      this.#redrawElapsedStart ??= elapsed;
      const playbackElapsed = elapsed - this.#redrawElapsedStart;

      const { camera } = go.game;

      const originX = go.x + this.#visualOffsetX;
      const originY = go.y - this.#visualOffsetY;

      const cameraX = camera.x;
      const cameraY = camera.y;

      const screenX = originX - Math.round(cameraX);
      const screenY = originY - Math.round(cameraY);

      const bitmap = this.#playing instanceof LoadedAnimation;
      const x = bitmap ? Math.round(screenX) : screenX;
      const y = bitmap ? Math.round(screenY) : screenY;

      const onBitmapCulled = this.#onBitmapCulled;

      // Переопределённый drawBitmap может проверять видимость в своих координатах
      const canCullBitmap = onBitmapCulled != null && this.drawBitmap === GameObjectRender.prototype.drawBitmap;

      if (canCullBitmap && !go.debug.enabled) {
        const top = go.canvas.canvas.height - y - go.height;

        if (this.#isBitmapCulled(x, top, go.width, go.height)) {
          onBitmapCulled(playbackElapsed);
          return;
        }
      }

      this.#originX = originX;
      this.#originY = originY;
      this.#cameraX = cameraX;
      this.#cameraY = cameraY;

      payload.ctx = frame.ctx;
      payload.now = frame.now;
      payload.delta = frame.delta;
      payload.elapsed = playbackElapsed;
      payload.x = x;
      payload.y = y;

      this.#redraw(payload);
    });
  }

  stopRedraw() {
    const onStop = this.#onRedrawStop;
    this.#onRedrawStop = null;
    this.#onBitmapCulled = null;
    this.#spriteFrames = null;
    this.#patternFrames = null;
    this.#redraw = null;
    this.#redrawElapsedStart = null;
    this.#playing = null;
    onStop?.();
  }

  clear() {
    this.stopRedraw();
    this.#redrawSubscription?.();
    this.#redrawSubscription = null;
    this.#visualOffsetX = 0;
    this.#visualOffsetY = 0;

    for (const stop of this.#listeners) {
      stop();
    }
  }

  protected getPatternFrame(payload: t.BitmapRenderPayload, width: number, height: number, axis?: PatternAxis) {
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
  protected getFrameAnchorPosition(payload: t.BitmapRenderPayload, anchor: FrameAnchor) {
    const { effects, height } = this.go;
    const sprite = this.getSpriteFrame(payload);
    const scale = payload.animation.scale * effects.scale;
    const offsetX = anchor.x * scale;
    const offsetY = anchor.y * scale;

    return {
      x: payload.x + (effects.flipX ? sprite.width - offsetX : offsetX),
      y: payload.toCanvasTop(payload.y) + height - sprite.height +
        (effects.flipY ? sprite.height - offsetY : offsetY)
    };
  }

  protected getSpriteFrame(payload: t.BitmapRenderPayload) {
    const { effects } = this.go;
    const { animation, frameIndex } = payload;
    let variant = this.#spriteFrames;

    if (variant?.animation !== animation || !variant.frames.matches(effects)) {
      variant = { animation, frames: animation.getSpriteFrames(effects) };
      this.#spriteFrames = variant;
    }

    return variant.frames.get(frameIndex);
  }

  #isBitmapCulled(x: number, top: number, width: number, height: number): boolean {
    const finiteBounds =
      Number.isFinite(x) && Number.isFinite(top) &&
      Number.isFinite(width) && Number.isFinite(height);

    return finiteBounds && !this.isVisibleInViewport(x, top, x + width, top + height);
  }
}
