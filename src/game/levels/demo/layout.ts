import type { WorldObjects } from "#engine/game";

import { createBackground } from "#game/levels/demo/arenas/background";
import { createStreet } from "#game/levels/demo/arenas/street";
import { createUpper } from "#game/levels/demo/arenas/upper";

export async function createDemoLayout(showSeams = false) {
  const [background, street, upper] = await Promise.all([
    createBackground(showSeams),
    createStreet(),
    createUpper()
  ]);

  return { background, street, upper };
}

export async function createDemoObjects(showSeams = false): Promise<WorldObjects> {
  const { background, street, upper } = await createDemoLayout(showSeams);
  return [...background, ...street, ...upper];
}

export function enableDebug(objects: WorldObjects) {
  for (const [, options] of objects) {
    if (options != null) {
      options.debug = { ...options.debug, bounds: true, label: true, inspect: true };
    }
  }
}
