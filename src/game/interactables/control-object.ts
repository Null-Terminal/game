import { InteractObject } from "#engine/game-objects";

import type { LoadedAnimation } from "#engine/animation";
import type { Game } from "#engine/game";
import type { PoolPointer } from "#engine/game-object-pool";

import type { StateValue } from "#engine/game-objects";
import type { DefaultGameObjectOptions, GameObject, GameObjectOptions } from "#engine/game-objects";

import { controlKinds } from "#game/interactables/control-object/kinds";
import { PersonObject } from "#game/characters/person-object";

export type ControlKind = keyof typeof ControlObject.kinds;

export type ControlOptions = GameObjectOptions<DefaultGameObjectOptions & {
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

  protected override onVisit(go: GameObject) {
    if (!(go instanceof PersonObject)) {
      return;
    }

    if (!go.consumeUse()) {
      return;
    }

    const { showActivate, showDeactivate } = this.options;

    let interaction: LoadedAnimation | undefined;

    if (this.#active && showDeactivate != null) {
      this.play(showDeactivate);
      this.#active = false;
      interaction = showDeactivate;

    } else if (showActivate != null) {
      this.play(showActivate);
      this.#active = showDeactivate != null;
      interaction = showActivate;
    }

    const pressSound = interaction?.sounds["press"];

    if (pressSound != null) {
      this.sound.play(pressSound);
    }

    this.acceptor?.visit(this);
  }

  readonly #restoreActivation = (active: boolean) => {
    this.#active = active;

    if (active && this.options.showActivate != null) {
      this.play(this.options.showActivate);
    }
  };
}
