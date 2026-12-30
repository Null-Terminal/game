import type { AnimationEventHooks, AnimationPlayHooks } from "#lib/animation-definition/types/registries";

export interface AnimationHooks {
  play?: Partial<AnimationPlayHooks>;
  stop?: Partial<AnimationEventHooks>;
  frames?: Record<string, Partial<AnimationEventHooks>>;
}

export interface RawAnimationHooks {
  play?: Record<string, unknown>;
  stop?: Record<string, unknown>;
  frames?: Record<string, Record<string, unknown>>;
}
