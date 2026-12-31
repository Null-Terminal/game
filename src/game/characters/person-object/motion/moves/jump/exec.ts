import { command } from "#engine/motion";

import type { Step } from "#engine/motion";

import type { JumpMovement } from "#game/characters/person-object/motion/moves/jump";
import type { StepContext } from "#game/characters/person-object/motion/context";
import type { BeforeCommand, MotionCommandRegistry } from "#game/characters/person-object/motion/types";

declare module "#game/characters/person-object/motion/types" {
  interface MotionExec {
    // Обновляет буфер нажатия и сбрасывает предыдущий прыжок при опоре
    prepareJumpStep: BeforeCommand;

    // Три варианта старта прыжка с земли
    jump(whileRunning: boolean): Step<StepContext>;
    jumpFromSprint: BeforeCommand;
    boostJump: BeforeCommand;

    // Позволяют включить тягу, если Shift нажали уже после старта
    openJumpBoostWindow: BeforeCommand;
    boostAfterJump: BeforeCommand;

    // Поддерживают скорость прыжка и выключают тягу по таймеру
    applyJumpAirMotion: BeforeCommand;
    updateJumpThrust: BeforeCommand;

    // Сбрасывает состояние прыжка при переходе к полёту
    clearJumpAirState: BeforeCommand;

    // Запоминает направление в полёте и проверяет разворот после выключения тяги
    trackAirTurns: BeforeCommand;
    updateAirTurn: BeforeCommand<boolean>;
  }
}

export function registerJumpCommands(registry: MotionCommandRegistry, jump: JumpMovement) {
  registry.register({
    prepareJumpStep: command(({ delta, jumpPressed }: Pick<StepContext, "delta" | "jumpPressed">) =>
      jump.prepareJumpStep(delta, jumpPressed)
    ),

    jump: (whileRunning) => () => jump.jump(whileRunning),
    jumpFromSprint: command(({ prevSpeed }: StepContext) => jump.jumpFromSprint(prevSpeed)),
    boostJump: command(({ now, prevSpeed }: StepContext) => jump.boostJump(now, prevSpeed)),

    openJumpBoostWindow: command(({ now }: StepContext) => jump.openBoostWindow(now)),
    boostAfterJump: command(({ now, prevSpeed }: StepContext) => jump.boostAfterJump(now, prevSpeed)),

    applyJumpAirMotion: command(({ delta, direction }: Pick<StepContext, "delta" | "direction">) =>
      jump.applyAirMotion(delta, direction)
    ),

    updateJumpThrust: command(({ now }: Pick<StepContext, "now">) => jump.updateThrust(now)),

    clearJumpAirState: command(() => jump.clearJumpAirState()),

    trackAirTurns: command(() => jump.trackAirTurns()),
    updateAirTurn: command(({ direction, now }: Pick<StepContext, "direction" | "now">) =>
      jump.updateAirTurn(direction, now)
    )
  });
}
