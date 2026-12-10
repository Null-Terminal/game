import { when, type MotionMachineState } from "#engine/motion";

import { MovementState, LandingKind, MovementPose, type MotionExec } from "#game/characters/person-object/motion/types";

import type { StepContext } from "#game/characters/person-object/motion/context";
import type { createPoseSteps } from "#game/characters/person-object/motion/transitions/pose";

export function continueLandingRule(
  exec: Readonly<MotionExec>,
  to: MotionMachineState<MovementState>["to"],
  { showAfter }: ReturnType<typeof createPoseSteps>
) {
  const isLanding = (context: StepContext) => context.ask.isLandingActive();

  return when(
    isLanding,
    to(MovementState.Landing),
    exec.resetSprintWarmup(),
    showAfter(
      exec.advanceLanding(),
      (kind) => kind === LandingKind.Hard ? MovementPose.HardLanding : MovementPose.SoftLanding
    )
  );
}
