import type { EventChannel } from "#lib/event-emitter";

import type { Animation } from "#engine/animation";
import type { BitmapRenderPayload } from "#engine/game-objects/game-object/render";

export type Animations = Record<string, Animation>;
export type AnimationEvents<T extends Animations> = { [K in keyof T]: EventChannel<string> };

export interface AnimationTarget {
  drawBitmap(payload: BitmapRenderPayload): void;
}

export interface AnimationInstanceOptions {
  once?: boolean;
  target?: AnimationTarget;
}
