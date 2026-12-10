import { Movement } from "#game/characters/person-object/motion/moves/movement";
import { registerSneakCommands } from "#game/characters/person-object/motion/moves/sneak/exec";
import { registerSneakQuestions } from "#game/characters/person-object/motion/moves/sneak/ask";

import type { MovementRegistration } from "#game/characters/person-object/motion/types";
import type { SneakActor, SneakSettings } from "#game/characters/person-object/motion/moves/sneak/types";

export { defaultSneakSettings } from "#game/characters/person-object/motion/moves/sneak/defaults";

export class SneakMovement extends Movement<SneakActor, SneakSettings> {
  register({ ask, exec, go }: MovementRegistration) {
    registerSneakQuestions(ask, this, go);
    registerSneakCommands(exec, this);
  }

  canSneak(requested: boolean) {
    return requested && this.actor.stats.vx !== 0;
  }

  sneak() {
    const { stats } = this.actor;
    stats.vx *= stats.sneakSpeedMultiplier ?? this.settings.speedMultiplier;
  }
}
