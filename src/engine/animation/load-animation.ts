import { isInRange } from "#utils/validators";

import { AnimationDefinition, type RawAnimation } from "#lib/animation-definition";

import { loadSound } from "#engine/audio";
import { LoadedAnimation } from "#engine/animation/loaded-animation";
import { loadSprite } from "#engine/animation/load-sprite";

import type { AnimationClips, AnimationSounds, Import, LoadAnimationOptions } from "#engine/animation/types";

export async function loadAnimation<S extends string = never, C extends string = never>(
  sprite: Import<string>,
  opts: LoadAnimationOptions<S, C>
): Promise<LoadedAnimation<AnimationSounds<S>> & { readonly clips: AnimationClips<S, C> }> {
  const [spriteUrl, animationOpts] = await Promise.all([resolve(sprite), resolve<RawAnimation>(opts.animation)]);

  const animation = AnimationDefinition.fromRaw(animationOpts.default);

  const [image, sounds] = await Promise.all([
    loadSprite(spriteUrl.default, opts.sprite),

    Promise.all(Object.entries(animation.params.sounds ?? {})
      .map(async ([name, definition]) => {
        const volume = definition.volume ?? 1;

        if (!isInRange(volume, 0, 1)) {
          throw new RangeError(`Sound "${name}" volume must be between 0 and 1`);
        }

        return [name, await loadSound(definition.url, {
          loop: definition.loop ?? false,
          volume,
          ...(definition.effects == null ? {} : { effects: definition.effects })
        })];
      }))
  ]);

  const bank = Object.fromEntries(sounds) as AnimationSounds<S>;
  const loaded = new LoadedAnimation<AnimationSounds<S>>(image, animation, bank);
  const clips = Object.fromEntries(Array.from(animation.clips(), ([name, definition]) => {
    const clip = new LoadedAnimation<AnimationSounds<S>>(image, definition, bank);
    clip.name = name;
    return [name, clip];
  })) as AnimationClips<S, C>;

  return Object.assign(loaded, { clips });

  async function resolve<T>(value: Import<T>): Promise<{ default: T }> {
    const v = await value;

    if (v == null || typeof v != "object" || !("default" in v)) {
      return { default: v };
    }

    return v;
  }
}
