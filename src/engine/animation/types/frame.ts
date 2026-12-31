import type { AnimationFrame } from "#engine/animation/frame";

export interface FrameEffects {
  opacity?: number;
  scale?: number;
  flipX?: boolean;
  flipY?: boolean;
}

export interface AnimationFrames<T extends AnimationFrame = AnimationFrame> {
  get(index: number): T;
  matches(effects: FrameEffects): boolean;
}

export type PatternAxis = "width" | "height";
export type SpriteAnchorX = "left" | "center" | "right";
export type SpriteAnchorY = "bottom" | "center" | "top";
