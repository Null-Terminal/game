import type { HintSettings } from "#engine/game-objects/visitors/show-hint/types";

export const defaultHintSettings: Readonly<HintSettings> = {
  font: "16px monospace",
  textColor: "#FFE0A3",
  backgroundColor: "#191B1D",
  paddingX: 8,
  paddingY: 3,
  offsetX: 0,
  gap: 6
};
