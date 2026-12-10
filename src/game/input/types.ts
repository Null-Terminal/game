export const gameActions = ["left", "right", "jump", "jetpack", "use", "pause", "sprint", "sneak"] as const;

export type GameAction = (typeof gameActions)[number];
