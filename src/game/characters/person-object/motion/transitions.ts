import { createMotionMachine, type MotionStateSteps } from "#engine/motion";

import {
  MovementState,
  type MotionExec, type MovementPose, type ThrustMode
} from "#game/characters/person-object/motion/types";

import { airStates, groundStates } from "#game/characters/person-object/motion/transitions/states";

import { createPoseSteps } from "#game/characters/person-object/motion/transitions/pose";
import { createAirTransitions } from "#game/characters/person-object/motion/transitions/air";
import { createGroundBeforeMoveStep } from "#game/characters/person-object/motion/transitions/ground";
import { createContactSteps } from "#game/characters/person-object/motion/transitions/contact";

import { createPrepareStep } from "#game/characters/person-object/motion/transitions/prepare";
import { createFinishStep } from "#game/characters/person-object/motion/transitions/finish";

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

    const air: StateSteps = {
      beforeMove: airTransitions.beforeMove,
      afterMove: afterAirMove
    };

    const states = new Map<MovementState, StateSteps>([
      ...groundStates.map((state) => [state, ground] as const),
      ...airStates.map((state) => [state, air] as const)
    ]);

    return {
      states,
      prepare: createPrepareStep(exec, machine),
      finish: createFinishStep(machine, events, finishStep)
    };
  });
}
