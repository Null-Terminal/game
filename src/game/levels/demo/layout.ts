import type { WorldObjects } from "#engine/game";

import { createBackground } from "#game/levels/demo/arenas/background";
import { createStreet } from "#game/levels/demo/arenas/street";
import { createUpper } from "#game/levels/demo/arenas/upper";

export async function createDemoParts(showSeams = false) {
  const [background, street, upper] = await Promise.all([
    createBackground(showSeams),
    createStreet(),
    createUpper()
  ]);

  return { background, street, upper };
}

export async function createDemoWorld(showSeams = false): Promise<WorldObjects> {
  const { background, street, upper } = await createDemoParts(showSeams);
  return [...background, ...street, ...upper];
}
