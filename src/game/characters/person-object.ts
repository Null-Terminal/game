import { cache } from "#utils/decorators/cache";

import { LoadedAnimation } from "#engine/animation";
import { CollisionStatus, PhysicsObject } from "#engine/game-objects";

import type { RenderPayload } from "#engine/game";
import type { PhysicsMoveResult } from "#engine/game-objects";

import { personAnimations } from "#game/characters/person-object/animations";
import { collisionAnimationByPose } from "#game/characters/person-object/collision";
import { defaultPersonStats } from "#game/characters/person-object/defaults";

import {
  FallMovement,
  defaultFallSettings,
  JetpackFlightMovement,
  defaultJetpackFlightSettings,
  JumpMovement,
  defaultJumpSettings,
  LadderMovement,
  defaultLadderSettings,
  RunMovement,
  defaultRunSettings,
  SneakMovement,
  defaultSneakSettings
} from "#game/characters/person-object/motion/moves";

import { MovementController } from "#game/characters/person-object/motion/controller";
import { PersonObjectRender } from "#game/characters/person-object/render";

import type { Ladder } from "#game/characters/person-object/motion/moves/ladder";
import type { MovementPose } from "#game/characters/person-object/motion/types";
import type { ProjectGame } from "#game/settings";

export class PersonObject extends PhysicsObject {
  declare game: ProjectGame;

  static override readonly animations = personAnimations;
  static override readonly stats = defaultPersonStats;

  override readonly animations = PersonObject.animations;

  @cache
  override get render(): PersonObjectRender {
    return new PersonObjectRender(this);
  }

  override get stats() {
    return super.stats as typeof PersonObject.stats;
  }

  get input() {
    return this.game.input;
  }

  get actions() {
    return this.input.held;
  }

  get jetpackBoosted() {
    return this.#movement.jetpackBoosted;
  }

  get isJetpackThrustActive() {
    return this.#movement.isJetpackThrustActive;
  }

  get isJetpackFlameVisible() {
    return this.#movement.isJetpackFlameVisible;
  }

  readonly #fall = new FallMovement(this, defaultFallSettings);
  readonly #flight = new JetpackFlightMovement(this, defaultJetpackFlightSettings);
  readonly #jump = new JumpMovement(this, defaultJumpSettings);
  readonly #ladder = new LadderMovement(this, defaultLadderSettings);

  readonly #movement = new MovementController(
    this,

    [
      this.#fall,
      this.#flight,
      this.#jump,
      this.#ladder,
      new RunMovement(this, defaultRunSettings),
      new SneakMovement(this, defaultSneakSettings)
    ]
  );

  #thrustSoundPlaying = false;

  constructor() {
    super();
    this.registerAsk({ consumeInteraction: () => this.consumeUse() });
  }

  override updateStats(patch: (stats: PersonObject["stats"]) => Partial<PersonObject["stats"]>) {
    const next = patch(this.stats);

    if (next.hp != null) {
      next.hp = Math.max(0, Math.min(this.stats.hpMax, next.hp));

      if (next.hp === 0 && this.stats.hp > 0) {
        this.game.status.finish();
      }
    }

    if (next.fuel != null) {
      next.fuel = Math.max(0, Math.min(this.stats.fuelMax, next.fuel));
    }

    super.updateStats(() => next);
  }

  init() {
    this.onDestroy(this.game.camera.bindTo(this));
    this.#movement.reset();
    this.#fall.onSpawn();
    this.#thrustSoundPlaying = false;

    this.initPhysics({
      beforeMove: this.#beforeMove,
      afterMove: this.#afterMove
    });

    const { events } = this.#movement;

    this.onDestroy(events.thrustStarted.on(({ now, direction }) => this.render.emitJetpackSmoke(now, true, direction)));
    this.onDestroy(events.thrustEnded.on(({ now, direction }) => this.render.emitJetpackSmoke(now, false, direction)));
    this.onDestroy(events.flightIgnited.on(() => this.#vibrateJetpackIgnition()));
    this.onDestroy(events.airTurned.on(() => {
      const sound = this.animations.jump.sounds["turnThrust"];

      if (sound != null) {
        this.sound.play(sound);
      }
    }));

    const subscription = this.canvas.events.ui.on(({ ctx }) => {
      this.render.drawStatsHud(ctx);
    });

    this.onDestroy(subscription);
  }

  consumeUse() {
    return this.input.consumePress("use");
  }

  grabLadder(ladder: Ladder) {
    this.#ladder.grab(ladder);
  }

  offerLadder(ladder: Ladder) {
    this.#ladder.offer(ladder);
  }

  override teleport(x: number, y: number) {
    super.teleport(x, y);
    this.stats.usingJetpack = false;
    this.#movement.reset();
    this.#syncJetpackThrustSound();
  }

  override onAnimationChange() {
    const { source } = this.animation;

    // Во время перехода сохраняем габариты персонажа
    if (this.status.suspended && this.width > 0 && source instanceof LoadedAnimation) {
      return;
    }

    super.onAnimationChange();
  }

  applyMovementPose(pose: MovementPose) {
    this.render.playMovementPose(pose);

    if (this.bbox == null) {
      const collisionAnimation = this.animations[collisionAnimationByPose[pose] ?? "stay"];
      this.width = collisionAnimation.maxWidth * this.effects.scale;
    }
  }

  #vibrateJetpackIgnition() {
    const intensity = Math.max(0, Math.min(1, this.game.settings.get("vibrationIntensity")));

    if (intensity > 0) {
      const { duration, strongMagnitude, weakMagnitude } = defaultJetpackFlightSettings.ignitionVibration;

      this.input.gamepad.playEffect("dual-rumble", {
        duration,
        strongMagnitude: strongMagnitude * intensity,
        weakMagnitude: weakMagnitude * intensity
      });
    }
  }

  #syncJetpackThrustSound() {
    const thrustActive = this.isJetpackThrustActive;
    const thrustSound = this.animations.fly.sounds.thrust;

    if (thrustSound == null || this.#thrustSoundPlaying === thrustActive) {
      return;
    }

    if (thrustActive) {
      this.sound.ensurePlaying(thrustSound);

    } else {
      this.sound.stop(thrustSound);
    }

    this.#thrustSoundPlaying = thrustActive;
  }

  #beforeMove = (payload: RenderPayload) => {
    this.#movement.beforeMove(payload);
    this.#syncJetpackThrustSound();
  };

  #afterMove = (result: PhysicsMoveResult) => {
    if (result.status & CollisionStatus.TopCollision) {
      this.#flight.interruptThrust(this.actions.has("jetpack"));
      this.#jump.clearJumpAirState();
      this.#fall.hitCeiling(result.ceilingImpactSpeed);
      this.#syncJetpackThrustSound();
    }

    this.findInteractCollisions().forEach(({ object }) => {
      object.visit(this, CollisionStatus.NoCollision, result.impactSpeed);
    });

    this.#movement.afterMove(result);
  };
}
