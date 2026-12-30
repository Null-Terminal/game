import { createMotionMachine } from "#engine/motion";

import type { MotionStateSteps } from "#engine/motion";

import { MovementPose, MovementState } from "#game/characters/person-object/motion/types";
import { airStates, groundStates } from "#game/characters/person-object/motion/transitions/states";
import { createPoseSteps } from "#game/characters/person-object/motion/transitions/pose";
import { createAirTransitions } from "#game/characters/person-object/motion/transitions/air";
import { createGroundBeforeMoveStep } from "#game/characters/person-object/motion/transitions/ground";
import { createContactSteps } from "#game/characters/person-object/motion/transitions/contact";
import { createPrepareStep } from "#game/characters/person-object/motion/transitions/prepare";
import { createFinishStep } from "#game/characters/person-object/motion/transitions/finish";

import type { MotionExec, ThrustMode } from "#game/characters/person-object/motion/types";
import type { GroundContactContext, StepContext } from "#game/characters/person-object/motion/context";
import type { MovementController } from "#game/characters/person-object/motion/controller";

type StateSteps = MotionStateSteps<StepContext, GroundContactContext>;

export function createMovementMachine(
  exec: Readonly<MotionExec>,
  events: MovementController["events"],
  applyPose: (pose: MovementPose) => void,
  finishStep: (state: MovementState, thrustMode: ThrustMode | null) => void
) {
  return createMotionMachine<MovementState, StepContext, GroundContactContext>(MovementState.Idle, (machine) => {
    const poses = createPoseSteps(applyPose);

    const airTransitions = createAirTransitions(exec, machine, events, poses);
    const { afterGroundMove, afterAirMove } = createContactSteps(exec, machine);

    const ground: StateSteps = {
      beforeMove: createGroundBeforeMoveStep(exec, machine, poses, airTransitions),
      afterMove: afterGroundMove
    };

    const idle: StateSteps = {
      beforeMove(frame) {
        const { ask, prevSpeed, wantsFlight } = frame;
        const moving = prevSpeed !== 0 || ask.speed() !== 0;

        if (moving || wantsFlight || ask.canJump()) {
          return ground.beforeMove(frame);
        }

        if (ask.isLandingActive() || ask.isFlightThrustActive()) {
          return ground.beforeMove(frame);
        }

        // После взаимодействия может понадобиться восстановить анимацию покоя
        applyPose(MovementPose.Idle);
      },

      afterMove: afterGroundMove
    };

    const air: StateSteps = {
      beforeMove: airTransitions.beforeMove,
      afterMove: afterAirMove
    };

    const moveOnLadder = exec.moveOnLadder();
    const resetFallPeak = exec.resetFallPeak();

    const leaveLadder = machine.to(MovementState.Airborne);
    const stepOffLadder = machine.to(MovementState.Grounded);

    const climbing: StateSteps = {
      beforeMove(frame) {
        const pose = moveOnLadder(frame);

        if (pose == null) {
          leaveLadder();
          resetFallPeak(frame);

        } else if (pose === MovementPose.Idle) {
          stepOffLadder();
        }

        applyPose(pose ?? MovementPose.Falling);
      },

      afterMove() {}
    };

    const states = new Map<MovementState, StateSteps>([
      ...groundStates.map((state) => [state, state === MovementState.Idle ? idle : ground] as const),
      ...airStates.map((state) => [state, air] as const),
      [MovementState.Climbing, climbing]
    ]);

    const prepareLadderStep = exec.prepareLadderStep();
    const enterLadder = machine.to(MovementState.Climbing);
    const prepare = createPrepareStep(exec, machine);

    return {
      states,

      prepare(frame) {
        // У основания лестницы подъём имеет приоритет перед запуском джетпака
        prepareLadderStep(frame);

        if (frame.ask.isOnLadder()) {
          enterLadder();
          return;
        }

        prepare(frame);
      },

      finish: createFinishStep(machine, events, finishStep)
    };
  });
}
