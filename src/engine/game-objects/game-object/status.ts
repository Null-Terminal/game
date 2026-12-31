import { EventEmitter, handler } from "#lib/event-emitter";

import { ifAlive } from "#engine/game-objects/decorators";
import { ServantObject } from "#engine/game-objects/servant-object";

import type { GameObject } from "#engine/game-objects/game-object";

export class GameObjectStatus extends ServantObject {
  readonly emitter = new EventEmitter({
    sleepChange: handler<boolean>(),
    suspendChange: handler<boolean>()
  });

  readonly events = this.emitter.events;

  hidden = false;

  get sleeping() {
    return this.#sleeping;
  }

  // Приостановка движения сохраняет воспроизведение анимации и звука
  get suspended(): boolean {
    return this.#suspended;
  }

  #sleeping = false;
  #suspended = false;

  constructor(go: GameObject) {
    super(go);
  }

  sleep() {
    this.#setSleeping(true);
  }

  wake() {
    this.#setSleeping(false);
  }

  suspend() {
    this.#setSuspended(true);
  }

  resume() {
    this.#setSuspended(false);
  }

  reset() {
    this.hidden = false;
    this.#sleeping = false;
    this.#suspended = false;
  }

  @ifAlive
  #setSleeping(sleeping: boolean) {
    if (this.#sleeping === sleeping) {
      return;
    }

    this.#sleeping = sleeping;
    this.events.sleepChange.emit(sleeping);
  }

  @ifAlive
  #setSuspended(suspended: boolean) {
    if (this.#suspended === suspended) {
      return;
    }

    this.#suspended = suspended;
    this.events.suspendChange.emit(suspended);
  }
}
