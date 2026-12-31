import { demoConfig } from "#game/levels/demo/config";

export const streetConfig = {
  groundY: demoConfig.groundY,
  firstBarrelX: 650,
  firstScaffoldX: 930,

  elevator: {
    x: 2830,
    stops: [[0, 0], [0, 600], [0, 1200], [0, 1800], [0, 2400]] as const,
    speed: 180,
    shaftOffsetX: -15,
    shaftSections: 10
  },

  // CC0: https://opengameart.org/content/emptycity-background-music
  music: {
    url: "/sounds/music-empty-city.mp3",
    volume: 0.3,
    effects: { fadeEdges: { inMs: 15, outMs: 15 } }
  },

  // CC0: https://freesound.org/people/Jeffreys2/sounds/455949/
  ambience: {
    url: "/sounds/street.mp3",
    volume: 0.65,
    fadeInMs: 80
  }
};
