import { command } from "#engine/motion";

import type { StepContext } from "#game/characters/person-object/motion/context";
import type { RunMovement } from "#game/characters/person-object/motion/moves/run";
import type { BeforeCommand, MotionCommandRegistry } from "#game/characters/person-object/motion/types";

declare module "#game/characters/person-object/motion/types" {
  interface MotionExec {
    // Подготовка к спринту, ускорение и задержка после отпускания кнопки
    warmUpSprint: BeforeCommand;
    sprint: BeforeCommand;
    startSprintReleaseDelay: BeforeCommand;

    // Подготовка и выполнение шага торможения
    prepareBrakingStep: BeforeCommand;
    applyBrakingStep: BeforeCommand<BrakingKind>;

    // Сход с края платформы и сохранение скорости в воздухе
    accelerateOffEdge: BeforeCommand<boolean>;
    saveSprintAirSpeed: BeforeCommand;
    applySprintAirSpeed: BeforeCommand;

    // Начало скольжения после касания земли
    startLandingSlide: AfterCommand;

    // Сброс спринта и сохранённого состояния движения
    resetSprintWarmup: BeforeCommand;
    resetSprint: BeforeCommand;
    clearGroundState: BeforeCommand;
    clearSprintAirSpeed: BeforeCommand;
  }
}

export function registerRunCommands(registry: MotionCommandRegistry, run: RunMovement) {
  registry.register({
    applyMoveDirection: command(({ direction }: Pick<StepContext, "direction">) => run.applyMoveDirection(direction)),

    warmUpSprint: command(({ delta }: Pick<StepContext, "delta">) => run.warmUpSprint(delta)),
    sprint: command(({ delta }: Pick<StepContext, "delta">) => run.sprint(delta)),
    startSprintReleaseDelay: command(({ now }: Pick<StepContext, "now">) => run.startSprintReleaseDelay(now)),

    prepareBrakingStep: command((frame: Pick<StepContext, "ask" | "prevSpeed" | "sprintHeld" | "brakingStep">) => {
      const sneakSpeed = frame.ask.canSneak() ? frame.ask.sneakSpeed() : null;
      frame.brakingStep = run.prepareBrakingStep(frame.prevSpeed, frame.sprintHeld, sneakSpeed);
    }),

    applyBrakingStep: command(({ delta, brakingStep }: Pick<StepContext, "delta" | "brakingStep">) =>
      run.applyBrakingStep(delta, brakingStep!)
    ),

    accelerateOffEdge: command(({ prevSpeed, delta }: StepContext) => run.accelerateOffEdge(prevSpeed, delta)),
    saveSprintAirSpeed: command(({ prevSpeed }: StepContext) => run.saveSprintAirSpeed(prevSpeed)),
    applySprintAirSpeed: command(() => run.applySprintAirSpeed()),

    startLandingSlide: command(() => run.startLandingSlide()),

    resetSprintWarmup: command(() => run.resetSprintWarmup()),
    resetSprint: command(() => run.resetSprint()),
    clearGroundState: command(() => run.clearGroundState()),
    clearSprintAirSpeed: command(() => run.clearSprintAirSpeed())
  });
}
