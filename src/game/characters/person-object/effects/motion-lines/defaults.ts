import type { MotionLineProfiles, MotionLineSettings } from "#game/characters/person-object/effects/motion-lines/types";

// Размеры и позиции полос заданы в пикселях эффекта
export const motionLineSettings = {
  frameHeight: 176,
  phaseCount: 16,

  // Соседние полосы появляются в разные моменты цикла
  lanePhaseOffset: 7,
  minSpeed: 400,
  fullOpacitySpeed: 1100,
  lineColor: "#B4D2E1",
  lineWidth: 1.5,
  lineLengths: [18, 30, 23, 35, 15],
  strongLineOpacity: 0.38,
  faintLineOpacity: 0.23
} satisfies MotionLineSettings;

// phaseDuration в миллисекундах, lanePositions по X для падения и полёта, по Y для спринта
export const motionLineProfiles = {
  fall: {
    frameWidth: 170,
    phaseDuration: 14,
    lanePositions: [24, 45, 122, 147, 155],
    tilt: 0,
    trailOffset: 0,
    mirrorWithCharacter: false
  },
  sprint: {
    frameWidth: 170,
    phaseDuration: 18,
    lanePositions: [39, 61, 93, 134, 151],
    tilt: 0,
    trailOffset: 22,
    mirrorWithCharacter: true
  },
  hover: {
    frameWidth: 248,
    phaseDuration: 18,
    lanePositions: [29, 61, 189, 221],
    tilt: 0,
    trailOffset: 0,
    mirrorWithCharacter: false
  },
  flight: {
    frameWidth: 248,
    phaseDuration: 18,
    lanePositions: [24, 49, 201, 224],
    tilt: 0.48,
    trailOffset: 12,
    mirrorWithCharacter: true
  }
} satisfies MotionLineProfiles;
