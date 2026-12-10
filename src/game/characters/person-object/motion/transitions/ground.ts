import { match, fallback, type MotionMachineState } from "#engine/motion";

import { releaseFlightOnGroundRule, warmUpFlightRule } from "#game/characters/person-object/motion/transitions/ground/flight";
import { jumpFromGroundRule } from "#game/characters/person-object/motion/transitions/ground/jump";
import { createGroundMoveStep } from "#game/characters/person-object/motion/transitions/ground/move";
import { startFlightRule } from "#game/characters/person-object/motion/transitions/start-flight";

import type { createAirTransitions } from "#game/characters/person-object/motion/transitions/air";
import type { createPoseSteps } from "#game/characters/person-object/motion/transitions/pose";
import type { MotionExec, MovementState } from "#game/characters/person-object/motion/types";

export function createGroundBeforeMoveStep(
  exec: Readonly<MotionExec>,
  { to }: MotionMachineState<MovementState>,
  poses: ReturnType<typeof createPoseSteps>,
  { clearGround, engageFlight, releaseFlight, inAir }: ReturnType<typeof createAirTransitions>
) {
  const onGround = createGroundMoveStep(exec, to, poses);

  return match(
    jumpFromGroundRule(exec, to, poses, inAir),
    warmUpFlightRule(exec, to, poses, clearGround),
    startFlightRule(to, engageFlight, inAir),
    releaseFlightOnGroundRule(releaseFlight, onGround),
    fallback(onGround)
  );
}
