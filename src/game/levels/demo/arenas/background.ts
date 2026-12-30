import { foldDeps } from "#utils/fold-deps";

import type { WorldObjects } from "#engine/game";

import { createForeground } from "#game/levels/demo/arenas/background/foreground";

const deps = {
  game: import("#engine/game"),
  objects: import("#engine/game-objects"),

  fog: import("#game/background/fog-object"),
  scenery: import("#game/background/scenery-flow-object"),
  sky: import("#game/background/sky-object"),

  distantCity: import("#game/background/presets/distant-city"),
  citySkyline: import("#game/background/presets/city-skyline"),
  farRoadsideScenery: import("#game/background/presets/far-roadside-scenery"),
  roadsideStructures: import("#game/background/presets/roadside-structures"),
  nearRoadsideScenery: import("#game/background/presets/near-roadside-scenery"),
  moundEdgeDebris: import("#game/background/presets/mound-edge-debris"),
  curbDebris: import("#game/background/presets/curb-debris"),

  roadsideGround: import("#game/sprites/terrain/roadside-ground"),
  road: import("#game/terrain/road-object")
};

const fogTexture = { density: 22, seed: 0x4e2d9a71 } as const;

export async function createBackground(): Promise<WorldObjects> {
  const [_, foreground] = await Promise.all([foldDeps(deps), createForeground()]);

  const sky = _.World.of([
    [_.SkyObject, {
      show: "sky",
      celestialScrollFactor: 0,
      ..._.duskSky,
      dusk: { ..._.duskSky.dusk, bandsOpacity: 0.45 },
      moon: { ..._.duskSky.moon, position: [0.85, 0.15], radius: 70, haloRadius: 120, haloOpacity: 0.35 },
      clouds: { ..._.duskSky.clouds, clusters: 10, density: 6, opacity: 0.75 }
    }]
  ]);

  const city = _.World.of([
    // Самая дальняя панорама города и слабая дымка перед следующим слоем
    [_.BackgroundFlowObject, {
      sprites: _.distantCity, y: 145, stretch: "w",
      scrollFactor: [0.06, 0.18], effects: { scale: 0.7 }
    }],
    [_.FogObject, {
      show: "fog", bbox: [-Infinity, 266, Infinity, 353], texture: fogTexture,
      opacity: 0.25, speed: 1, scrollFactor: [0.08, 0.18], sway: 1
    }],

    // Высокие здания и лёгкий туман перед придорожной застройкой
    [_.SceneryFlowObject, {
      sprites: _.citySkyline, x: -295, y: 135, order: "shuffle", gap: [300, 700], seed: 32,
      scrollFactor: [0.16, 0.55], effects: { scale: 0.9 }
    }],
    [_.FogObject, {
      show: "fog", bbox: [-Infinity, 259, Infinity, 346], texture: fogTexture,
      opacity: 0.3, speed: 2, scrollFactor: [0.2, 0.55], sway: 1
    }],

    // Дальние стены, постройки и отдельные объекты за насыпью
    [_.SceneryFlowObject, {
      sprites: _.roadsideStructures, y: 245, stretch: "w", order: "shuffle", gap: [100, 310], seed: 41,
      scrollFactor: [0.25, 1], effects: { scale: 0.6 }
    }],
    [_.SceneryFlowObject, {
      sprites: _.farRoadsideScenery, y: 245, gap: [700, 1400], seed: 73,
      scrollFactor: [0.25, 1], effects: { scale: 0.6 }
    }],

    // Дымка проходит перед дальними постройками и скрывается за насыпью
    [_.FogObject, {
      show: "fog", bbox: [-Infinity, 225, Infinity, 430], texture: fogTexture,
      opacity: 0.75, speed: 3, scrollFactor: [0.25, 1], sway: 2, flow: true
    }]
  ]);

  const road = _.World.of([
    // Насыпь перекрывает основания дальних объектов. Дорога и тротуар лежат перед ней.
    [_.BackgroundObject, { show: _.roadsideGround, bbox: [-Infinity, 180, Infinity, 295], scrollFactor: [0.38, 1] }],

    [_.RoadObject, _.asphaltRoad]
  ]) as WorldObjects;

  const roadside = _.World.of([
    [_.SceneryFlowObject, {
      sprites: _.nearRoadsideScenery, y: 275, order: "shuffle", gap: [175, 440], seed: 81,
      scrollFactor: [0.38, 1], effects: { scale: 0.6 }
    }],
    [_.SceneryFlowObject, {
      sprites: _.moundEdgeDebris, y: 270, gap: [160, 400], seed: 97,
      scrollFactor: [0.38, 1]
    }],
    [_.SceneryFlowObject, { sprites: _.curbDebris, y: 225, gap: [180, 360], seed: 193 }]
  ]);

  // Низкая полоса закрывает основания машин
  const fog = _.World.of([[_.FogObject, {
    show: "fog",
    bbox: [-Infinity, -100, Infinity, 200],
    texture: { ...fogTexture, wisps: true },
    overlay: true,
    opacity: 0.45,
    speed: 14,
    sway: 3,
    scrollFactor: [1, 1],
    flow: true
  }]]);

  return [...sky, ...city, ...road, ...roadside, ...foreground, ...fog];
}
