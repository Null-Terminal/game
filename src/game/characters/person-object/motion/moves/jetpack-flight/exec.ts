import { command } from "#engine/motion";

import type { JetpackFlightMovement } from "#game/characters/person-object/motion/moves/jetpack-flight";
import type { StepContext } from "#game/characters/person-object/motion/context";
import type { BeforeCommand, MotionCommandRegistry } from "#game/characters/person-object/motion/types";
import type { FlightThrustStopResult } from "#game/characters/person-object/motion/moves/jetpack-flight/types";

declare module "#game/characters/person-object/motion/types" {
  interface MotionExec {
    // Подготовка к взлёту и шаг с включённой тягой
    warmUpFlight: BeforeCommand;
    applyFlightThrust: BeforeCommand<ThrustDirection>;

    // Выключение тяги и отсчёт времени, пока держится поза полёта
    stopFlightThrust: BeforeCommand<FlightThrustStopResult>;
    updateFlightPoseHold: BeforeCommand;

    // Сброс таймеров при смене движения
    resetFlightWarmup: BeforeCommand;
    clearFlightPoseHold: BeforeCommand;
  }
}

export function registerJetpackFlightCommands(registry: MotionCommandRegistry, flight: JetpackFlightMovement) {
  registry.register({
    warmUpFlight: command(({ delta }: Pick<StepContext, "delta">) => flight.warmUpFlight(delta)),
    applyFlightThrust: command(({ delta, sprintHeld }: Pick<StepContext, "delta" | "sprintHeld">) =>
      flight.applyFlightThrust(delta, sprintHeld)
    ),

    stopFlightThrust: command(({ now }: Pick<StepContext, "now">) => flight.stopFlightThrust(now)),
    updateFlightPoseHold: command(({ now }: Pick<StepContext, "now">) => flight.updateFlightPoseHold(now)),

    resetFlightWarmup: command(() => flight.resetFlightWarmup()),
    clearFlightPoseHold: command(() => flight.clearFlightPoseHold())
  });
}
