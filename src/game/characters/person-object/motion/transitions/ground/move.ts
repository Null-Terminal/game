import { seq, match, fallback, when, type MotionMachineState } from "#engine/motion";

import { brakeOnGroundRule } from "#game/characters/person-object/motion/transitions/ground/braking";
import { createGaitRules, createIdleStep } from "#game/characters/person-object/motion/transitions/ground/gait";
import { continueLandingRule } from "#game/characters/person-object/motion/transitions/ground/landing";
import { MovementState } from "#game/characters/person-object/motion/types";

import type { StepContext } from "#game/characters/person-object/motion/context";
import type { createPoseSteps } from "#game/characters/person-object/motion/transitions/pose";
import type { MotionExec } from "#game/characters/person-object/motion/types";

export function createGroundMoveStep(
  exec: Readonly<MotionExec>,
  to: MotionMachineState<MovementState>["to"],
  poses: ReturnType<typeof createPoseSteps>
) {
  const { sneak, sprint, warmUpSprint, keepSprint, run } = createGaitRules(exec, to, poses);
  const idle = createIdleStep(exec, to, poses);
  const canBrake = ({ prevState, resumedRunAfterSneak }: StepContext) =>
    prevState !== MovementState.Sneaking && !resumedRunAfterSneak;

  const move = seq<StepContext>(
    exec.clearLandingState(),
    match(when(canBrake, exec.prepareBrakingStep())),
    match(
      brakeOnGroundRule(exec, to, poses),
      sneak,
      sprint,
      warmUpSprint,
      keepSprint,
      run,
      fallback(idle)
    )
  );

  return seq(
    exec.resetFlightWarmup(),
    match(
      continueLandingRule(exec, to, poses),
      fallback(move)
    )
  );
}
