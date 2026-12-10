import { match, fallback, type MotionMachineState } from "#engine/motion";

import { coastAfterFlightRule } from "#game/characters/person-object/motion/transitions/air/coasting";
import { createFallingPoseStep } from "#game/characters/person-object/motion/transitions/air/falling";
import { boostedJumpRule } from "#game/characters/person-object/motion/transitions/air/jump";

import type { createPoseSteps } from "#game/characters/person-object/motion/transitions/pose";
import type { MotionExec, MovementState } from "#game/characters/person-object/motion/types";

export function createAirPoseStep(
  exec: Readonly<MotionExec>,
  machine: MotionMachineState<MovementState>,
  poses: ReturnType<typeof createPoseSteps>
) {
  const falling = createFallingPoseStep(machine, poses);

  return match(
    boostedJumpRule(exec, poses),
    coastAfterFlightRule(exec, poses, falling),
    fallback(falling)
  );
}
