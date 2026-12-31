import type { AnimationFrames, FrameEffects, LoadedAnimation, SpriteAnchorX, SpriteAnchorY } from "#engine/animation";
import type { DecoratedAnimation } from "#engine/animation/decorators";
import type { PatternFrame } from "#engine/animation/frame";
import type { RenderPayload } from "#engine/game";

export type AlignmentX = SpriteAnchorX;
export type AlignmentY = SpriteAnchorY;

export type ScrollFactor = [both: number] | [x: number, y: number];

export interface CanvasPosition {
  x: number;
  y: number;
}

export interface RenderListenerOptions {
  // Приостанавливает обработчик при вызове suspend(). Во время сна обработчик всегда на паузе.
  pauseOnSuspend?: boolean;
}

export type SpriteSource = LoadedAnimation | DecoratedAnimation<LoadedAnimation>;

export interface AnimatedSpriteOptions {
  anchorX?: SpriteAnchorX;
  anchorY?: SpriteAnchorY;
  effects?: Readonly<FrameEffects>;
  once?: boolean;
}

export interface ObjectRenderPayload extends RenderPayload {
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;

  // Время с начала воспроизведения в миллисекундах с учётом пауз и скорости объекта
  elapsed: number;

  // Смещение камеры с учётом коэффициента. При коэффициенте 1 округляется до целого пикселя.
  getScrollOffsetX(factor?: number): number;
  getScrollOffsetY(factor?: number): number;

  // Экранные координаты в начале кадра. Изменения x и y на них не влияют.
  getScreenX(factor?: number): number;
  getScreenY(factor?: number): number;

  // Верхняя координата изображения на холсте по его нижней экранной координате
  toCanvasTop(y: number): number;
}

export interface BitmapRenderPayload extends ObjectRenderPayload {
  animation: LoadedAnimation;
  frameIndex: number;
  decorated: boolean;
}

export interface ReusableRenderPayload extends ObjectRenderPayload {
  // Пока кадр занят, вложенная отрисовка использует отдельный экземпляр
  locked: boolean;

  getNested(): ReusableRenderPayload;
  update(frame: RenderPayload, elapsed: number, x: number, y: number): void;
}

export interface PatternFrameVariant {
  animation: LoadedAnimation;
  width: number;
  height: number;
  frames: AnimationFrames<PatternFrame>;
}
