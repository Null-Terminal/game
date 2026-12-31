import { seq, match, when, type MotionMachineState } from "#engine/motion";

import { MovementPose, MovementState, type MotionExec } from "#game/characters/person-object/motion/types";
import { groundStates } from "#game/characters/person-object/motion/transitions/states";

import type { StepContext } from "#game/characters/person-object/motion/context";

export function createPrepareStep(exec: Readonly<MotionExec>, machine: MotionMachineState<MovementState>) {
  const { to } = machine;

  const landingFinished = ({ ask }: StepContext) =>
    ask.isLandingActive() && ask.poseFinished(ask.isHardLandingActive() ? MovementPose.HardLanding : MovementPose.SoftLanding);

  const hasSupport = (context: StepContext) => context.hasSupport;
  const clearAirStateRule = when(hasSupport, exec.clearSprintAirSpeed(), exec.clearFlightPoseHold());

  const needsGroundState = (context: StepContext) => context.hasSupport && !groundStates.includes(machine.current);
  const enterGroundedRule = when(needsGroundState, to(MovementState.Grounded));

  const needsAirState = (context: StepContext) => !context.hasSupport && groundStates.includes(machine.current);
  const enterAirborneRule = when(needsAirState, to(MovementState.Airborne));

  return seq(
    match(when(landingFinished, exec.clearLandingState())),
    match(clearAirStateRule),
    exec.prepareJumpStep(),
    exec.applyMoveDirection(),
    match(enterGroundedRule, enterAirborneRule)
  );
}
