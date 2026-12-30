import { AnimationDefinition } from "#lib/animation-definition";

import { Camera, Game, GameSettings, RenderCanvas, World } from "#engine/game";
import { LoadedAnimation } from "#engine/animation";

import { GameInput } from "#game/input";
import { PersonObject } from "#game/characters/person-object";
import { PlatformObject, type PlatformOptions } from "#game/platforms/platform-object";
import { defaultProjectSettings } from "#game/settings";
import { scaffoldPlank } from "#game/sprites/platforms/scaffold-plank";

const { image, animation, sounds } = scaffoldPlank.intact;
const params = { ...animation.params };
delete params.collisionBounds;
const plank = new LoadedAnimation(image, AnimationDefinition.fromRaw({ params, sprites: [...animation] }), sounds);

export interface MovingPlatformScene {
  player: PersonObject;
  platform: PlatformObject;
  plank: LoadedAnimation;
  step(delta: number, now: number): void;
  destroy(): void;
}

export function sampleTransition<T extends { animation: string | undefined }>(sample: () => T): [T, T] {
  let previous = sample();
  for (let step = 0; step < 120; step++) {
    const current = sample();
    if (current.animation !== previous.animation) {
      return [previous, current];
    }
    previous = current;
  }

  throw new Error("Movement animation did not change within 120 steps");
}

export interface MovingPlatformOptions {
  platformSpeed: number;
  platformWidth?: number;
  jetpackSpeed?: number;
  playerY?: number;
  jetpack?: boolean;
}

export async function createMovingPlatformScene({
  platformSpeed,
  platformWidth = 160,
  jetpackSpeed = 350,
  playerY = 50,
  jetpack = true
}: MovingPlatformOptions): Promise<MovingPlatformScene> {
  const element = document.getElementById("game") as HTMLCanvasElement;
  const canvas = new RenderCanvas(element, { width: 640, height: 480, backend: "2d" });
  canvas.stop();

  const game = Game.camera(new Camera()).settings(new GameSettings(defaultProjectSettings))
    .input((game) => new GameInput(game)).create(canvas);

  const world = await game.loadLevel(async () => new World({ persistentObjects: [] }));

  const platformOptions: PlatformOptions = {
    bbox: [100, 230, 100 + platformWidth, 250], show: plank
  };

  const platformPointer = world.createPersistentObject(PlatformObject, platformOptions);
  const playerPointer = world.createPersistentObject(PersonObject, { x: 150, y: playerY });

  const platform = world.objects.get(...platformPointer);
  const player = world.objects.get(...playerPointer);

  if (!(platform instanceof PlatformObject) || !(player instanceof PersonObject)) {
    throw new Error("Moving platform fixture: objects were not created");
  }

  platform.movement.follow({ at: (time) => [100, 230 - platformSpeed * time] });
  player.updateStats(() => ({ jetpack: jetpackSpeed }));
  if (jetpack) {
    player.input.press("test:jetpack", "jetpack");
  } else {
    player.input.release("test:jetpack");
  }

  return {
    player,
    platform,
    plank,

    step(delta, now) {
      const ctx = canvas.context;
      const frame = { ctx, delta, now };

      canvas.events.beforeRender.emit(frame);
      canvas.events.background.emit(frame);
      canvas.events.scene.emit(frame);
      canvas.events.interact.emit(frame);
      canvas.events.main.emit(frame);
      canvas.events.overlay.emit(frame);
      canvas.events.ui.emit(frame);
      canvas.events.afterRender.emit();
    },

    destroy: () => game.destroy()
  };
}
