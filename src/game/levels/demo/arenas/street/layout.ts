import { foldDeps } from "#utils/fold-deps";

import type { WorldObjects } from "#engine/game";

import { loadAmbientLoop } from "#game/audio/load-ambient-loop";
import { loadShopFacade } from "#game/levels/demo/arenas/shop";
import { streetConfig } from "#game/levels/demo/arenas/street/config";
import { createScaffolding } from "#game/levels/demo/components/scaffolding";

const deps = {
  game: import("#engine/game"),
  objects: import("#engine/game-objects"),

  controls: import("#game/levels/demo/arenas/street/controls"),
  liquid: import("#game/terrain/liquid-object"),
  pickup: import("#game/interactables/pickup-object"),

  elevator: import("#game/platforms/elevator-object"),
  fallingPlatform: import("#game/platforms/falling-platform-object"),
  platform: import("#game/platforms/platform-object"),

  terminalStand: import("#game/sprites/interactables/terminal-stand"),

  barrel: import("#game/sprites/platforms/barrel"),
  elevatorShaft: import("#game/sprites/platforms/elevator/shaft"),
  hoverDisc: import("#game/sprites/platforms/hover-disc"),
  scaffoldFrame: import("#game/sprites/platforms/scaffold-frame"),
  scaffoldPlank: import("#game/sprites/platforms/scaffold-plank")
};

export async function createStreetLayout() {
  const { firstBarrelX, firstScaffoldX, elevator, groundY } = streetConfig;
  const { url, volume, fadeInMs } = streetConfig.ambience;

  const [_, ambience, scaffolding, shopFacade] = await Promise.all([
    foldDeps(deps),
    loadAmbientLoop(url, { effects: { fadeIn: { durationMs: fadeInMs } } }),
    createScaffolding(0, 3),
    deps.barrel.then(({ barrel }) => loadShopFacade(firstBarrelX - barrel.maxWidth))
  ]);

  const street = _.World.of([
    [_.LoopingSoundObject, { sound: ambience, volume, keepArenaLoaded: false }],
    [_.BackgroundObject, { name: "Магазин у дороги", ...shopFacade }],

    [_.ElevatorObject, {
      ..._.industrialElevator,
      x: elevator.x,
      y: groundY,
      stops: elevator.stops,
      speed: elevator.speed
    }]
  ]);

  const obstacles = _.World.of([
    // Вода с нефтяной плёнкой и разлив кислоты на дороге
    [_.LiquidObject, { kind: "water", bbox: [2300, 210, 2510, 285] }],
    [_.LiquidObject, { kind: "acid", bbox: [4450, 210, 4660, 285] }],

    // Бочки ведут к строительным лесам, а повреждённая доска обрушивается под игроком
    [_.PlatformObject, { show: _.barrel, x: firstBarrelX, y: 233 }],
    [_.PlatformObject, { show: _.barrel, x: 720, y: 233 }],
    [_.PlatformObject, { show: _.barrel, x: 785, y: 233 }],
    [_.PlatformObject, { show: _.barrel, x: 770, y: 307 }],

    [_.PlatformObject, { show: _.scaffoldPlank.intact, x: 886, y: 485 }],

    [_.FallingPlatformObject, {
      show: _.scaffoldPlank.intact,
      showBroken: _.scaffoldPlank.split,
      showCrushed: _.scaffoldPlank.crushed,
      fallAfterSeconds: 0.25,
      x: 1326,
      y: 485
    }],

    // Парящие платформы над дорогой
    [_.PlatformObject, {
      show: _.hoverDisc,
      x: 1750,
      y: 360,
      movement: { sine: { axis: "x", amplitude: 12, length: 120, period: 5 } }
    }],

    [_.PlatformObject, {
      show: _.hoverDisc,
      x: 2100,
      y: 435,
      movement: { sine: { axis: "x", amplitude: 15, length: 90, period: 4 } }
    }]
  ]);

  const controls = _.createStreetControls(firstScaffoldX + _.barrel.maxWidth);

  const supplies = _.World.of([
    [_.PickupObject, { kind: "fuel", x: 370, y: 270 }],
    [_.PickupObject, { kind: "medkit", x: 1200, y: 270 }],
    [_.PickupObject, { kind: "fuel", x: 2250, y: 270 }],
    [_.PickupObject, { kind: "medkit", x: 3650, y: 270 }],
    [_.PickupObject, { kind: "fuel", x: 5350, y: 270 }],
    [_.PickupObject, { kind: "medkit", x: 7000, y: 270 }]
  ]);

  const scenery = _.World.of([
    [_.BackgroundObject, { show: _.terminalStand, x: 6458, y: groundY }],

    [_.BackgroundObject, { show: _.scaffoldFrame, x: firstScaffoldX, y: groundY }],
    [_.BackgroundObject, { show: _.scaffoldFrame, x: 1370, y: groundY }]
  ]);

  // Шахта пересекает границу арен, поэтому остаётся вместе с лифтом
  const shaftX = elevator.x + elevator.shaftOffsetX;
  const shaftHeight = elevator.shaftSections * _.elevatorShaft.maxHeight;

  const shaft = _.World.of([[_.BackgroundObject, {
    show: _.elevatorShaft,
    stretch: "h",
    bbox: [shaftX, groundY, shaftX + _.elevatorShaft.maxWidth, groundY + shaftHeight]
  }]]);

  const objects: WorldObjects = [
    ...street,
    ...obstacles,
    ...controls,
    ...supplies,
    ...scenery,
    ...scaffolding.frames,
    ...shaft,
    ...scaffolding.platforms
  ];

  return { objects, shopFacade };
}
