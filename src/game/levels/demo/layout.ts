import type { WorldObjects } from "#engine/game";

import { createBackground } from "#game/levels/demo/arenas/background";
import { createStreetLayout } from "#game/levels/demo/arenas/street/layout";
import { createUpper } from "#game/levels/demo/arenas/upper";

export async function createDemoLayout() {
  const [background, street, upper] = await Promise.all([
    createBackground(),
    createStreetLayout(),
    createUpper()
  ]);

  return { background, street, upper };
}

export async function createDemoObjects(): Promise<WorldObjects> {
  const { background, street, upper } = await createDemoLayout();
  return [...background, ...street.objects, ...upper];
}
