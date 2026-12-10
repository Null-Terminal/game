import { match, fallback, when, type Condition } from "#engine/motion";

import { MovementPose, type MotionExec } from "#game/characters/person-object/motion/types";

import type { StepContext } from "#game/characters/person-object/motion/context";
import type { createPoseSteps } from "#game/characters/person-object/motion/transitions/pose";

export function lateJumpBoostRule(exec: Readonly<MotionExec>) {
  const canBoost = (context: StepContext) =>
    context.sprintHeld && !context.wantsFlight && context.ask.canAffordJumpBoost() && context.ask.jumpBoostWindowOpen();

  return when(canBoost, exec.boostAfterJump());
}

export function boostedJumpRule(
  exec: Readonly<MotionExec>,
  { show }: ReturnType<typeof createPoseSteps>
) {
  const hasJumpThrust: Condition<StepContext> = (context) => context.ask.isJumpThrustActive();

  const thrust = when(hasJumpThrust, show(MovementPose.BoostedJump));
  const jumping = fallback<StepContext>(show(MovementPose.Jumping));

  return when(
    hasJumpThrust,
    exec.updateJumpThrust(),
    match(thrust, jumping)
  );
}
