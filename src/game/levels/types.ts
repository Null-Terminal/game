import type { RenderCanvas } from "#engine/game";

export interface LevelOptions {
  canvas: RenderCanvas;
  debug: boolean;
  showSeams: boolean;
}
