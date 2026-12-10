import { match, fallback, when, type MotionMachineState } from "#engine/motion";

import { MovementState, type MotionExec } from "#game/characters/person-object/motion/types";

import type { GroundContactContext } from "#game/characters/person-object/motion/context";

export function createContactSteps(
  exec: Readonly<MotionExec>,
  { to }: MotionMachineState<MovementState>
) {
  const shouldSlide = (contact: GroundContactContext) => contact.slide;
  const startSlideRule = when(shouldSlide, to(MovementState.Braking), exec.startLandingSlide());

  const justLanded = (contact: GroundContactContext) => contact.justLanded;
  const landRule = when(
    justLanded,
    to(MovementState.Landing),
    exec.resolveLanding(),
    match(startSlideRule)
  );

  const lostSupport = (contact: GroundContactContext) => !contact.hasSupport;
  const loseSupportRule = when(
    lostSupport,
    to(MovementState.Airborne),
    exec.updateFallTracking()
  );

  const updateFallTracking = exec.updateFallTracking();

  return {
    afterGroundMove: match(landRule, loseSupportRule, fallback(updateFallTracking)),
    afterAirMove: match(landRule, fallback(updateFallTracking))
  };
}
