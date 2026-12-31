import type { MotionMachineState, Step } from "#engine/motion";

import { MovementState, ThrustDirection, ThrustMode } from "#game/characters/person-object/motion/types";

import type { StepContext } from "#game/characters/person-object/motion/context";
import type { MovementController } from "#game/characters/person-object/motion/controller";

export function createFinishStep(
  machine: MotionMachineState<MovementState>,
  events: MovementController["events"],
  finishStep: (state: MovementState, thrustMode: ThrustMode | null) => void
): Step<StepContext> {
  return (frame) => {
    const hasAirThrustEffect =
      frame.ask.isFlightThrustActive() ||
      frame.ask.isJumpThrustActive() ||
      frame.ask.isHoldingFlightPose();

    let mode: ThrustMode | null = hasAirThrustEffect ? ThrustMode.Air : null;

    if (machine.current === MovementState.Sprinting) {
      mode = ThrustMode.Ground;
    }

    const previousMode = frame.prevThrustMode;
    finishStep(machine.current, mode);
    emitThrustChange(frame, previousMode, mode, events);
  };
}

function emitThrustChange(
  frame: StepContext,
  previous: ThrustMode | null,
  mode: ThrustMode | null,
  events: MovementController["events"]
) {
  const thrustWasActive = previous != null;
  const thrustIsActive = mode != null;

  if (thrustWasActive === thrustIsActive) {
    return;
  }

  const horizontalSpeed = thrustIsActive ? frame.ask.speed() : frame.prevSpeed;
  const airDirection = horizontalSpeed === 0 ? ThrustDirection.Vertical : ThrustDirection.Forward;
  const groundThrust = previous === ThrustMode.Ground || mode === ThrustMode.Ground;
  const direction = groundThrust ? ThrustDirection.Ground : airDirection;
  const event = thrustIsActive ? events.thrustStarted : events.thrustEnded;

  event.emit({ now: frame.now, direction });
}
