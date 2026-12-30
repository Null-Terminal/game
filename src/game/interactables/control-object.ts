import { InteractObject } from "#engine/game-objects";
import { onUse } from "#engine/game-objects/visitors";

import type { LoadedAnimation } from "#engine/animation";
import type { Game } from "#engine/game";
import type { PoolPointer } from "#engine/game-object-pool";

import type { StateValue } from "#engine/game-objects";
import type { DefaultGameObjectOptions, GameObject, GameObjectOptions } from "#engine/game-objects";

import { controlKinds } from "#game/interactables/control-object/kinds";

export type ControlKind = keyof typeof ControlObject.kinds;

export type ControlOptions = GameObjectOptions<DefaultGameObjectOptions & {
  onToggle?: (owner: ControlObject) => void | Promise<void>;
  kind: ControlKind;
  showActivate?: LoadedAnimation;
  showDeactivate?: LoadedAnimation;
}>;

export class ControlObject<T extends ControlOptions = ControlOptions> extends InteractObject<T> {
  static readonly kinds = controlKinds;

  get active(): boolean {
    return this.#active;
  }

  #active = false;
  readonly #use = onUse(() => this.#toggle());

  constructor() {
    super();

    this.state.add("active", {
      save: () => this.active,
      validate: (value): value is boolean => typeof value === "boolean",
      restore: this.#restoreActivation
    });
  }

  override create(game: Game, poolPointer: PoolPointer, opts?: T, snapshot?: StateValue) {
    if (opts == null) {
      throw new TypeError("Control kind is required");
    }

    return super.create(game, poolPointer, {
      ...ControlObject.kinds[opts.kind],
      ...opts
    }, snapshot);
  }

  override destroy() {
    if (this.destroyed) {
      return;
    }

    this.#active = false;
    super.destroy();
  }

  protected override onVisit(actor: GameObject) {
    this.#use(this, actor, undefined, undefined);
  }

  #toggle() {
    const { showActivate, showDeactivate } = this.options;

    let interaction: LoadedAnimation | undefined;

    if (this.#active && showDeactivate != null) {
      this.animation.play(showDeactivate);
      this.#active = false;
      interaction = showDeactivate;

    } else if (showActivate != null) {
      this.animation.play(showActivate);
      this.#active = showDeactivate != null;
      interaction = showActivate;
    }

    const pressSound = interaction?.sounds["press"];

    if (pressSound != null) {
      this.sound.play(pressSound);
    }

    this.acceptor?.visit(this);
    return this.options.onToggle?.(this);
  }

  readonly #restoreActivation = (active: boolean) => {
    this.#active = active;

    if (active && this.options.showActivate != null) {
      this.animation.play(this.options.showActivate);
    }
  };
}
