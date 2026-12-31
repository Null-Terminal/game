import { loadSound } from "#engine/audio";

import type { LoadSoundOptions } from "#engine/audio";

export function loadAmbientLoop(
  url: string,
  opts?: Partial<Pick<LoadSoundOptions, "volume" | "effects">>
) {
  return loadSound(url, {
    loop: true,
    volume: 1,
    effects: { fadeEdges: { inMs: 15, outMs: 15 } },
    ...opts
  });
}
