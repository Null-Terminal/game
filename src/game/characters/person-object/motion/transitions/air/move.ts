import { seq, match, fallback, when, type Step, type MotionMachineState } from "#engine/motion";

import { lateJumpBoostRule } from "#game/characters/person-object/motion/transitions/air/jump";
import { MovementState, ThrustDirection, type MotionExec } from "#game/characters/person-object/motion/types";

import type { StepContext } from "#game/characters/person-object/motion/context";
import type { MovementController } from "#game/characters/person-object/motion/controller";

export function createAirMoveStep(
  exec: Readonly<MotionExec>,
  machine: MotionMachineState<MovementState>,
  events: MovementController["events"],
  clearGround: Step<StepContext>,
  airPose: Step<StepContext>
) {
  const leftGroundDuringWarmup = (context: StepContext) =>
    machine.current === MovementState.Airborne && context.prevState === MovementState.SprintWarmup && context.sprintHeld;

  const leftGroundDuringSprint = (context: StepContext) =>
    machine.current === MovementState.Airborne && context.prevState === MovementState.Sprinting;

  const accelerateOffEdge = exec.accelerateOffEdge();
  const finishSprintWarmup = when(leftGroundDuringWarmup, (context) => {
    if (accelerateOffEdge(context)) {
      events.thrustStarted.emit({ now: context.now, direction: ThrustDirection.Ground });
    }
  });

  const saveSprintAirSpeed = when(leftGroundDuringSprint, exec.saveSprintAirSpeed());

  const boost = lateJumpBoostRule(exec);

  const hasJumpAirMotion = (context: StepContext) => context.ask.hasJumpAirMotion();
  const jumpAirMotion = when(hasJumpAirMotion, exec.applyJumpAirMotion());
  const sprintAirSpeed = fallback(exec.applySprintAirSpeed());

  const updateAirTurn = exec.updateAirTurn();
  const notFlying = (context: StepContext) => !context.ask.isFlightThrustActive();
  const updateAirPose = when(notFlying, airPose);

  return seq(
    exec.resetFlightWarmup(),
    match(boost),

    match(finishSprintWarmup, saveSprintAirSpeed),
    match(jumpAirMotion, sprintAirSpeed),
    (context) => {
      if (updateAirTurn(context)) {
        events.airTurned.emit();
      }
    },

    clearGround,
    match(updateAirPose)
  );
}
