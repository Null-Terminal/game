import { GameObjectRender } from "#engine/game-objects";

import type { LoadedAnimation } from "#engine/animation";
import type { BitmapRenderPayload } from "#engine/game-objects";
import type { RenderContext } from "#engine/rendering";

import { createJetpackExhaust } from "#game/characters/person-object/effects/jetpack-exhaust";
import { jetpackExhaustSettings } from "#game/characters/person-object/effects/jetpack-exhaust/defaults";
import { createJetpackSmoke } from "#game/characters/person-object/effects/jetpack-smoke";
import { jetpackSmokeSettings } from "#game/characters/person-object/effects/jetpack-smoke/defaults";
import { createMotionLines } from "#game/characters/person-object/effects/motion-lines";
import { motionLineProfiles, motionLineSettings } from "#game/characters/person-object/effects/motion-lines/defaults";

import { animationByPose } from "#game/characters/person-object/render/animations";

import type { PersonObject } from "#game/characters/person-object";
import type { MotionLineMode } from "#game/characters/person-object/effects/motion-lines/types";
import type { MovementPose, ThrustDirection } from "#game/characters/person-object/motion/types";
import type { SmokeBurst } from "#game/characters/person-object/render/types";

const motionLines = createMotionLines(motionLineSettings, motionLineProfiles);
const jetpackExhaust = createJetpackExhaust(jetpackExhaustSettings);
const jetpackSmoke = createJetpackSmoke(jetpackSmokeSettings);

export class PersonObjectRender extends GameObjectRender<PersonObject> {
  readonly #smokeBursts: SmokeBurst[] = [];

  resetMovementSpriteOffsets() {
    this.visualOffsetX = 0;
    this.visualOffsetY = 0;
  }

  playMovementPose(pose: MovementPose) {
    const animation = this.go.animations[animationByPose[pose]];
    this.go.animation.ensurePlaying(animation);
    return animation;
  }

  alignMovementSprite(animation: LoadedAnimation) {
    const { go } = this;
    const { effects: { scale }, animations: { fly, flyForward, takeoff } } = go;

    this.visualOffsetX = (go.width - animation.maxWidth * scale) / 2;

    if (animation === fly || animation === flyForward) {
      this.visualOffsetY = (animation.maxHeight - takeoff.maxHeight) * scale;
    }
  }

