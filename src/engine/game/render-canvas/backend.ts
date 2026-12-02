import type { RenderBackend } from "#engine/game/render-canvas/types";

export const preferredRenderBackend: RenderBackend = "webgl";

export function isRenderBackend(value: unknown): value is RenderBackend {
  return value === "2d" || value === "webgl";
}
