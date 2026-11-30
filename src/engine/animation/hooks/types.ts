import type { LoadedAnimation } from "#engine/animation/loaded-animation";
import type { GameObject } from "#engine/game-objects/game-object";

export type AnimationHook = (owner: GameObject) => Destructor | void;
export type AnimationEventHook = (owner: GameObject) => void;

export type HookAnimation = Omit<LoadedAnimation, "hooks">;

export type AnimationHookFactory<T> = (animation: HookAnimation, settings: unknown) => T;

export interface AnimationHookDefinition {
  play?: AnimationHookFactory<AnimationHook>;
  stop?: AnimationHookFactory<AnimationEventHook>;
  frame?: AnimationHookFactory<AnimationEventHook>;
}

export interface ResolvedAnimationHooks {
  play: readonly AnimationHook[];
  stop: readonly AnimationEventHook[];
  frames: ReadonlyMap<string, readonly AnimationEventHook[]> | null;
}
