import type { GameObject } from "#engine/game-objects/game-object";

import type * as t from "#engine/animation/hooks/types";

export type * from "#engine/animation/hooks/types";

const definitions = new Map<string, t.AnimationHookDefinition>();

export function registerAnimationHook(name: string, definition: t.AnimationHookDefinition) {
  if (definitions.has(name)) {
    throw new Error(`Animation hook "${name}" is already registered`);
  }

  definitions.set(name, definition);
}

export function resolveAnimationHooks(animation: t.HookAnimation): t.ResolvedAnimationHooks {
  const settings = animation.animation.params.hooks;

  const play = resolveHooks(animation, settings?.play, "play", (definition) => definition.play);
  const stop = resolveHooks(animation, settings?.stop, "stop", (definition) => definition.stop);

  if (settings?.frames == null) {
    return { play, stop, frames: null };
  }

  const frames = new Map<string, readonly t.AnimationEventHook[]>();
  const spriteIds = new Set(Array.from(animation.animation, ({ spriteId }) => spriteId));

  for (const [spriteId, hooks] of Object.entries(settings.frames)) {
    if (spriteId === "" || !spriteIds.has(spriteId)) {
      throw new Error(`Animation hook refers to unknown spriteId "${spriteId}"`);
    }

    frames.set(spriteId, resolveHooks(animation, hooks, "frame", (definition) => definition.frame));
  }

  return { play, stop, frames };
}

function resolveHooks<T>(
  animation: t.HookAnimation,
  settings: Record<string, unknown> | undefined,
  phase: keyof t.AnimationHookDefinition,
  select: (definition: t.AnimationHookDefinition) => t.AnimationHookFactory<T> | undefined
): T[] {
  if (settings == null) {
    return [];
  }

  for (const name of Object.keys(settings)) {
    const definition = definitions.get(name);

    if (definition == null) {
      throw new Error(`Unknown animation hook "${name}"`);
    }

    if (select(definition) == null) {
      throw new Error(`Animation hook "${name}" does not support ${phase}`);
    }
  }

  const hooks: T[] = [];

  for (const [name, definition] of definitions) {
    if (!Object.hasOwn(settings, name)) {
      continue;
    }

    hooks.push(select(definition)!(animation, settings[name]));
  }

  return hooks;
}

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
