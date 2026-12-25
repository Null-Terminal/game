export const demoConfig = {
  playerSpawn: { x: 100, y: 230 },
  audio: {
    // CC0: https://opengameart.org/content/emptycity-background-music
    music: {
      url: "/sounds/music-empty-city.mp3",
      volume: 0.3,
      effects: { fadeEdges: { inMs: 15, outMs: 15 } }
    },

    // CC0: https://freesound.org/people/Jeffreys2/sounds/455949/
    streetAmbience: {
      url: "/sounds/street.mp3",
      volume: 0.65,
      fadeInMs: 80
    }
  }
};
