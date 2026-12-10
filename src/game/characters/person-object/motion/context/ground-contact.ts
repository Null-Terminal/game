import { CollisionStatus } from "#engine/game-objects";

import type { PhysicsMoveResult } from "#engine/game-objects";

import type { PersonObject } from "#game/characters/person-object";
import type { GroundContactContext } from "#game/characters/person-object/motion/context/types";
import type { MotionQuestions } from "#game/characters/person-object/motion/types";

export class MotionGroundContactContext implements GroundContactContext {
  hasSupport = false;

  justLanded = false;
  impactSpeed: number | undefined = undefined;

  canSlide = false;
  slide = false;

  readonly #go: PersonObject;

  constructor(go: PersonObject) {
    this.#go = go;
  }

  prepare({ status, gainedSupport, impactSpeed }: PhysicsMoveResult, ask: Readonly<MotionQuestions>) {
    this.hasSupport = (status & CollisionStatus.BottomCollision) !== 0;
    this.justLanded = gainedSupport;
    this.impactSpeed = impactSpeed;

    const { stats } = this.#go;

    this.canSlide = this.justLanded && ask.shouldSlideOnLanding() && Math.abs(stats.vx) >= stats.speed;
    this.slide = false;
  }
}
