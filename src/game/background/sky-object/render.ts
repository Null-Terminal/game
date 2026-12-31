import { GameObjectRender } from "#engine/game-objects";

import type { AnimationDriver } from "#engine/animation";
import type { DebugBounds, ObjectRenderPayload } from "#engine/game-objects";
import type { RenderContext, RenderFrame } from "#engine/rendering";

import { Clouds, type CloudStrip } from "#game/background/sky-object/clouds";
import { Dusk } from "#game/background/sky-object/dusk";
import { Lightning, type LightningBounds } from "#game/background/sky-object/lightning";
import { Moon, type MoonTexture } from "#game/background/sky-object/moon";
import { Stars } from "#game/background/sky-object/stars";

import type { SkyObject } from "#game/background/sky-object";
import type { SkySceneOptions } from "#game/background/sky-object/types";

export class SkyObjectRender extends GameObjectRender<SkyObject> {
  get lightningBounds(): LightningBounds | null {
    return this.#lightningBounds;
  }

  #builtWidth = -1;
  #builtHeight = -1;

  #sky: RenderFrame | null = null;
  #stars: RenderFrame | null = null;
  #clouds: CloudStrip | null = null;

  #moon: MoonTexture | null = null;
  #scene: SkySceneOptions | null = null;
  #celestialScrollX = 0;
  #cloudScrollX = 0;

  #duskBuilder: Dusk | null = null;
  #starsBuilder: Stars | null = null;
  #cloudsBuilder: Clouds | null = null;
  #moonBuilder: Moon | null = null;
  #lightning: Lightning | null = null;
  #lightningBounds: LightningBounds | null = null;
  #effectsEnabled = true;

  getMoonBounds(): DebugBounds | null {
    const moon = this.#moon;

    if (moon == null) {
      return null;
    }

    const { width, height } = this.go.canvas;
    const left = moon.left - this.#celestialScrollX;
    const { top } = moon;

    if (left >= width || left + moon.image.width <= 0 || top >= height || top + moon.image.height <= 0) {
      return null;
    }

    return {
      left: Math.max(0, left),
      top: Math.max(0, top),
      right: Math.min(width, left + moon.image.width),
      bottom: Math.min(height, top + moon.image.height)
    };
  }

