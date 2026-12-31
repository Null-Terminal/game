import { all, fallback, match, when, type Step, type MotionMachineState } from "#engine/motion";

import { MovementState, MovementPose, type MotionExec } from "#game/characters/person-object/motion/types";

import type { StepContext } from "#game/characters/person-object/motion/context";
import type { createPoseSteps } from "#game/characters/person-object/motion/transitions/pose";

export function jumpFromGroundRule(
  exec: Readonly<MotionExec>,
  to: MotionMachineState<MovementState>["to"],
  { show }: ReturnType<typeof createPoseSteps>,
  inAir: Step<StepContext>
) {
  const canJump = ({ ask }: StepContext) => ask.canJump() && !ask.isHardLandingActive();

  const wasRunning = (context: StepContext) => context.prevState === MovementState.Running;
  const wasSprinting = (context: StepContext) => context.prevState === MovementState.Sprinting;
  const canQueueBoost = ({ prevState }: StepContext) =>
    prevState === MovementState.Idle ||
    prevState === MovementState.AirborneIdle ||
    prevState === MovementState.Running ||
    prevState === MovementState.SprintWarmup ||
    prevState === MovementState.Sprinting ||
    prevState === MovementState.Braking;

  const wantsBoost = (context: StepContext) => context.sprintHeld && context.ask.canAffordJumpBoost();

  const launch = match(
    when(all(canQueueBoost, wantsBoost), exec.boostJump()),
    when(wasSprinting, exec.jumpFromSprint()),
    when(wasRunning, exec.jump(true)),
    fallback(exec.jump(false))
  );

  const canOpenBoostWindow = (context: StepContext) => canQueueBoost(context) && !context.ask.isJumpThrustActive();
  const openBoostWindow = when(canOpenBoostWindow, exec.openJumpBoostWindow());

  return when(
    canJump,
    to(MovementState.Jumping),
    launch,
    match(openBoostWindow),
    show(MovementPose.Jumping),
    inAir
  );
}
