import type { Step, MotionRegistry } from "#engine/motion";

import type { PersonObject } from "#game/characters/person-object";
import type { GroundContactContext, StepContext } from "#game/characters/person-object/motion/context";

export enum MovementState {
  Grounded,
  Airborne,
  Idle,
  Running,
  SprintWarmup,
  Sprinting,
  Sneaking,
  Braking,
  Landing,
  Jumping,
  TakingOff,
  Flying,
  AirborneIdle,
  Climbing
}

export enum MovementPose {
  Idle,
  Running,
  Sneaking,
  SprintWarmup,
  Sprinting,
  Braking,
  FastBraking,
  Jumping,
  BoostedJump,
  TakingOff,
  Hovering,
  FlyingForward,
  FlightEnded,
  Falling,
  FallingAfterFlight,
  SoftLanding,
  HardLanding,
  TurningToLadder,
  TurningFromLadder,
  LadderIdle,
  Climbing
}

export enum LandingKind {
  Soft,
  Hard
}

export enum BrakingKind {
  Normal,
  Fast
}

export enum ThrustMode {
  Ground,
  Air
}

export enum ThrustDirection {
  Vertical,
  Forward,
  Ground
}

export type HorizontalDirection = -1 | 0 | 1;

export type BeforeCommand<Result = void> = () => Step<StepContext, Result>;
export type AfterCommand = () => Step<GroundContactContext>;

export interface MotionExec {
  applyMoveDirection: BeforeCommand;
}

export interface MotionQuestions {
  speed(): number;
  pose(): MovementPose;
  poseFinished(pose: MovementPose): boolean;
}

export type MotionCommandRegistry = MotionRegistry<MotionExec>;
export type MotionQuestionRegistry = MotionRegistry<MotionQuestions>;

export interface MovementRegistration {
  readonly go: PersonObject;
  readonly stepContext: StepContext;
  readonly ask: MotionQuestionRegistry;
  readonly exec: MotionCommandRegistry;
}

export interface MovementModule {
  register(context: MovementRegistration): void;
  reset?(): void;
}

export interface ThrustEvent {
  now: number;
  direction: ThrustDirection;
}
