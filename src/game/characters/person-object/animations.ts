import { takeoff, fly, flyForward, flyEnd, flyFall } from "#game/sprites/character/fly";
import { jump, fall, land, down } from "#game/sprites/character/jump";
import { run, sneak, sprintStart, sprint, stop, fastStop } from "#game/sprites/character/run";
import { stay } from "#game/sprites/character/stay";
import { ladderIdle, climbLadder } from "#game/sprites/character/ladder";
import { turnBack, turnSideways } from "#game/sprites/character/door";

export const personAnimations = {
  stay, run, sneak, sprintStart, sprint, stop, fastStop,
  jump, fall, land, down,
  takeoff, fly, flyForward, flyEnd, flyFall,
  turnBack, turnSideways, ladderIdle, climbLadder
};
