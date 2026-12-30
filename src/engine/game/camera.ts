import { isInRange } from "#utils/validators";

import { Destroyable } from "#lib/destroyable";

import type { Game, RenderCanvas } from "#engine/game";
import type { PhysicsObject } from "#engine/game-objects";

import type * as t from "#engine/game/camera/types";

export type * from "#engine/game/camera/types";

export class Camera extends Destroyable {
  static readonly DEFAULT_SMOOTHNESS = 0.3;

  static readonly DEFAULT_DEAD_ZONE: Readonly<t.CameraInsets> = {
    left: 25,
    right: 25,
    top: 25,
    bottom: 25,
  };

  x = 0;
  y = 0;

  get game(): Game {
    if (this.#game == null) {
      throw new Error(`${this.constructor.name}: not mounted`);
    }

    return this.#game;
  }

  get canvas(): RenderCanvas {
    return this.game.canvas;
  }

  get options(): Readonly<t.ResolvedCameraOptions> {
    return this.#options;
  }

  get target(): PhysicsObject | null {
    return this.#target;
  }

  readonly #baseOptions: t.ResolvedCameraOptions;
  readonly #overrides = new Set<t.CameraOptions>();

  #game?: Game;
  #options: t.ResolvedCameraOptions;
  #target: PhysicsObject | null = null;

  constructor(opts: t.CameraOptions = {}) {
    super();

    this.#baseOptions = {
      smoothness: opts.smoothness ?? Camera.DEFAULT_SMOOTHNESS,
      bounds: { ...opts.bounds },
      deadZone: { ...Camera.DEFAULT_DEAD_ZONE, ...opts.deadZone },
      margin: { left: 0, right: 0, top: 0, bottom: 0, ...opts.margin }
    };

    this.#validateOptions(this.#baseOptions);
    this.#options = this.#baseOptions;

    this.onDestroy(() => {
      this.#overrides.clear();
      this.#options = this.#baseOptions;
    });
  }

  mount(game: Game) {
    if (this.#game != null) {
      throw new Error(`${this.constructor.name}.mount: already mounted`);
    }

    this.#game = game;

    const { canvas } = game;

    const subscription = canvas.events.background.on(() => {
      this.update();
    });

    this.onDestroy(subscription);
  }

  override(opts: t.CameraOptions): Disposable {
    if (this.destroyed) {
      throw new Error("Cannot override a destroyed camera");
    }

    const layer = {
      ...opts,
      bounds: { ...opts.bounds },
      deadZone: { ...opts.deadZone },
      margin: { ...opts.margin }
    };

    let baseOptions = this.#baseOptions;

    for (const previous of this.#overrides) {
      // Предыдущий слой можно снять раньше нового,
      // поэтому проверяем, что без него границы камеры и отступы мёртвой зоны останутся допустимыми
      this.#validateOptions(this.#mergeOptions(baseOptions, layer));
      baseOptions = this.#mergeOptions(baseOptions, previous);
    }

    const nextOptions = this.#mergeOptions(baseOptions, layer);
    this.#validateOptions(nextOptions);

    this.#overrides.add(layer);
    this.#options = nextOptions;

    return {
      [Symbol.dispose]: () => {
        if (!this.#overrides.delete(layer)) {
          return;
        }

        this.#options = this.#baseOptions;

        for (const remaining of this.#overrides) {
          this.#options = this.#mergeOptions(this.#options, remaining);
        }
      }
    };
  }

  bindTo(target: PhysicsObject): Destructor {
    this.#target = target;

    return () => {
      if (this.#target === target) {
        this.#target = null;
      }
    };
  }

  focus(x: number, y: number) {
    const { canvas } = this;
    this.#setPosition(x - canvas.width / 2, y - canvas.height / 2);
  }

  update() {
    const { target } = this;

    if (target == null) {
      return;
    }

    const x = this.#calculatePosition("x", target);
    const y = this.#calculatePosition("y", target);
    this.#setPosition(x, y);
  }

  #calculatePosition(axis: "x" | "y", target: PhysicsObject): number {
    const { deadZone, margin, smoothness } = this.options;

    const horizontal = axis === "x";
    const start = horizontal ? "left" : "bottom";
    const end = horizontal ? "right" : "top";
    const size = horizontal ? "width" : "height";

    const viewport = this.canvas[size];
    const halfSize = target[size] / 2;
    const center = target[axis] + halfSize;
    const position = this[axis];

    const min = viewport * deadZone[start] / 100;
    const max = viewport - viewport * deadZone[end] / 100;

    // Отступы могут сузить мёртвую зону, но не сдвигают её за заданные пределы
    const lower = margin[start] > 0 ? this.#constrain(halfSize + margin[start], min, max) : min;
    const upper = margin[end] > 0 ? this.#constrain(viewport - halfSize - margin[end], min, max) : max;

    const offset = center - position;
    const desired = this.#constrain(offset, lower, upper);
    return position + (offset - desired) * smoothness;
  }

  #setPosition(x: number, y: number) {
    const { left = -Infinity, right = Infinity, bottom = -Infinity, top = Infinity } = this.options.bounds;
    const { width, height } = this.canvas;

    this.x = this.#constrain(x, left, right - width);
    this.y = this.#constrain(y, bottom, top - height);
  }

  #constrain(value: number, min: number, max: number): number {
    // Если оба ограничения одновременно выполнить нельзя, выбираем середину
    if (max < min) {
      return (min + max) / 2;
    }

    return Math.max(min, Math.min(value, max));
  }

  #mergeOptions(baseOptions: t.ResolvedCameraOptions, opts: t.CameraOptions): t.ResolvedCameraOptions {
    return {
      ...baseOptions,
      ...opts,
      bounds: { ...baseOptions.bounds, ...opts.bounds },
      deadZone: { ...baseOptions.deadZone, ...opts.deadZone },
      margin: { ...baseOptions.margin, ...opts.margin }
    };
  }

  #validateOptions(opts: t.ResolvedCameraOptions) {
    const { deadZone, bounds, smoothness, margin } = opts;

    this.#validateDeadZone(deadZone);
    this.#validateBounds(bounds);

    if (!isInRange(smoothness, 0, 1)) {
      throw new RangeError("Camera smoothness must be between 0 and 1");
    }

    if (!Object.values(margin).every((value) => Number.isFinite(value) && value >= 0)) {
      throw new RangeError("Camera margins must be finite and non-negative");
    }
  }

  #validateDeadZone({ left, right, top, bottom }: t.CameraInsets) {
    const validPercentages = [left, right, top, bottom].every((value) => isInRange(value, 0, 100));

    if (!validPercentages) {
      throw new RangeError("Camera dead zone percentages must be between 0 and 100");
    }

    if (left + right > 100 || top + bottom > 100) {
      throw new RangeError("Opposing camera dead zone percentages must total at most 100");
    }
  }

  #validateBounds(bounds: t.CameraBounds) {
    if (!Object.values(bounds).every(Number.isFinite)) {
      throw new RangeError("Camera bounds must be finite");
    }

    const { left = -Infinity, right = Infinity, bottom = -Infinity, top = Infinity } = bounds;

    if (left > right) {
      throw new RangeError("Camera left bound must not exceed the right bound");
    }

    if (bottom > top) {
      throw new RangeError("Camera bottom bound must not exceed the top bound");
    }
  }
}