  getCloudBounds(): { bounds: DebugBounds; index: number }[] {
    const clouds = this.#clouds;
    const scene = this.#scene?.clouds;

    if (clouds?.clusters == null || scene == null) {
      return [];
    }

    const { width, height } = this.go.canvas;
    const offset = ((this.#cloudScrollX % clouds.image.width) + clouds.image.width) % clouds.image.width;
    const visible: { bounds: DebugBounds; index: number }[] = [];

    for (let stripX = -offset; stripX < width; stripX += clouds.image.width) {
      for (const [index, cluster] of clouds.clusters.entries()) {
        const left = stripX + cluster.left;
        const right = stripX + cluster.right;

        if (right <= 0 || left >= width || cluster.bottom <= 0 || cluster.top >= height) {
          continue;
        }

        visible.push({
          bounds: {
            left: Math.max(0, left),
            top: Math.max(0, cluster.top),
            right: Math.min(width, right),
            bottom: Math.min(height, cluster.bottom)
          },
          index
        });
      }
    }

    return visible;
  }

  createDriver(scene: SkySceneOptions): AnimationDriver {
    const duskBuilder = scene.dusk ? new Dusk(scene.dusk) : null;
    const starsBuilder = scene.stars ? new Stars(scene.stars) : null;
    const cloudsBuilder = scene.clouds ? new Clouds(scene.clouds) : null;
    const moonBuilder = scene.moon ? new Moon(scene.moon) : null;

    let lightning: Lightning | null = null;

    if (scene.lightning != null) {
      lightning = new Lightning(scene.lightning, (image) => this.go.canvas.releaseFrame(image));
      lightning.events.strike.on(() => {
        const thunder = scene.sounds?.thunder;

        if (thunder?.length) {
          const selected = thunder[Math.floor(Math.random() * thunder.length)]!;
          this.go.sound.play({ ...selected });
        }
      });
    }

    this.#scene = scene;
    this.#duskBuilder = duskBuilder;
    this.#starsBuilder = starsBuilder;
    this.#cloudsBuilder = cloudsBuilder;
    this.#moonBuilder = moonBuilder;
    this.#lightning = lightning;

    return {
      draw: this.#drawSky,
      destroy: this.#clearTextures
    };
  }

  readonly #clearTextures = () => {
    this.#builtWidth = -1;
    this.#builtHeight = -1;
    this.#releaseFrames();
    this.#scene = null;
    this.#duskBuilder = null;
    this.#starsBuilder = null;
    this.#cloudsBuilder = null;
    this.#moonBuilder = null;
    this.#lightning?.emitter.off();
    this.#lightning?.clear();
    this.#lightning = null;
    this.#lightningBounds = null;
    this.#effectsEnabled = true;
    this.#celestialScrollX = 0;
    this.#cloudScrollX = 0;
  };

  #releaseFrames() {
    const { canvas } = this.go;

    canvas.releaseFrame(this.#sky);
    canvas.releaseFrame(this.#stars);
    canvas.releaseFrame(this.#clouds?.image);
    canvas.releaseFrame(this.#moon?.image);

    this.#sky = null;
    this.#stars = null;
    this.#clouds = null;
    this.#moon = null;
  }

  readonly #drawSky = (frame: ObjectRenderPayload) => {
    const { ctx, elapsed } = frame;
    const { width, height } = this.go.canvas;

    const collectBounds = this.go.options.debug != null && this.go.debug.enabled;
    const effectsEnabled = this.go.game.settings.get("dynamicEffects");
    const sizeChanged = this.#builtWidth !== width || this.#builtHeight !== height;

    if (sizeChanged) {
      this.go.syncSize();
      this.#releaseFrames();

      // Широкая полоса реже повторяет звёзды и облака
      const stripWidth = Math.max(2048, width);
      this.#sky = this.#duskBuilder?.build(width, height) ?? null;
      this.#stars = this.#starsBuilder?.build(stripWidth, height) ?? null;
      this.#clouds = effectsEnabled ? this.#cloudsBuilder?.build(stripWidth, height, collectBounds) ?? null : null;
      this.#moon = this.#moonBuilder?.build(width, height) ?? null;
      if (effectsEnabled) {
        this.#lightning?.resize();
      }
      this.#builtWidth = width;
      this.#builtHeight = height;
    }

    if (this.#effectsEnabled !== effectsEnabled) {
      if (effectsEnabled) {
        if (!sizeChanged) {
          this.#clouds = this.#cloudsBuilder?.build(Math.max(2048, width), height, collectBounds) ?? null;
          this.#lightning?.resize();
        }

      } else {
        this.go.canvas.releaseFrame(this.#clouds?.image);
        this.#clouds = null;
        this.#lightning?.clear();
        this.#lightningBounds = null;
      }

      this.#effectsEnabled = effectsEnabled;
    }

    if (effectsEnabled && collectBounds && this.#clouds?.clusters == null && this.#cloudsBuilder != null) {
      this.go.canvas.releaseFrame(this.#clouds?.image);
      this.#clouds = this.#cloudsBuilder.build(Math.max(2048, width), height, true);
    }

    if (this.#sky) {
      ctx.drawFrame(this.#sky, 0, 0, width, height);
    }

    const celestialScrollX = Math.round(
      frame.getScrollOffsetX(this.go.options.celestialScrollFactor ?? 0)
    );

    this.#celestialScrollX = celestialScrollX;

    if (this.#stars) {
      this.#drawRepeatedStrip(ctx, this.#stars, celestialScrollX, width);
    }

    if (this.#moon) {
      const { image, left, top } = this.#moon;
      ctx.drawFrame(image, left - celestialScrollX, top);
    }

    if (this.#clouds && this.#scene?.clouds) {
      const cloudScrollX = Math.round(
        frame.getScrollOffsetX(0.025) + elapsed / 1000 * this.#scene.clouds.speed
      );

      this.#cloudScrollX = cloudScrollX;
      this.#drawRepeatedStrip(ctx, this.#clouds.image, cloudScrollX, width, this.#clouds.top);
    }

    this.#lightningBounds = null;

    if (effectsEnabled) {
      this.#lightningBounds = this.#lightning?.draw(ctx, elapsed, width, height, collectBounds) ?? null;
    }

    // Тёмный силуэт следует за камерой по вертикали
    const groundLine = Math.round(height - 140 + frame.getScrollOffsetY());

    if (groundLine < height) {
      ctx.fillStyle = "#111A2B";
      ctx.fillRect(0, Math.max(0, groundLine), width, height - groundLine);
    }
  };

  #drawRepeatedStrip(ctx: RenderContext, image: RenderFrame, scroll: number, width: number, y = 0) {
    // Нормализуем сдвиг в пределах ширины текстуры, включая отрицательный скролл
    const offset = ((scroll % image.width) + image.width) % image.width;

    for (let x = -offset; x < width; x += image.width) {
      ctx.drawFrame(image, x, y);
    }
  }
}
