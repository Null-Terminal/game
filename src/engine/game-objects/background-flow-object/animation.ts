import { ifAlive } from "#engine/game-objects/decorators";
import { GameObjectAnimation } from "#engine/game-objects/game-object/animation";

import type { Animation, LoadedAnimation } from "#engine/animation";
import type { BackgroundFlowObject } from "#engine/game-objects/background-flow-object";

type FlowInput = Animation | readonly LoadedAnimation[];

export class BackgroundFlowAnimation<T extends BackgroundFlowObject = BackgroundFlowObject> extends GameObjectAnimation<T> {
  get sprites() {
    return this.#sprites;
  }

  #sprites: readonly LoadedAnimation[] | null = null;

  @ifAlive
  override play(input: FlowInput) {
    if (this.#isComposition(input)) {
      this.#sprites = input;
      super.play(this.go.animations.flow);
    } else {
      this.#sprites = null;
      super.play(input);
    }
  }

  @ifAlive
  override ensurePlaying(input: FlowInput) {
    if (this.#isComposition(input)) {
      if (this.nowPlaying !== this.go.animations.flow || this.#sprites !== input) {
        this.play(input);
      }
    } else {
      super.ensurePlaying(input);
    }
  }

  override reset() {
    this.#sprites = null;
    super.reset();
  }

  #isComposition(input: FlowInput): input is readonly LoadedAnimation[] {
    return Array.isArray(input);
  }
}
