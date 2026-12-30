import { asphaltRoad } from "#game/terrain/road-object/presets";

const { asphalt } = asphaltRoad;
const [, , , surfaceY] = asphalt.show.getCollisionBounds(asphalt.bbox);
const centerX = 1640;
const shaftWidth = 120;
const walkwayY = -1080;

export const sewerConfig = {
  music: {
    url: "/sounds/music-sewer.mp3",
    volume: 0.26,
    effects: { fadeIn: { durationMs: 350 }, fadeOut: { durationMs: 250 } }
  },

  hatch: {
    left: centerX - shaftWidth / 2,
    right: centerX + shaftWidth / 2,
    centerX,
    surfaceY,
    hintGap: 68,
    foregroundClearance: 140
  },

  shaft: {
    wallThickness: 24,
    pipeOverlap: 27,
    spawnDepth: 158,
    exitHeight: 36,
    interaction: { left: 55, right: 45, bottom: 1, top: 75 }
  },

  soil: { topY: surfaceY, bottomY: -Infinity, opacity: 0.65 },

  tunnel: {
    left: 1460,
    right: 6500,
    walkwayY,
    floorY: walkwayY - 18,
    ceilingY: -768,
    floorThickness: 46,
    ceilingThickness: 36,
    wallPadding: 40
  },

  camera: { belowFloor: 166, bottomMargin: 160 },

  water: {
    speed: 32,
    tileScale: 1.4,
    bubbles: {
      seed: 2027,
      spacing: 104,
      inset: 14,
      offset: 0.65,
      pauseMs: { min: 560, max: 1510 },
      scale: { min: 0.65, max: 1.05 }
    }
  },

  decorations: { treeInset: 30, greetingOffsetX: 24, greetingOffsetY: 92, greetingOpacity: 0.95 }
};
