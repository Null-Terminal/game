import { BackgroundFlowObject } from "#engine/game-objects";

import type { BackgroundFlowGap } from "#engine/game-objects/background-flow-object";

import type { ProjectGame } from "#game/settings";

export class SceneryFlowObject extends BackgroundFlowObject {
  declare game: ProjectGame;

  override init() {
    const { gap } = this.options;

    if (gap != null) {
      this.#applyDensity(gap);
      this.onDestroy(this.game.settings.events.change.on((key) => {
        if (key === "backgroundDensity") {
          this.#applyDensity(gap);
          this.animation.play(this.options.sprites);
        }
      }));
    }

    super.init();
  }

  #applyDensity(gap: BackgroundFlowGap) {
    const density = this.game.settings.get("backgroundDensity") ?? 1;
    const spread = (value: number) => value > 0 ? value / density : value;

    this.options.gap = typeof gap === "number" ? spread(gap) : [spread(gap[0]), spread(gap[1])];
  }
}
