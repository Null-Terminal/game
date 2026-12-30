import { EventEmitter, handler } from "#lib/event-emitter";

import { ServantObject } from "#engine/game-objects/servant-object";
import { MotionRegistry } from "#engine/motion";

import type { RenderPayload } from "#engine/game";
import type { PhysicsMoveResult } from "#engine/game-objects";

import { MotionGroundContactContext, MotionStepContext } from "#game/characters/person-object/motion/context";
import { createMovementMachine } from "#game/characters/person-object/motion/transitions";
import { MovementPose } from "#game/characters/person-object/motion/types";

import type { PersonObject } from "#game/characters/person-object";
import type { MotionExec, MovementModule, ThrustEvent, MotionQuestions } from "#game/characters/person-object/motion/types";

export class MovementController extends ServantObject<PersonObject> {
  readonly movements: readonly MovementModule[];

  readonly emitter = new EventEmitter({
    thrustStarted: handler<ThrustEvent>(),
    thrustEnded: handler<ThrustEvent>(),
    flightIgnited: handler<void>(),
    airTurned: handler<void>()
  });

  readonly events = this.emitter.events;

  get pose() {
    return this.#pose;
  }

  get jetpackBoosted() {
    return this.#stepContext.ask.isFlightBoosted();
  }

  get isJetpackThrustActive() {
    return this.#stepContext.ask.isFlightThrustActive() || this.#stepContext.ask.isJumpThrustActive();
  }

  get isJetpackFlameVisible() {
    return this.isJetpackThrustActive || this.#stepContext.ask.isAirTurnFlameVisible();
  }

  #pose = MovementPose.Idle;

  readonly #stepContext: MotionStepContext;
  readonly #contactContext: MotionGroundContactContext;
  readonly #stateMachine: ReturnType<typeof createMovementMachine>;

  constructor(go: PersonObject, movements: readonly MovementModule[]) {
    super(go);

    this.movements = movements;

    const ask = new MotionRegistry<MotionQuestions>();
    const exec = new MotionRegistry<MotionExec>();

    this.#stepContext = new MotionStepContext(go, ask);
    this.#contactContext = new MotionGroundContactContext(go);

    const registration = { go, ask, exec, stepContext: this.#stepContext };

    for (const movement of movements) {
      movement.register(registration);
    }

    const { events } = this;

    this.#stateMachine = createMovementMachine(
      exec.handlers,
      events,
      (pose) => this.#applyPose(pose),
      (state, thrustMode) => this.#stepContext.finish(state, thrustMode)
    );

    ask.register({
      pose: () => this.#pose,
      poseFinished: (pose) => this.#pose === pose && go.render.isMovementPoseFinished(pose)
    });
  }

  reset() {
    this.#stepContext.reset(this.#stateMachine.current);
    this.#stateMachine.reset();

    for (const movement of this.movements) {
      movement.reset?.();
    }

    this.#applyPose(MovementPose.Idle);
  }

  beforeMove(payload: RenderPayload) {
    const prevSpeed = this.go.stats.vx;

    this.#stepContext.prepare(payload, prevSpeed);
    this.#stateMachine.beforeMove(this.#stepContext);
  }

  afterMove(result: PhysicsMoveResult) {
    this.#contactContext.prepare(result, this.#stepContext.ask);
    this.#stateMachine.afterMove(this.#contactContext);
  }

  #applyPose(pose: MovementPose) {
    this.#pose = pose;
    this.go.applyMovementPose(pose);
  }
}
