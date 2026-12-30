import { match, fallback, when, type MotionMachineState } from "#engine/motion";

import { MovementState, MovementPose } from "#game/characters/person-object/motion/types";

import type { StepContext } from "#game/characters/person-object/motion/context";
import type { createPoseSteps } from "#game/characters/person-object/motion/transitions/pose";

export function createFallingPoseStep(
  machine: MotionMachineState<MovementState>,
  { applyPose, show }: ReturnType<typeof createPoseSteps>
) {
  const { to } = machine;

  const isAirborneIdle = () => machine.current === MovementState.AirborneIdle;

  const startFalling = match<StepContext>(
    when(isAirborneIdle, to(MovementState.Airborne))
  );

  const isFallingAfterFlight = (context: StepContext) => {
    const pose = context.ask.pose();
    return pose === MovementPose.FlightEnded || pose === MovementPose.FallingAfterFlight;
  };

  const showFall = match(
    when(isFallingAfterFlight, show(MovementPose.FallingAfterFlight)),
    fallback(show(MovementPose.Falling))
  );

  const isHardFall = (context: StepContext) => context.ask.isHardFall();
  const hardFall = when(isHardFall, startFalling, showFall);

  const shouldKeepPose = (context: StepContext) => {
    const pose = context.ask.pose();

    if (pose === MovementPose.Falling) {
      return machine.current === MovementState.Airborne;
    }

    return pose === MovementPose.FlightEnded || pose === MovementPose.Jumping;
  };

  const keepPose = when(shouldKeepPose, (context) => applyPose(context.ask.pose()));

  const isFallingAfterSprint = ({ ask }: StepContext) => ask.isDescending() && ask.hasSprintAirSpeed();
  const fallAfterSprint = when(isFallingAfterSprint, to(MovementState.AirborneIdle), showFall);

  const airborneIdlePose = fallback<StepContext>(
    to(MovementState.AirborneIdle),
    show(MovementPose.Idle)
  );

  return match(hardFall, keepPose, fallAfterSprint, airborneIdlePose);
}
