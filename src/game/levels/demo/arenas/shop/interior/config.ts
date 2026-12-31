export const shopInteriorConfig = {
  backgroundColor: "#090A0B",

  loot: [
    { kind: "fuel", anchor: "fuelByCrate" },
    { kind: "medkit", anchor: "medkitByShelf" },
    { kind: "fuel", anchor: "fuelByCounter" },
    { kind: "medkit", anchor: "medkitByWall" }
  ] as const,

  music: {
    url: "/sounds/music-abandoned-shop.mp3",
    volume: 0.26,
    volumeFade: 0.25
  }
};
