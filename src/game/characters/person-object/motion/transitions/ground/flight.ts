import { when, all, type Step, type MotionMachineState, type Condition } from "#engine/motion";

import { wantsFlight } from "#game/characters/person-object/motion/transitions/start-flight";
import { MovementState, MovementPose, type MotionExec } from "#game/characters/person-object/motion/types";

import type { StepContext } from "#game/characters/person-object/motion/context";
import type { createPoseSteps } from "#game/characters/person-object/motion/transitions/pose";

export function warmUpFlightRule(
  exec: Readonly<MotionExec>,
  to: MotionMachineState<MovementState>["to"],
  { show }: ReturnType<typeof createPoseSteps>,
  clearGround: Step<StepContext>
) {
  const needsWarmup: Condition<StepContext> = (context) => context.ask.needsFlightWarmup();

  return when(
    all(wantsFlight, needsWarmup),
    to(MovementState.TakingOff),
    exec.warmUpFlight(),
    clearGround,
    show(MovementPose.TakingOff)
  );
}

export function releaseFlightOnGroundRule(releaseFlight: Step<StepContext>, onGround: Step<StepContext>) {
  const isFlying = (context: StepContext) => context.ask.isFlightThrustActive();

  return when(isFlying, releaseFlight, onGround);
}
