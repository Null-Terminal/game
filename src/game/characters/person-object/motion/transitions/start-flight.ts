import { when, type Step, type MotionMachineState, type Condition } from "#engine/motion";

import { MovementState } from "#game/characters/person-object/motion/types";

import type { StepContext } from "#game/characters/person-object/motion/context";

export const wantsFlight: Condition<StepContext> = (context) => context.wantsFlight;

export function startFlightRule(
  to: MotionMachineState<MovementState>["to"],
  engageFlight: Step<StepContext>,
  inAir: Step<StepContext>
) {
  return when(
    wantsFlight,
    to(MovementState.Flying),
    engageFlight,
    inAir
  );
}
