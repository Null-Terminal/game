import type { StepContext } from "#game/characters/person-object/motion/context";
import type { MotionQuestionRegistry } from "#game/characters/person-object/motion/types";
import type { RunMovement } from "#game/characters/person-object/motion/moves/run";

declare module "#game/characters/person-object/motion/types" {
  interface MotionQuestions {
    // Условия начала спринта и готовность после подготовки
    canSprint(): boolean;
    sprintReady(): boolean;

    // Можно ли сохранить спринт после отпускания кнопки
    canKeepSprint(): boolean;

    // Сохранилась ли скорость спринта после схода с платформы
    hasSprintAirSpeed(): boolean;
  }
}

export function registerRunQuestions(
  registry: MotionQuestionRegistry,
  run: RunMovement,
  stepContext: Pick<StepContext, "sprintHeld" | "now">
) {
  registry.register({
    canSprint: () => run.canSprint(stepContext.sprintHeld),
    sprintReady: () => run.sprintReady,
    canKeepSprint: () => run.canKeepSprint(stepContext.now),
    hasSprintAirSpeed: () => run.hasSprintAirSpeed
  });
}
