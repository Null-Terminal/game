import { GameObjectRender } from "#engine/game-objects";

import type { AnimationDriver } from "#engine/animation";
import type { DebugBounds, ObjectRenderPayload } from "#engine/game-objects";
import type { RenderContext } from "#engine/rendering";

import { FogTexture, type FogStrip } from "#game/background/fog-object/texture";

import type { FogObject } from "#game/background/fog-object";
import type { FogAppearanceOptions } from "#game/background/fog-object/types";

export class FogObjectRender extends GameObjectRender<FogObject> {
  get visibleBounds(): DebugBounds | null {
    return this.#visibleBounds;
  }

  #texture: FogStrip | null = null;
  #builder: FogTexture | null = null;
  #appearance: FogAppearanceOptions | null = null;
  #visibleBounds: DebugBounds | null = null;

  createDriver(appearance: FogAppearanceOptions): AnimationDriver {
    this.#builder = new FogTexture(appearance.texture);
    this.#appearance = appearance;

    return {
      draw: this.#drawFog,
      destroy: this.#clearTexture
    };
  }

  readonly #clearTexture = () => {
    this.go.canvas.releaseFrame(this.#texture?.image);
    this.#texture = null;
    this.#builder = null;
    this.#appearance = null;
    this.#visibleBounds = null;
  };

  readonly #drawFog = (frame: ObjectRenderPayload) => {
    this.#visibleBounds = null;

    if (!this.go.game.settings.get("dynamicEffects")) {
      return;
    }

    const { ctx, elapsed } = frame;
    const { width: viewWidth, height: viewHeight } = this.go.canvas;

    const stripWidth = Math.max(2048, viewWidth);
    const bandHeight = this.go.height;

    if (this.#texture?.image.width !== stripWidth || this.#texture.sourceHeight !== bandHeight) {
      this.go.canvas.releaseFrame(this.#texture?.image);
      this.#texture = this.#builder!.build(stripWidth, bandHeight);
    }

    const texture = this.#texture;
    const { opacity, speed, sway = 0, flow = false } = this.#appearance!;
    const { scrollFactor, bbox, cutout } = this.go.options;

    const factorX = scrollFactor?.[0] ?? 0.1;
    const factorY = scrollFactor?.[1] ?? scrollFactor?.[0] ?? 1;
    const cameraX = frame.getScrollOffsetX(factorX);

    const swayY = Math.sin(elapsed / 3500) * sway;
    const screenTop = Math.round(
      viewHeight - this.go.y - bandHeight + frame.getScrollOffsetY(factorY) + swayY
    );

    const textureTop = screenTop + texture.top;
    const textureBottom = textureTop + texture.image.height;

    if (textureTop >= viewHeight || textureBottom <= 0) {
      return;
    }

    const originX = Number.isFinite(this.go.x) ? this.go.x : 0;
    const scroll = Math.round(cameraX + elapsed / 1000 * speed - originX);

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, opacity * (flow ? 0.7 : 1)));

    const [minX, , maxX] = bbox;
    const left = Math.max(0, minX - cameraX);
    const right = Math.min(viewWidth, maxX - cameraX);

    if (left >= right) {
      ctx.restore();
      return;
    }

    if (Number.isFinite(minX) || Number.isFinite(maxX)) {
      ctx.beginPath();
      ctx.rect(left, 0, right - left, viewHeight);
      ctx.clip();
    }

    const drawBand = () => {
      if (flow) {
        const slowerScroll = Math.round(
          cameraX + elapsed / 1000 * speed * 0.55 + texture.image.width / 3 - originX
        );

        this.#drawRepeatedStrip(ctx, texture, slowerScroll, screenTop, viewWidth);
      }

      this.#drawRepeatedStrip(ctx, texture, scroll, screenTop, viewWidth);
    };

    const hole = cutout?.(this.go);
    if (hole == null) {
      drawBand();

    } else {
      const [minX, minY, maxX, maxY] = hole;
      const x = frame.getScrollOffsetX();
      const y = viewHeight + frame.getScrollOffsetY();
      const top = Math.max(0, textureTop);
      const bottom = Math.min(viewHeight, textureBottom);
      const holeLeft = Math.max(left, minX - x);
      const holeRight = Math.min(right, maxX - x);
      const holeTop = Math.max(top, y - maxY);
      const holeBottom = Math.min(bottom, y - minY);

      if (holeLeft >= holeRight || holeTop >= holeBottom) {
        drawBand();

      } else {
        this.#drawRegion(ctx, left, top, right, holeTop, drawBand);
        this.#drawRegion(ctx, left, holeTop, holeLeft, holeBottom, drawBand);
        this.#drawRegion(ctx, holeRight, holeTop, right, holeBottom, drawBand);
        this.#drawRegion(ctx, left, holeBottom, right, bottom, drawBand);
      }
    }
    ctx.restore();

    if (this.go.options.debug != null && this.go.debug.enabled) {
      const top = Math.max(0, textureTop);
      const bottom = Math.min(viewHeight, textureBottom);

      if (top < bottom) {
        this.#visibleBounds = { left, top, right, bottom };
      }
    }
  };

  #drawRegion(ctx: RenderContext, left: number, top: number, right: number, bottom: number, draw: () => void) {
    if (left >= right || top >= bottom) {
      return;
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, right - left, bottom - top);
    ctx.clip();
    draw();
    ctx.restore();
  }

  #drawRepeatedStrip(ctx: RenderContext, texture: FogStrip, scroll: number, y: number, width: number) {
    const { image } = texture;
    const offset = ((scroll % image.width) + image.width) % image.width;

    for (let x = -offset; x < width; x += image.width) {
      ctx.drawFrame(image, x, y + texture.top);
    }
  }
}
