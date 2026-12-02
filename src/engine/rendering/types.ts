import type { RenderFrame } from "#engine/rendering/frame";
import type { WebGLCanvasContext } from "#engine/rendering/webgl/context";

export type RenderContext = FrameDrawingContext & (CanvasRenderingContext2D | WebGLCanvasContext);

export interface FrameDrawingContext {
  drawFrame(frame: RenderFrame, x: number, y: number): void;
  drawFrame(frame: RenderFrame, x: number, y: number, width: number, height: number): void;
  drawFrame(
    frame: RenderFrame,
    sx: number, sy: number, sw: number, sh: number,
    x: number, y: number, width: number, height: number
  ): void;
}

export interface RenderStrategy extends Disposable {
  readonly context: RenderContext;
  readonly textureStats?: WebGLCanvasContext["textureStats"];
  destroy(): void;
}
