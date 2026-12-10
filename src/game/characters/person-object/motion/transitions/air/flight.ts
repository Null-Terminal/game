import { seq, match, when, type Step, type MotionMachineState } from "#engine/motion";

import { MovementPose, MovementState, ThrustDirection, type MotionExec } from "#game/characters/person-object/motion/types";

import type { StepContext } from "#game/characters/person-object/motion/context";
import type { MovementController } from "#game/characters/person-object/motion/controller";
import type { createPoseSteps } from "#game/characters/person-object/motion/transitions/pose";

export function createEngageFlightStep(
  exec: Readonly<MotionExec>,
  events: MovementController["events"],
  { showAfter }: ReturnType<typeof createPoseSteps>
) {
  const notFlying = (frame: StepContext) => !frame.ask.isFlightThrustActive();

  return seq<StepContext>(
    match(
      when(notFlying, exec.resetFallPeak(), () => events.flightIgnited.emit())
    ),

    exec.clearJumpAirState(),
    exec.clearSprintAirSpeed(),
    exec.trackAirTurns(),

    showAfter(
      exec.applyFlightThrust(),

      (direction) =>
        direction === ThrustDirection.Vertical ? MovementPose.Hovering : MovementPose.FlyingForward
    )
  );
}

export function createReleaseFlightStep(
  exec: Readonly<MotionExec>,
  { showAfter }: ReturnType<typeof createPoseSteps>
) {
  return showAfter(
    exec.stopFlightThrust(),
    ({ showFlightEnd }) => showFlightEnd ? MovementPose.FlightEnded : undefined
  );
}

export function releaseFlightInAirRule(
  to: MotionMachineState<MovementState>["to"],
  releaseFlight: Step<StepContext>,
  inAir: Step<StepContext>
) {
  const isFlying = (context: StepContext) => context.ask.isFlightThrustActive();

  return when(
    isFlying,
    to(MovementState.Airborne),
    releaseFlight,
    inAir
  );
}