  emitJetpackSmoke(now: number, ignition: boolean, direction: ThrustDirection) {
    const { go } = this;

    if (!go.game.settings.get("dynamicEffects")) {
      return;
    }

    const { scale, flipX = false } = go.effects;

    this.#removeExpiredSmokeBursts(now);

    this.#smokeBursts.push({
      startedAt: now,
      worldX: go.x + go.width / 2 + (flipX ? 19 : -19) * scale,
      worldY: go.y + 77 * scale,
      scale,
      flipX,
      direction,
      ignition
    });
  }

  override clear() {
    this.#smokeBursts.length = 0;
    super.clear();
  }

  override drawBitmap(payload: BitmapRenderPayload) {
    const dynamicEffects = this.go.game.settings.get("dynamicEffects");

    if (dynamicEffects) {
      this.#drawMotionLines(payload);
      this.#drawJetpackSmoke(payload);
    }

    super.drawBitmap(payload);

    if (dynamicEffects) {
      this.#drawJetpackExhaust(payload);
    }
  }

  drawStatsHud(ctx: RenderContext) {
    const padding = 10;

    const { hp, hpMax, fuel, fuelMax } = this.go.stats;
    const lines = [
      `HP: ${hp.toFixed(0)}/${hpMax}`,
      `FUEL: ${fuel.toFixed(0)}/${fuelMax}`
    ];

    ctx.font = "16px monospace";
    ctx.fillStyle = "#00FF00";

    lines.forEach((text, index) => {
      ctx.fillText(text, this.go.canvas.width - ctx.measureText(text).width - padding, 30 + index * 20);
    });
  }

  #drawMotionLines(payload: BitmapRenderPayload) {
    const { go } = this;
    const { fall, fly, flyForward, flyEnd, flyFall, sprint } = go.animations;
    const { animation, delta } = payload;

    if (delta <= 0) {
      return;
    }

    let mode: MotionLineMode;
    let speed: number;

    switch (animation) {
      case fall:
      case flyEnd:
      case flyFall:
        mode = "fall";
        speed = (go.prevY - go.y) / delta;
        break;

      case sprint:
        mode = "sprint";
        speed = Math.abs((go.x - go.prevX) / delta);
        break;

      case fly:
        mode = "hover";
        speed = Math.abs((go.y - go.prevY) / delta);
        break;

      case flyForward:
        mode = "flight";
        speed = Math.hypot((go.x - go.prevX) / delta, (go.y - go.prevY) / delta);
        break;

      default:
        return;
    }

    const opacity = motionLines.getOpacity(speed);

    if (opacity === 0) {
      return;
    }

    const { scale, flipX = false } = go.effects;
    const { mirrorWithCharacter, trailOffset } = motionLines.profiles[mode];

    const sprite = this.getSpriteFrame(payload);
    const frame = motionLines.getFrame(mode, mirrorWithCharacter && flipX, payload.elapsed);

    const offsetX = trailOffset * (flipX ? scale : -scale);
    const x = payload.x + (sprite.width - frame.width * scale) / 2 + offsetX;
    const y = payload.toCanvasTop(payload.y) + (go.height - frame.height * scale) / 2;

    const { ctx, ctx: { globalAlpha } } = payload;

    try {
      ctx.globalAlpha = globalAlpha * opacity;
      ctx.drawFrame(frame, x, y, frame.width * scale, frame.height * scale);

    } finally {
      ctx.globalAlpha = globalAlpha;
    }
  }

  #drawJetpackSmoke(payload: BitmapRenderPayload) {
    if (this.#smokeBursts.length === 0) {
      return;
    }

    this.#removeExpiredSmokeBursts(payload.now);

    for (const burst of this.#smokeBursts) {
      const elapsed = Math.max(0, payload.now - burst.startedAt);
      const frame = jetpackSmoke.getFrame(elapsed, burst.flipX, burst.direction, burst.ignition);

      const x = burst.worldX - payload.getScrollOffsetX() - frame.width * burst.scale / 2;
      const y = payload.toCanvasTop(burst.worldY - payload.getScrollOffsetY()) + this.go.height;

      payload.ctx.drawFrame(
        frame,
        x,
        y - jetpackSmoke.originY * burst.scale,
        frame.width * burst.scale,
        frame.height * burst.scale
      );
    }
  }

  #drawJetpackExhaust(payload: BitmapRenderPayload) {
    const { go } = this;

    if (!go.isJetpackFlameVisible) {
      return;
    }

    const { animation, frameIndex } = payload;

    const anchors = animation.animation.at(frameIndex)?.anchors;
    const front = anchors?.["jetpackFront"];

    if (anchors == null || front == null) {
      return;
    }

    const { scale, flipX = false } = go.effects;

    const exhaust = jetpackExhaust.getFrame(
      anchors,
      animation.scale,
      flipX,
      payload.now,
      go.jetpackBoosted
    );

    if (exhaust == null) {
      return;
    }

    const { x, y } = this.getFrameAnchorPosition(payload, front);

    payload.ctx.drawFrame(
      exhaust,
      x - exhaust.width / 2 * scale,
      y - jetpackExhaust.originY * scale,
      exhaust.width * scale,
      exhaust.height * scale
    );
  }

  #removeExpiredSmokeBursts(now: number) {
    const bursts = this.#smokeBursts;

    let remaining = 0;

    // Удаляем истёкшие выбросы на месте, сохраняя порядок отрисовки
    for (let index = 0; index < bursts.length; index++) {
      const burst = bursts[index]!;

      if (now - burst.startedAt < jetpackSmoke.duration) {
        bursts[remaining++] = burst;
      }
    }

    bursts.length = remaining;
  }
}
