import { Camera, Game, GameSettings, RenderCanvas, World } from "#engine/game";
import { BackgroundObject, ColliderObject } from "#engine/game-objects";

import type { GameSleepOptions } from "#engine/game/sleep/types";

class Probe extends ColliderObject {
  renderTicks = 0;

  override init() {
    this.motion.toKinematic();
    this.animation.play(() => ({ draw: () => this.renderTicks++ }));
  }
}

export async function createSleepScene(opts: Pick<GameSleepOptions, "wakeBatchSize"> = {}) {
  const element = document.getElementById("game") as HTMLCanvasElement;
  const canvas = new RenderCanvas(element, { width: 100, height: 100, backend: "2d" });
  const settings = new GameSettings({
    sleep: { distanceScreens: 2 }
  });

  const game = Game.camera(new Camera()).settings(settings).create(canvas, {
    sleep: { wakeDistanceFactor: 0.5, ...opts }
  });

  const world = await game.loadLevel(async () => new World({ persistentObjects: [] }));
  canvas.stop();

  const insert = world.statics.insert.bind(world.statics);
  let initialStaticInsertions = 0;

  world.statics.insert = (...args) => {
    initialStaticInsertions++;
    return insert(...args);
  };

  const probe = world.objects.get(...world.createPersistentObject(Probe, {
    bbox: [350, 0, 360, 10],
    movement: { path: [[390, 0]], speed: 20 }
  })) as Probe;

  world.statics.insert = insert;

  return {
    game,
    canvas,
    world,
    probe,

    createProbe(x: number) {
      const pointer = world.createPersistentObject(Probe, { bbox: [x, 0, x + 10, 10] });
      return world.objects.get(...pointer) as Probe;
    },

    initialStaticInsertions,

    createBackground: (opts: Parameters<BackgroundObject["create"]>[2]) => {
      const background = world.objects.get(...world.createPersistentObject(BackgroundObject, opts));

      if (!(background instanceof BackgroundObject)) {
        throw new Error("Sleep fixture: background was not created");
      }

      return background;
    },

    destroy: () => {
      game.destroy();
    }
  };
}
