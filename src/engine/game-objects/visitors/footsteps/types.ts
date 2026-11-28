import type { LoadedSound } from "#engine/audio";

interface FootstepsVisitorDefinition {
  priority?: number;

  landing?: {
    sound: string;
    minSpeed?: number;
  };

  step?: { sound: string };
}

declare module "#lib/animation-definition/types" {
  interface AnimationVisitors {
    footsteps?: FootstepsVisitorDefinition;
  }
}

export interface FootstepsVisitorOptions {
  // Больший приоритет выигрывает среди поверхностей со звуком нужного типа
  readonly priority: number;

  // Звук приземления и порог удара в пикселях в секунду, чтобы мелкие касания не звучали как падение
  readonly landing: { sound: LoadedSound; minSpeed: number } | undefined;

  // Звук шагов при движении
  readonly step: LoadedSound | undefined;
}

export interface Footsteps {
  step: FootstepsVisitorOptions | null;
  landing: FootstepsVisitorOptions | null;
  playing: LoadedSound | null;
}
