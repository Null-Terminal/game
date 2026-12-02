import { movementSound as attachMovementSound } from "#engine/animation/hooks/movement-sound";
import { createSoundHook } from "#engine/animation/hooks/sound";

export const movementSound = { play: attachMovementSound };
export const sound = { play: createSoundHook, stop: createSoundHook, frame: createSoundHook };
