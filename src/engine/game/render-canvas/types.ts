import type { RenderContext } from "#engine/rendering";

export type RenderBackend = "2d" | "webgl";

export interface RenderPayload {
  now: number;
  delta: number;
  ctx: RenderContext;
}

export interface RenderCanvasOptions {
  backgroundColor?: string;
  width?: number;
  height?: number;
  showFPS?: boolean;
  backend?: RenderBackend;
}
