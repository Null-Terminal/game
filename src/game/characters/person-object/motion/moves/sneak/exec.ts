import { command } from "#engine/motion";

import type { SneakMovement } from "#game/characters/person-object/motion/moves/sneak";
import type { BeforeCommand, MotionCommandRegistry } from "#game/characters/person-object/motion/types";

declare module "#game/characters/person-object/motion/types" {
  interface MotionExec {
    sneak: BeforeCommand;
  }
}

export function registerSneakCommands(registry: MotionCommandRegistry, sneak: SneakMovement) {
  registry.register({ sneak: command(() => sneak.sneak()) });
}
