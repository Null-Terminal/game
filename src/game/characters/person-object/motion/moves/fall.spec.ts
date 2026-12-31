import { expect, it } from "vitest";

import { defaultFallSettings, FallMovement } from "#game/characters/person-object/motion/moves/fall";

import type { FallActor } from "#game/characters/person-object/motion/moves/fall/types";

it("protects the first landing after each spawn and preserves fall damage across movement resets", () => {
  const actor = {
    y: 0,
    stats: { hp: 100, vx: 0 },
    updateStats(patch) {
      Object.assign(this.stats, patch(this.stats));
    }
  } satisfies FallActor;

  const fall = new FallMovement(actor, defaultFallSettings);

  function landAfterReset() {
    actor.y = defaultFallSettings.safeHeight + 100;
    fall.reset();
    actor.y = 0;
    fall.resolveLanding(900, false);
  }

  fall.onSpawn();
  landAfterReset();
  expect(actor.stats.hp).toBe(100);

  landAfterReset();
  const remainingHp = 100 - 100 * defaultFallSettings.damagePerUnit;
  expect(actor.stats.hp).toBe(remainingHp);

  fall.onSpawn();
  landAfterReset();
  expect(actor.stats.hp).toBe(remainingHp);
});
