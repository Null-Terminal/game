import { match, fallback, when, type Step, type Condition } from "#engine/motion";

import { MovementPose, type MotionExec } from "#game/characters/person-object/motion/types";

import type { StepContext } from "#game/characters/person-object/motion/context";
import type { createPoseSteps } from "#game/characters/person-object/motion/transitions/pose";

export function coastAfterFlightRule(
  exec: Readonly<MotionExec>,
  { show }: ReturnType<typeof createPoseSteps>,
  fallingPose: Step<StepContext>
) {
  const shouldShowForwardPose = (context: StepContext) => {
    const pose = context.ask.pose();
    return pose === MovementPose.FlyingForward || pose === MovementPose.BoostedJump;
  };

  const showCoast = match(
    when(shouldShowForwardPose, show(MovementPose.FlyingForward)),
    fallback(show(MovementPose.Hovering))
  );

  const isHoldingFlightPose: Condition<StepContext> = (context) => context.ask.isHoldingFlightPose();
  const continueCoast = when(isHoldingFlightPose, showCoast);

  const finishCoast = fallback(
    show(MovementPose.FlightEnded),
    fallingPose
  );

  return when(
    isHoldingFlightPose,
    exec.updateFlightPoseHold(),
    match(continueCoast, finishCoast)
  );
}
