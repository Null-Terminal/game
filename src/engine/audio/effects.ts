import type { SoundEffects } from "#lib/animation-definition";

import type { LoadedSoundEffects, SoundEffect, SoundEffectFactory } from "#engine/audio/effects/types";

export type * from "#engine/audio/effects/types";

const factories = new Map<string, SoundEffectFactory>();

export function registerSoundEffect(name: string, factory: SoundEffectFactory) {
  if (factories.has(name)) {
    throw new Error(`Sound effect "${name}" is already registered`);
  }

  factories.set(name, factory);
}

export function resolveSoundEffects(settings: SoundEffects): LoadedSoundEffects {
  const effects: SoundEffect[] = [];

  for (const [name, options] of Object.entries(settings)) {
    const factory = factories.get(name);

    if (factory == null) {
      throw new Error(`Unknown sound effect "${name}"`);
    }

    effects.push(factory(options));
  }

  return effects;
}
