import type { PersonObject } from "#game/characters/person-object";
import type { JetpackFlightMovement } from "#game/characters/person-object/motion/moves/jetpack-flight";
import type { MotionQuestionRegistry } from "#game/characters/person-object/motion/types";

declare module "#game/characters/person-object/motion/types" {
  interface MotionQuestions {
    // Запрос тяги и подготовка к взлёту
    canApplyFlightThrust(): boolean;
    needsFlightWarmup(): boolean;

    // Активная тяга и её усиление через спринт
    isFlightThrustActive(): boolean;
    isFlightBoosted(): boolean;

    // Сохраняется ли поза полёта после выключения тяги
    isHoldingFlightPose(): boolean;
  }
}

export function registerJetpackFlightQuestions(
  registry: MotionQuestionRegistry,
  flight: JetpackFlightMovement,
  go: Pick<PersonObject, "actions">
) {
  registry.register({
    canApplyFlightThrust: () => flight.canApplyFlightThrust(go.actions.has("jetpack")),
    needsFlightWarmup: () => flight.needsFlightWarmup(),

    isFlightThrustActive: () => flight.isFlightThrustActive,
    isFlightBoosted: () => flight.isFlightBoosted(go.actions.has("sprint")),

    isHoldingFlightPose: () => flight.isHoldingFlightPose
  });
}
