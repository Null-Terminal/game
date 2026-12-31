import { ThrustDirection } from "#game/characters/person-object/motion/types";

import type { JetpackSmokeSettings } from "#game/characters/person-object/effects/jetpack-smoke/types";

export const jetpackSmokeSettings = {
  frameWidth: 300,
  frameHeight: 200,

  // Длительность кадра в миллисекундах
  frameDuration: 28,
  frameCount: 24,
  originY: 35,

  // Смещение, путь и радиус заданы в пикселях. Задержка задана долей времени выброса.
  puffs: [
    { spreadX: -25, startY: 16, travelY: 51, radius: 10, startDelay: 0 },
    { spreadX: -7, startY: 5, travelY: 70, radius: 13, startDelay: 0 },
    { spreadX: 15, startY: 15, travelY: 65, radius: 12, startDelay: 0 },
    { spreadX: 34, startY: 30, travelY: 79, radius: 10, startDelay: 0.02 },
    { spreadX: -34, startY: 24, travelY: 84, radius: 11, startDelay: 0.04 },
    { spreadX: 22, startY: 38, travelY: 96, radius: 14, startDelay: 0.05 },
    { spreadX: -13, startY: 39, travelY: 93, radius: 13, startDelay: 0.06 },
    { spreadX: 5, startY: 23, travelY: 109, radius: 12, startDelay: 0.07 },
    { spreadX: -29, startY: 34, travelY: 103, radius: 10, startDelay: 0.11 },
    { spreadX: 29, startY: 18, travelY: 83, radius: 9, startDelay: 0.13 },
    { spreadX: -4, startY: 17, travelY: 61, radius: 8, startDelay: 0.16 },
    { spreadX: -43, startY: 36, travelY: 76, radius: 11, startDelay: 0.07 },
    { spreadX: 42, startY: 34, travelY: 73, radius: 12, startDelay: 0.09 },
    { spreadX: 11, startY: 31, travelY: 94, radius: 15, startDelay: 0.03 }
  ],

  angleByDirection: {
    [ThrustDirection.Vertical]: 0.12,
    [ThrustDirection.Forward]: 0.48,
    [ThrustDirection.Ground]: 0.83
  },

  gradientStops: [
    { offset: 0, color: "#93868E" },
    { offset: 0.62, color: "#665D6BE6" },
    { offset: 1, color: "#4E465C00" }
  ]
} satisfies JetpackSmokeSettings;
