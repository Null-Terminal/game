import { RenderFrame } from "#engine/rendering/frame";

export abstract class AnimationFrame extends RenderFrame {
  getPatternSource(): ImageBitmap | OffscreenCanvas {
    return this.bitmap ?? this.bake();
  }
}
