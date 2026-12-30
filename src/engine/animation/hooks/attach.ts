import type { GameObject } from "#engine/game-objects/game-object";

import type * as t from "#engine/animation/hooks/types";

export function attachAnimationHooks(hooks: readonly t.AnimationHook[], owner: GameObject): Destructor | undefined {
  if (hooks.length === 0) {
    return;
  }

  const cleanups: Destructor[] = [];

  try {
    for (const hook of hooks) {
      const cleanup = hook(owner);

      if (cleanup != null) {
        cleanups.push(cleanup);
      }
    }
  } catch (error) {
    const errors = runCleanups(cleanups);

    if (errors.length > 0) {
      throw new AggregateError(errors, "Failed to attach animation hooks", { cause: error });
    }

    throw error;
  }

  return () => {
    const errors = runCleanups(cleanups);

    if (errors.length > 0) {
      throw new AggregateError(errors, "Failed to detach animation hooks");
    }
  };
}

function runCleanups(cleanups: Destructor[]): unknown[] {
  const errors: unknown[] = [];

  for (let cleanup = cleanups.pop(); cleanup != null; cleanup = cleanups.pop()) {
    try {
      cleanup();

    } catch (error) {
      errors.push(error);
    }
  }

  return errors;
}
