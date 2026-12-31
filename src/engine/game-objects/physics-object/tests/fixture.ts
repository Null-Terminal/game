import { Camera, Game, RenderCanvas, World } from "#engine/game";
import { ColliderObject, CollisionMode, PhysicsObject } from "#engine/game-objects";
import { match, fallback, when, MotionRegistry, createMotionMachine } from "#engine/motion";

import type { PhysicsMoveResult } from "#engine/game-objects";
import type { MotionStateSteps } from "#engine/motion";
import type { BBoxTuple } from "#engine/rtree";

class Probe extends PhysicsObject {
  override init() {
    this.width = 1;
    this.height = 1;
  }
}

class FractionalProbe extends PhysicsObject {
  override init() {
    this.width = 0.2;
    this.height = 1;
  }
}

class TallProbe extends PhysicsObject {
  override init() {
    this.width = 1;
    this.height = 10;
  }
}

enum ProbeState {
  Grounded = "grounded",
  Airborne = "airborne"
}

class ControlledProbe extends Probe {
  jumpRequested = false;
  readonly steps: { state: string; result: PhysicsMoveResult }[] = [];

  override init() {
    super.init();
    const questions = new MotionRegistry<{ canJump(): boolean }>();
    questions.register({ canJump: () => this.jumpRequested });
    const commands = new MotionRegistry<{ run(): void; jump(): void }>();
    commands.register({
      run: () => { this.stats.vx = 60; },
      jump: () => {
        this.stats.onGround = false;
        this.stats.vy = 240;
        this.jumpRequested = false;
      }
    });

    const ask = questions.handlers;
    const exec = commands.handlers;
    const machine = createMotionMachine<ProbeState, void, PhysicsMoveResult>(ProbeState.Airborne, ({ to }) => {
      const onGround: MotionStateSteps<void, PhysicsMoveResult> = {
        beforeMove: match(when(ask.canJump, exec.jump), fallback(exec.run)),
        afterMove: match(when(({ lostSupport }) => lostSupport, to(ProbeState.Airborne)))
      };

      const inAir: MotionStateSteps<void, PhysicsMoveResult> = {
        beforeMove: () => {},
        afterMove: match(when(({ gainedSupport }) => gainedSupport, to(ProbeState.Grounded)))
      };

      return { states: new Map([[ProbeState.Grounded, onGround], [ProbeState.Airborne, inAir]]) };
    });

    this.initPhysics({
      beforeMove: () => machine.beforeMove(),
      afterMove: (result) => {
        machine.afterMove(result);
        this.steps.push({ state: machine.current, result: { ...result } });
      }
    });
  }
}

class Obstacle extends ColliderObject {
  visits = 0;

  makeOneWay() {
    this.registerAsk({ collisionMode: () => CollisionMode.OneWayTop });
  }

  protected override onVisit() {
    this.visits++;
  }
}

export async function createMovementScene(bounds: readonly BBoxTuple[]) {
  const element = document.getElementById("game") as HTMLCanvasElement;
  const canvas = new RenderCanvas(element, { width: 100, height: 100, backend: "2d" });
  canvas.stop();

  const game = Game.camera(new Camera()).create(canvas);
  const world = await game.loadLevel(async () => new World({ persistentObjects: World.of([]) }));
  const obstacles = bounds.map((bbox) => {
    const pointer = world.createPersistentObject(Obstacle, { bbox });
    const object = world.objects.get(...pointer);

    if (!(object instanceof Obstacle)) {
      throw new Error("Expected an obstacle in the object pool");
    }

    return object;
  });

  return {
    obstacles,
    createControlledProbe() {
      const pointer = world.createPersistentObject(ControlledProbe, { x: 1, y: 1 });
      const object = world.objects.get(...pointer);
      if (!(object instanceof ControlledProbe)) {
        throw new Error("Expected a controlled probe in the object pool");
      }

      return object;
    },

    step(delta: number, now: number) {
      canvas.events.main.emit({ ctx: canvas.context, delta, now });
    },


    createProbe(opts: Parameters<Probe["create"]>[2] = {}) {
      const pointer = world.createPersistentObject(Probe, opts);
      const object = world.objects.get(...pointer);

      if (!(object instanceof Probe)) {
        throw new Error("Expected a movable probe in the object pool");
      }

      return object;
    },

    createFractionalProbe() {
      const pointer = world.createPersistentObject(FractionalProbe, {});
      const object = world.objects.get(...pointer);

      if (!(object instanceof FractionalProbe)) {
        throw new Error("Expected a fractional probe in the object pool");
      }

      return object;
    },

    createTallProbe(opts: Parameters<TallProbe["create"]>[2] = {}) {
      const pointer = world.createPersistentObject(TallProbe, opts);
      const object = world.objects.get(...pointer);

      if (!(object instanceof TallProbe)) {
        throw new Error("Expected a tall probe in the object pool");
      }

      return object;
    },

    destroy() {
      game.destroy();
    }
  };
}

export type MovementScene = Awaited<ReturnType<typeof createMovementScene>>;
