import { InteractObject, type GameObject, type GameObjectOptions } from "#engine/game-objects";

import type { LoadedAnimation } from "#engine/animation";

import { PersonObject } from "#game/characters/person-object";

import type { ElevatorObject } from "#game/platforms/elevator-object";

export type ElevatorPanelOptions = GameObjectOptions<{
  show: LoadedAnimation;
  showActive: LoadedAnimation;
}>;

export class ElevatorPanelObject extends InteractObject<ElevatorPanelOptions> {
  declare acceptor: ElevatorObject | null;

  override init() {
    super.init();
    this.initPhysics();

    this.render.on(this.canvas.events.scene, () => {
      this.animation.ensurePlaying(this.acceptor?.isMoving ? this.options.showActive : this.options.show);
    });
  }

  protected override onVisit(actor: GameObject) {
    if (!(actor instanceof PersonObject)) {
      return;
    }

    if (!actor.consumeUse()) {
      return;
    }

    this.acceptor?.nextStop();
  }
}
