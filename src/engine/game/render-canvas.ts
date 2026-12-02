import { cache } from "#utils/decorators/cache";

import { EventEmitter, handler } from "#lib/event-emitter";

import { Destroyable } from "#lib/destroyable";

import { RenderCanvasInspector } from "#engine/game/render-canvas/inspector";
import { preferredRenderBackend } from "#engine/game/render-canvas/backend";
import { Canvas2DStrategy, WebGLStrategy, WebGLUnavailableError } from "#engine/rendering";

import type { RenderContext, RenderFrame, RenderStrategy } from "#engine/rendering";

import type { RenderBackend, RenderCanvasOptions, RenderPayload } from "#engine/game/render-canvas/types";

export type * from "#engine/game/render-canvas/types";

export class RenderCanvas extends Destroyable {
  readonly canvas: HTMLCanvasElement;
  readonly options: Required<RenderCanvasOptions>;
  readonly context: RenderContext;

  readonly emitter = new EventEmitter({
    beforeRender: handler<RenderPayload>({ ordered: true }),
    background: handler<RenderPayload>({ ordered: true }),
    scene: handler<RenderPayload>({ ordered: true, withFlush: true }),
    interact: handler<RenderPayload>({ ordered: true, withFlush: true }),
    main: handler<RenderPayload>({ ordered: true }),
    overlay: handler<RenderPayload>({ ordered: true }),
    ui: handler<RenderPayload>({ ordered: true }),
    afterRender: handler<void>({ ordered: true }),
  });

  get paused() {
    return this.#paused;
  }

  get running() {
    return this.#redrawId !== 0;
  }

  get backend(): RenderBackend {
    return this.#strategy instanceof WebGLStrategy ? "webgl" : "2d";
  }

  @cache
  get events() {
    return this.emitter.events;
  }

  @cache
  get inspector() {
    return new RenderCanvasInspector(this);
  }

  get fps() {
    return this.#fps;
  }

  get delta() {
    return this.#delta;
  }

  get textureStats() {
    return this.#strategy.textureStats;
  }

  get width() {
    return this.canvas.width;
  }

  set width(value: number) {
    this.canvas.width = value;
  }

  get height() {
    return this.canvas.height;
  }

  set height(value: number) {
    this.canvas.height = value;
  }

  readonly #strategy: RenderStrategy;

  #redrawId = 0;
  #paused = false;

  #fps = 0;
  #delta = 0;

  constructor(canvas: HTMLCanvasElement, opts?: RenderCanvasOptions) {
    super();

    this.canvas = canvas;
    this.options = {
      backgroundColor: "#FFF",
      width: 1024,
      height: 768,
      showFPS: false,
      backend: preferredRenderBackend,
      ...opts
    };

    this.canvas.width = this.options.width;
    this.canvas.height = this.options.height;

    let strategy: RenderStrategy | null = null;

    if (this.options.backend === "webgl") {
      try {
        strategy = new WebGLStrategy(this.canvas);

      } catch (err) {
        if (!(err instanceof WebGLUnavailableError)) {
          throw err;
        }
      }
    }

    this.#strategy = strategy ?? new Canvas2DStrategy(this.canvas);
    this.context = this.#strategy.context;

    this.start();
  }

  override destroy() {
    super.destroy();
    this.stop();
    this.emitter.off();
    this.#strategy.destroy();
  }

  pause() {
    if (this.#paused) {
      return;
    }

    this.#paused = true;
  }

  resume() {
    if (!this.#paused) {
      return;
    }

    this.#paused = false;
  }

  togglePause() {
    if (this.paused) {
      this.resume();

    } else {
      this.pause();
    }
  }

  switchFPS(show: boolean = true) {
    this.options.showFPS = show;
  }

  start() {
    this.stop();

    let lastRedraw = performance.now();
    let lastFpsUpdate = lastRedraw;

    let frameCount = 0;

    const payload = {
      now: 0,
      delta: 0,
      ctx: this.context
    };

    const animate = (now?: number) => {
      this.#redrawId = requestAnimationFrame(animate);

      if (now == null || this.paused) {
        return;
      }

      // Обновляем FPS
      frameCount++;
      const elapsed = now - lastFpsUpdate;

      if (elapsed >= 1000) {
        this.#fps = Math.round((frameCount * 1000) / elapsed);
        frameCount = 0;
        lastFpsUpdate = now;
      }

      this.clear();

      this.#delta = Math.min(0.025, (now - lastRedraw) / 1000);
      payload.delta = this.#delta;

      lastRedraw = now;
      payload.now = now;

      this.events.beforeRender.emit(payload);
      this.events.background.emit(payload);
      this.events.scene.emit(payload);
      this.events.interact.emit(payload);
      this.events.main.emit(payload);
      this.events.overlay.emit(payload);
      this.events.ui.emit(payload);

      if (this.options.showFPS) {
        this.drawFPS();
      }

      this.events.afterRender.emit();
    };

    animate();
  }

  stop() {
    cancelAnimationFrame(this.#redrawId);
    this.#redrawId = 0;
  }

  clear() {
    this.context.fillStyle = this.options.backgroundColor;
    this.context.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  preloadFrame(frame: RenderFrame) {
    if ("preloadTexture" in this.context) {
      this.context.preloadTexture(frame);

    } else {
      frame.getBitmap();
    }
  }

  releaseFrame(frame: RenderFrame | null | undefined) {
    if (frame == null) {
      return;
    }

    if ("releaseTexture" in this.context) {
      this.context.releaseTexture(frame);
    }

    frame.close();
  }

  protected drawFPS() {
    this.context.font = "16px monospace";
    this.context.fillStyle = "#00FF00";
    this.context.fillText(`FPS: ${this.#fps}`, 10, 30);
  }
}
