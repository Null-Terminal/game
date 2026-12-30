import { command } from "#engine/motion";

import type { JetpackFlightMovement } from "#game/characters/person-object/motion/moves/jetpack-flight";
import type { StepContext } from "#game/characters/person-object/motion/context";
import type { BeforeCommand, MotionCommandRegistry } from "#game/characters/person-object/motion/types";
import type { FlightThrustStopResult } from "#game/characters/person-object/motion/moves/jetpack-flight/types";

declare module "#game/characters/person-object/motion/types" {
  interface MotionExec {
    // Шаг с включённой тягой
    applyFlightThrust: BeforeCommand<ThrustDirection>;

    // Выключение тяги и отсчёт времени, пока держится поза полёта
    stopFlightThrust: BeforeCommand<FlightThrustStopResult>;
    updateFlightPoseHold: BeforeCommand;

    // Сброс удержания позы при смене движения
    clearFlightPoseHold: BeforeCommand;
  }
}

export function registerJetpackFlightCommands(registry: MotionCommandRegistry, flight: JetpackFlightMovement) {
  registry.register({
    applyFlightThrust: command(({ delta, sprintHeld }: Pick<StepContext, "delta" | "sprintHeld">) =>
      flight.applyFlightThrust(delta, sprintHeld)
    ),

    stopFlightThrust: command(({ now }: Pick<StepContext, "now">) => flight.stopFlightThrust(now)),
    updateFlightPoseHold: command(({ now }: Pick<StepContext, "now">) => flight.updateFlightPoseHold(now)),

    clearFlightPoseHold: command(() => flight.clearFlightPoseHold())
  });
}
