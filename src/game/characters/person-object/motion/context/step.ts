import type { RenderPayload } from "#engine/game";

import type { PersonObject } from "#game/characters/person-object";
import type { StepContext } from "#game/characters/person-object/motion/context/types";
import type {
  HorizontalDirection, MotionQuestionRegistry, MotionQuestions, MovementState, ThrustMode
} from "#game/characters/person-object/motion/types";
import type { BrakingStep } from "#game/characters/person-object/motion/moves/run/types";

export class MotionStepContext implements StepContext {
  readonly ask: Readonly<MotionQuestions>;

  now = 0;
  delta = 0;
  direction: HorizontalDirection = 0;

  prevSpeed = 0;
  prevState: MovementState | null = null;
  prevThrustMode: ThrustMode | null = null;

  sprintHeld = false;
  jumpPressed = false;
  hasSupport = false;
  wantsFlight = false;

  brakingStep: BrakingStep | null = null;

  readonly #go: PersonObject;

  constructor(go: PersonObject, registry: MotionQuestionRegistry) {
    this.#go = go;

    this.ask = registry.handlers;

    registry.register({
      speed: () => go.stats.vx
    });
  }

  reset(state: MovementState) {
    this.prevState = state;
    this.prevThrustMode = null;
  }

  prepare({ delta, now }: RenderPayload, prevSpeed: number) {
    const { actions, input, stats } = this.#go;

    this.now = now;
    this.delta = delta;

    const right = actions.has("right") ? 1 : 0;
    this.direction = actions.has("left") ? -1 : right;

    this.prevSpeed = prevSpeed;

    this.sprintHeld = actions.has("sprint");
    this.jumpPressed = input.consumePress("jump");
    this.hasSupport = stats.onGround;
    this.wantsFlight = this.ask.canApplyFlightThrust();

    this.brakingStep = null;
  }

  finish(state: MovementState, thrustMode: ThrustMode | null) {
    // Сохраняем состояние до того, как физика обработает сход с края
    this.prevState = state;
    this.prevThrustMode = thrustMode;
  }
}
