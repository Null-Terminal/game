import { foldDeps } from "#utils/fold-deps";

import type { WorldObjects } from "#engine/game";

import { loadAmbientLoop } from "#game/audio/load-ambient-loop";
import { createTerminalArena } from "#game/levels/demo/arenas/terminal";
import { demoConfig } from "#game/levels/demo/config";
import { createScaffolding } from "#game/levels/demo/components/scaffolding";

const deps = {
  game: import("#engine/game"),
  objects: import("#engine/game-objects"),

  control: import("#game/interactables/control-object"),
  arenaTerminal: import("#game/levels/demo/components/arena-terminal-object"),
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

export async function createStreet(): Promise<WorldObjects> {
  const { url, volume, fadeInMs } = demoConfig.audio.streetAmbience;
  const [_, ambience, scaffolding] = await Promise.all([
    foldDeps(deps),
    loadAmbientLoop(url, { effects: { fadeIn: { durationMs: fadeInMs } } }),
    createScaffolding(0, 3)
  ]);

  const street: WorldObjects = _.World.of([
    [_.LoopingSoundObject, { sound: ambience, volume, keepArenaLoaded: false }],

    [_.ElevatorObject, {
      ..._.industrialElevator,
      x: 2830,
      y: 225,
      stops: [[0, 0], [0, 600], [0, 1200], [0, 1800], [0, 2400]],
      speed: 180
    }],

    // Вода с нефтяной плёнкой и разлив кислоты на дороге
    [_.LiquidObject, { kind: "water", bbox: [2300, 210, 2510, 285] }],
    [_.LiquidObject, { kind: "acid", bbox: [4450, 210, 4660, 285] }],

    // Бочки ведут к строительным лесам, а повреждённая доска обрушивается под игроком
    [_.PlatformObject, { show: _.barrel, x: 650, y: 233 }],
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
    }],

    // Рычаги, кнопки и терминалы вдоль улицы
    [_.ControlObject, {
      x: 550,
      y: 225,
      kind: "floorLever"
    }],

    [_.ControlObject, {
      x: 1450,
      y: 225,
      kind: "wallLever"
    }],

    [_.ControlObject, {
      x: 2500,
      y: 225,
      kind: "emergencyButton"
    }],

    [_.ControlObject, {
      x: 3300,
      y: 225,
      kind: "accessButton"
    }],

    [_.ArenaTerminalObject, {
      x: 4790,
      y: 225,
      kind: "aiTerminal",
      arenaSource: createTerminalArena
    }],

    [_.ControlObject, {
      x: 6480,
      y: 276,
      kind: "resistanceTerminal"
    }],

    [_.PickupObject, { kind: "fuel", x: 370, y: 270 }],
    [_.PickupObject, { kind: "medkit", x: 1200, y: 270 }],
    [_.PickupObject, { kind: "fuel", x: 2250, y: 270 }],
    [_.PickupObject, { kind: "medkit", x: 3650, y: 270 }],
    [_.PickupObject, { kind: "fuel", x: 5350, y: 270 }],
    [_.PickupObject, { kind: "medkit", x: 7000, y: 270 }],

    [_.BackgroundObject, { show: _.terminalStand, x: 6458, y: 225 }],

    [_.BackgroundObject, { show: _.scaffoldFrame, x: 930, y: 225 }],
    [_.BackgroundObject, { show: _.scaffoldFrame, x: 1370, y: 225 }]
  ]) as WorldObjects;

  street.push(...scaffolding.frames);

  // Шахта пересекает границу арен, поэтому остаётся вместе с лифтом
  street.push(..._.World.of([[_.BackgroundObject, {
    show: _.elevatorShaft,
    stretch: "h",
    bbox: [2815, 225, 2815 + _.elevatorShaft.maxWidth, 225 + 10 * _.elevatorShaft.maxHeight]
  }]]));

  street.push(...scaffolding.platforms);

  return street;
}
