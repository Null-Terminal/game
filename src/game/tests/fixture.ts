import { Arenas, Camera, Game, GameSettings, RenderCanvas, World, preloadArenaOnContact, toggleArena } from "#engine/game";
import { InteractObject } from "#engine/game-objects";

import { GameInput } from "#game/input";
import { defaultProjectSettings, type ProjectGame } from "#game/settings";

import { ControlObject, type ControlKind } from "#game/interactables/control-object";
import { LiquidObject, type LiquidKind } from "#game/terrain/liquid-object";
import { PersonObject } from "#game/characters/person-object";
import { PickupObject, type PickupKind } from "#game/interactables/pickup-object";
import { createTerminalArena } from "#game/levels/demo/arenas/terminal";

export interface InteractionScene {
  game: ProjectGame;
  canvas: RenderCanvas;
  player: PersonObject;
  World: typeof World;
  Arenas: typeof Arenas;
  PersonObject: typeof PersonObject;
  InteractObject: typeof InteractObject;
  preloadArenaOnContact: typeof preloadArenaOnContact;
  PickupObject: typeof PickupObject;
  ControlObject: typeof ControlObject;
  createControl(kind: ControlKind): ControlObject;
  createArenaTerminal(): ControlObject;
  createPickup(kind: PickupKind): PickupObject;
  createLiquid(kind: LiquidKind): LiquidObject;
  destroy(): void;
}

export async function createInteractionScene(): Promise<InteractionScene> {
  const element = document.getElementById("game") as HTMLCanvasElement;
  const canvas = new RenderCanvas(element, { width: 640, height: 480, backend: "2d" });
  const game = Game.camera(new Camera()).settings(new GameSettings(defaultProjectSettings))
    .input((game) => new GameInput(game)).create(canvas);

  const arenas = Arenas.declare({ base: () => ({ objects: [] }) });
  arenas.preload(arenas.refs.base);

  const world = await game.loadLevel(async () => new World({
    persistentObjects: World.of([[PersonObject, { x: 100, y: 100 }]]),
    arenas
  }));

  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });

  canvas.stop();

  const player = world.objects.get(PersonObject.kind, 0);

  if (!(player instanceof PersonObject)) {
    throw new Error("Interaction fixture: player was not created");
  }

  const toggleTerminalArena = toggleArena(createTerminalArena);

  return {
    game,
    canvas,
    player,
    World,
    Arenas,
    PersonObject,
    InteractObject,
    preloadArenaOnContact,
    PickupObject,
    ControlObject,

    createControl(kind) {
      return createObject(ControlObject, { kind, x: 400, y: 100 });
    },

    createArenaTerminal() {
      return createObject(ControlObject, {
        kind: "aiTerminal",
        x: 400,
        y: 100,
        onToggle: toggleTerminalArena
      });
    },

    createPickup(kind) {
      return createObject(PickupObject, { kind, x: 400, y: 100 });
    },

    createLiquid(kind) {
      return createObject(LiquidObject, { kind, bbox: [400, 0, 500, 40] });
    },

    destroy: () => game.destroy()
  };

  function createObject<T extends ControlObject | PickupObject | LiquidObject>(
    Class: { kind: number; new(): T },
    opts: Parameters<T["create"]>[2]
  ): T {
    const pointer = world.createPersistentObject(Class, opts);
    const object = world.objects.get(...pointer);

    if (!(object instanceof Class)) {
      throw new Error("Interaction fixture: object was not created");
    }

    return object;
  }
}
