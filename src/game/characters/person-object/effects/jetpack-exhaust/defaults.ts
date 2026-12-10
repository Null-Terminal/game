import type { JetpackExhaustSettings } from "#game/characters/person-object/effects/jetpack-exhaust/types";

export const jetpackExhaustSettings = {
  frameWidth: 128,
  frameHeight: 114,

  // Длительность фазы мерцания в миллисекундах
  phaseDuration: 46,
  boostedLengthMultiplier: 1.45,
  rearPhaseOffset: 2,
  originY: 4,

  // Множитель длины, ширина и цвета струи на каждой фазе мерцания
  flamePhases: [
    { lengthMultiplier: 0.96, width: 3, core: "#FFF2A1", edge: "#FF941F" },
    { lengthMultiplier: 1.16, width: 4, core: "#FFEC73", edge: "#FF7D16" },
    { lengthMultiplier: 1.38, width: 5, core: "#FFFBD7", edge: "#FF4F16" },
    { lengthMultiplier: 1.25, width: 4, core: "#FFDF63", edge: "#FF6D17" },
    { lengthMultiplier: 1.02, width: 3, core: "#FFD15C", edge: "#F85114" },
    { lengthMultiplier: 1.22, width: 4.5, core: "#FFF6AC", edge: "#FF8518" },
    { lengthMultiplier: 1.31, width: 4.5, core: "#FFFBD7", edge: "#FF6412" },
    { lengthMultiplier: 1.06, width: 3.5, core: "#FFDC6B", edge: "#FF8E1C" }
  ]
} satisfies JetpackExhaustSettings;
