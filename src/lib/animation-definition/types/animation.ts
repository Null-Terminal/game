import type { AnimationClip, RawAnimationClip } from "#lib/animation-definition/types/clip";
import type { AnimationDecoratorSettings, RawAnimationDecorator } from "#lib/animation-definition/types/decorators";
import type { AnimationHooks, RawAnimationHooks } from "#lib/animation-definition/types/hooks";
import type {
  AnimationOrder,
  DefaultAnimationParameters,
  FrameDurationRange,
  OptionalPlaybackParameters,
  RawDefaultAnimationParameters
} from "#lib/animation-definition/types/playback";
import type { AnimationVisitors } from "#lib/animation-definition/types/registries";
import type { AnimationSound, RawAnimationSound } from "#lib/animation-definition/types/sound";
import type { SpriteDescriptor, SpriteRegion } from "#lib/animation-definition/types/sprite";

export interface Animation extends RawAnimation {
  params?: AnimationSettings | undefined;
}

export interface AnimationSettings extends RawAnimationParameters {
  order?: AnimationOrder;
  frameDurationRange?: FrameDurationRange;
  decorators?: AnimationDecoratorSettings[];
  clips?: Record<string, AnimationClip>;
  hooks?: AnimationHooks;
  visitors?: Partial<AnimationVisitors>;
  sounds?: Record<string, AnimationSound>;
}

export interface RawAnimation {
  sprites: SpriteDescriptor[];
  params?: RawAnimationParameters | undefined;
}

export interface RawAnimationParameters extends RawDefaultAnimationParameters, OptionalAnimationParameters {}

export interface AnimationParameters extends DefaultAnimationParameters, OptionalAnimationParameters {
  frameDurationRange?: FrameDurationRange;
}

export interface OptionalAnimationParameters extends OptionalPlaybackParameters {
  // Именованные последовательности из кадров общей раскадровки
  clips?: Record<string, RawAnimationClip>;
  decorators?: RawAnimationDecorator[];

  // Размер, в который вписываются кадры до применения scale
  maxWidth?: number;
  maxHeight?: number;

  // Область коллизии относительно левого верхнего угла кадра, в пикселях исходника.
  // Отступы от краёв применяются и к итоговому bbox при повторении паттерна.
  collisionBounds?: SpriteRegion;

  // Области повтора относительно левого верхнего угла кадра, в пикселях исходника
  repeat?: { width?: SpriteRegion; height?: SpriteRegion };

  // Именованные звуки, доступные объекту во время этой анимации
  sounds?: Record<string, RawAnimationSound>;

  // Настройки обработчиков контакта для этой анимации
  visitors?: Partial<AnimationVisitors> & Record<string, unknown>;

  // Настройки хуков жизненного цикла анимации
  hooks?: RawAnimationHooks;
}
