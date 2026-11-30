import type { AnimationPlayback, BitmapFrames } from "#engine/animation";
import type { FlowLayout } from "#engine/game-objects/background-flow-object/layout";
import type { BackgroundFlowDirection } from "#engine/game-objects/background-flow-object/types";

interface FlowSpriteFrames {
  variants: (BitmapFrames | undefined)[];
  scale: number;
  opacity: number | undefined;
  flipX: boolean | undefined;
  flipY: boolean | undefined;
}

export interface BackgroundFlowRenderState {
  layout: FlowLayout;
  playbacks: AnimationPlayback[];
  direction: BackgroundFlowDirection;
  maxSize: number;
  spriteFrames?: FlowSpriteFrames;
}
