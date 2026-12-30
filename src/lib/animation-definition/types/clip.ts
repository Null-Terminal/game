import type { AnimationDecoratorSettings, RawAnimationDecorator } from "#lib/animation-definition/types/decorators";
import type { AnimationHooks, RawAnimationHooks } from "#lib/animation-definition/types/hooks";
import type {
  AnimationOrder,
  FrameDurationRange,
  OptionalPlaybackParameters,
  RawDefaultAnimationParameters
} from "#lib/animation-definition/types/playback";

export interface AnimationClip extends RawAnimationClip {
  order?: AnimationOrder;
  frameDurationRange?: FrameDurationRange;
  decorators?: AnimationDecoratorSettings[];
  hooks?: AnimationHooks;
}

export interface RawAnimationClip extends RawDefaultAnimationParameters, OptionalPlaybackParameters {
  // Границы включаются.
  // При from > to кадры идут в обратном порядке.
  from: number;
  to: number;

  hooks?: RawAnimationHooks;
  decorators?: RawAnimationDecorator[];
}
