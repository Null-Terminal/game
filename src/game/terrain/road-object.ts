import { foldDeps } from "#utils/fold-deps";

import { GameObject, BackgroundObject, ColliderObject } from "#engine/game-objects";

import type {
  BackgroundObjectDebugOptions,
  DefaultBackgroundObjectOptions,
  DefaultGameObjectOptions
} from "#engine/game-objects";

import type { BBoxTuple } from "#engine/rtree";
import type { LoadedAnimation } from "#engine/animation";

import { FogObject } from "#game/background/fog-object";

import type { FogObjectOptions } from "#game/background/fog-object";
import type { WindDebrisSceneOptions } from "#game/background/wind-debris-object";

const { WindDebrisObject, asphaltRoad } = await foldDeps({
  debris: import("#game/background/wind-debris-object"),
  presets: import("#game/terrain/road-object/presets")
});

export { asphaltRoad };

export interface RoadSurfaceOptions extends DefaultBackgroundObjectOptions {
  show: LoadedAnimation;
  bbox: BBoxTuple;
}

export interface RoadOptions extends Pick<DefaultGameObjectOptions, "name" | "stateKey"> {
  asphalt: RoadSurfaceOptions;
  sidewalk?: DefaultBackgroundObjectOptions & { bbox: BBoxTuple };
  fog?: FogObjectOptions;
  debris?: WindDebrisSceneOptions;
  debug?: BackgroundObjectDebugOptions;
}

export class RoadObject extends GameObject<RoadOptions> {
  static override readonly with = GameObject.refs<RoadOptions>()({
    asphalt: ({ asphalt }) => [BackgroundObject, asphalt],
    sidewalk: ({ sidewalk }) => sidewalk == null ? null : [BackgroundObject, sidewalk],
    fog: ({ fog }) => fog == null ? null : [FogObject, fog],
    debris: ({ debris }) => debris == null ? null : [WindDebrisObject, { ...debris, show: "wind" }],
    support: ({ asphalt }) => [ColliderObject, {
      bbox: asphalt.show.getCollisionBounds(asphalt.bbox, asphalt.effects?.scale),
      visitors: asphalt.show.visitors
    }],
  });

  init() {}

  override isFarFromViewport(distanceScreens: number) {
    return this.refs["asphalt"]?.isFarFromViewport(distanceScreens) ?? false;
  }
}
