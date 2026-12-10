import { when, type MotionMachineState } from "#engine/motion";

import { MovementState, BrakingKind, MovementPose, type MotionExec } from "#game/characters/person-object/motion/types";

import type { StepContext } from "#game/characters/person-object/motion/context";
import type { createPoseSteps } from "#game/characters/person-object/motion/transitions/pose";

export function brakeOnGroundRule(
  exec: Readonly<MotionExec>,
  to: MotionMachineState<MovementState>["to"],
  { showAfter }: ReturnType<typeof createPoseSteps>
) {
  const hasBrakingStep = (context: StepContext) => context.brakingStep != null;

  return when(
    hasBrakingStep,
    to(MovementState.Braking),
    showAfter(
      exec.applyBrakingStep(),
      (kind) => kind === BrakingKind.Fast ? MovementPose.FastBraking : MovementPose.Braking
    )
  );
}
