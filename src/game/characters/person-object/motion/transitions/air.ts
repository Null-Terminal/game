import { seq, match, fallback, type MotionMachineState } from "#engine/motion";

import {
  createEngageFlightStep,
  createReleaseFlightStep,
  releaseFlightInAirRule
} from "#game/characters/person-object/motion/transitions/air/flight";
import { createAirMoveStep } from "#game/characters/person-object/motion/transitions/air/move";
import { createAirPoseStep } from "#game/characters/person-object/motion/transitions/air/pose";
import { startFlightRule } from "#game/characters/person-object/motion/transitions/start-flight";

import type { MovementController } from "#game/characters/person-object/motion/controller";
import type { createPoseSteps } from "#game/characters/person-object/motion/transitions/pose";
import type { MotionExec, MovementState } from "#game/characters/person-object/motion/types";

export function createAirTransitions(
  exec: Readonly<MotionExec>,
  machine: MotionMachineState<MovementState>,
  events: MovementController["events"],
  poses: ReturnType<typeof createPoseSteps>
) {
  const { to } = machine;

  const clearGround = seq(exec.clearGroundState(), exec.clearLandingState());

  const engageFlight = createEngageFlightStep(exec, events, poses);
  const releaseFlight = createReleaseFlightStep(exec, poses);

  const airPose = createAirPoseStep(exec, machine, poses);
  const inAir = createAirMoveStep(exec, machine, events, clearGround, airPose);

  const beforeMove = match(
    startFlightRule(to, engageFlight, inAir),
    releaseFlightInAirRule(to, releaseFlight, inAir),
    fallback(inAir)
  );

  return { beforeMove, clearGround, engageFlight, releaseFlight, inAir };
}
