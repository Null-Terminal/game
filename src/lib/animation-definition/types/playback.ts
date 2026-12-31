export type AnimationOrder = "forward" | "ping-pong" | "random";

export type FrameDurationRange = readonly [min: number, max: number];

export interface RawDefaultAnimationParameters extends Omit<Partial<DefaultAnimationParameters>, "order"> {
  order?: string;
}

export interface DefaultAnimationParameters {
  // Множители скорости воспроизведения и размера кадра
  speed: number;
  scale: number;

  // Прозрачность кадра от 0 до 1
  opacity: number;

  // Кадр, с которого анимация повторяется после завершения
  loopFrom: number;

  // Порядок воспроизведения кадров
  order: AnimationOrder;
}

export interface OptionalPlaybackParameters {
  // Фиксированное отражение спрайта. Без настройки наследуется от объекта.
  flipX?: boolean;
  flipY?: boolean;

  // Диапазон случайной длительности кадра в миллисекундах
  frameDurationRange?: readonly number[];
}
