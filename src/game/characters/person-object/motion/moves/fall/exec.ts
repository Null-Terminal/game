import { command } from "#engine/motion";

import type { FallMovement } from "#game/characters/person-object/motion/moves/fall";
import type { GroundContactContext, StepContext } from "#game/characters/person-object/motion/context";
import type { MotionCommandRegistry } from "#game/characters/person-object/motion/types";

declare module "#game/characters/person-object/motion/types" {
  interface MotionExec {
    // Отсчёт высоты падения и обновление точки отсчёта при опоре
    resetFallPeak: BeforeCommand;
    updateFallTracking: AfterCommand;

    // Последствия удара о землю и оставшееся время посадки
    resolveLanding: AfterCommand;
    advanceLanding: BeforeCommand<LandingKind | null>;

    // Сброс посадки при переходе к другому движению
    clearLandingState: BeforeCommand;
  }
}

export function registerFallCommands(registry: MotionCommandRegistry, fall: FallMovement) {
  registry.register({
    resetFallPeak: command(() => fall.resetFallPeak()),
    updateFallTracking: command(({ hasSupport }: GroundContactContext) => fall.updateFallTracking(hasSupport)),

    resolveLanding: command((frame: GroundContactContext) => {
      frame.slide = fall.resolveLanding(frame.impactSpeed, frame.canSlide);
    }),

    advanceLanding: command(({ delta }: Pick<StepContext, "delta">) => fall.advanceLanding(delta)),

    clearLandingState: command(() => fall.clearLandingState())
  });
}
