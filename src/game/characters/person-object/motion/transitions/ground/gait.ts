import { seq, when, all, type MotionMachineState } from "#engine/motion";

import { MovementState, MovementPose, type MotionExec } from "#game/characters/person-object/motion/types";

import type { StepContext } from "#game/characters/person-object/motion/context";
import type { createPoseSteps } from "#game/characters/person-object/motion/transitions/pose";

export function createGaitRules(
  exec: Readonly<MotionExec>,
  to: MotionMachineState<MovementState>["to"],
  { show }: ReturnType<typeof createPoseSteps>
) {
  const canSneak = (context: StepContext) => context.ask.canSneak();
  const sneak = when(
    canSneak,
    to(MovementState.Sneaking),
    exec.sneak(),
    exec.resetSprint(),
    show(MovementPose.Sneaking)
  );

  const canSprint = (context: StepContext) => context.ask.canSprint();
  const sprintReady = ({ ask }: StepContext) => ask.sprintReady() || ask.poseFinished(MovementPose.SprintWarmup);

  const sprint = when(
    all(canSprint, sprintReady),
    to(MovementState.Sprinting),
    exec.sprint(),
    show(MovementPose.Sprinting)
  );

  const warmUpSprint = when(
    canSprint,
    to(MovementState.SprintWarmup),
    exec.warmUpSprint(),
    show(MovementPose.SprintWarmup)
  );

  const canKeepSprint = (context: StepContext) =>
    context.prevState === MovementState.Sprinting && context.ask.canKeepSprint();

  const keepSprint = when(
    canKeepSprint,
    to(MovementState.Sprinting),
    exec.startSprintReleaseDelay(),
    show(MovementPose.Sprinting)
  );

  const isMoving = (context: StepContext) => context.ask.speed() !== 0;
  const run = when(
    isMoving,
    to(MovementState.Running),
    exec.resetSprint(),
    show(MovementPose.Running)
  );

  return { sneak, sprint, warmUpSprint, keepSprint, run };
}

export function createIdleStep(
  exec: Readonly<MotionExec>,
  to: MotionMachineState<MovementState>["to"],
  { show }: ReturnType<typeof createPoseSteps>
) {
  return seq<StepContext>(
    to(MovementState.Idle),
    exec.resetSprint(),
    show(MovementPose.Idle)
  );
}
