import { MovementState } from "#game/characters/person-object/motion/types";

export const groundStates: readonly MovementState[] = [
  MovementState.Grounded,
  MovementState.Idle,
  MovementState.Running,
  MovementState.SprintWarmup,
  MovementState.Sprinting,
  MovementState.Sneaking,
  MovementState.Braking,
  MovementState.Landing,
  MovementState.TakingOff
];

export const airStates: readonly MovementState[] = [
  MovementState.Airborne,
  MovementState.AirborneIdle,
  MovementState.Jumping,
  MovementState.Flying
];
