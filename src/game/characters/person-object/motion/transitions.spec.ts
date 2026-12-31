import { expect, it, vi } from "vitest";

import { EventEmitter, handler } from "#lib/event-emitter";

import { command } from "#engine/motion";

import { createMovementMachine } from "#game/characters/person-object/motion/transitions";
import { MovementState, BrakingKind, LandingKind, MovementPose, ThrustDirection } from "#game/characters/person-object/motion/types";

import type { MotionExec, ThrustEvent, MotionQuestions } from "#game/characters/person-object/motion/types";
import type { GroundContactContext, StepContext } from "#game/characters/person-object/motion/context";

function createFrame(questions: Partial<MotionQuestions> = {}): StepContext {
  const ask: MotionQuestions = {
    needsFlightWarmup: () => false,
    canApplyFlightThrust: () => false,
    isFlightBoosted: () => false,
    canJump: () => false,
    isLandingActive: () => false,
    isOnLadder: () => false,
    isHardLandingActive: () => false,
    canSneak: () => false,
    sneakSpeed: () => 135,
    canSprint: () => false,
    sprintReady: () => false,
    canKeepSprint: () => false,
    hasSprintAirSpeed: () => false,
    speed: () => 300,
    isFlightThrustActive: () => false,
    canAffordJumpBoost: () => false,
    jumpBoostWindowOpen: () => false,
    hasJumpAirMotion: () => false,
    isJumpThrustActive: () => false,
    isAirTurnFlameVisible: () => false,
    shouldSlideOnLanding: () => false,
    isHoldingFlightPose: () => false,
    isHardFall: () => false,
    isDescending: () => false,
    pose: () => MovementPose.Idle,
    poseFinished: () => false,
    ...questions
  };

  return {
    delta: 1 / 60,
    now: 0,
    prevSpeed: 0,
    prevState: null,
    resumedRunAfterSneak: false,
    sprintHeld: false,
    jumpPressed: false,
    direction: 0,
    hasSupport: true,
    wantsFlight: false,
    prevThrustMode: null,
    brakingStep: null,
    ask
  };
}

function createMachine(stepContext?: StepContext) {
  const noop = command(() => {});
  const jump = vi.fn<(whileRunning: boolean) => void>();
  const exec = {
    prepareLadderStep: noop,
    moveOnLadder: command(() => null),
    prepareJumpStep: noop,
    jump: (whileRunning: boolean) => () => jump(whileRunning),
    jumpFromSprint: command(vi.fn()),
    boostJump: command(vi.fn()),
    openJumpBoostWindow: command(vi.fn()),
    boostAfterJump: command(vi.fn()),
    clearJumpAirState: noop,
    applyJumpAirMotion: noop,
    updateJumpThrust: noop,
    trackAirTurns: noop,
    updateAirTurn: command(() => false),
    applyFlightThrust: command(vi.fn((): ThrustDirection.Vertical => ThrustDirection.Vertical)),
    stopFlightThrust: command(() => ({ showFlightEnd: false })),
    clearFlightPoseHold: noop,
    updateFlightPoseHold: noop,
    applyMoveDirection: noop,
    resetSprint: noop,
    warmUpSprint: noop,
    sprint: noop,
    startSprintReleaseDelay: noop,
    resetSprintWarmup: noop,
    prepareBrakingStep: noop,
    applyBrakingStep: command(() => BrakingKind.Normal),
    accelerateOffEdge: command(() => false),
    saveSprintAirSpeed: noop,
    applySprintAirSpeed: noop,
    startLandingSlide: command(vi.fn()),
    clearSprintAirSpeed: noop,
    clearGroundState: noop,
    sneak: noop,
    resetFallPeak: noop,
    clearLandingState: command(vi.fn(() => {})),
    advanceLanding: command((context: StepContext) =>
      context.ask.isHardLandingActive() ? LandingKind.Hard : LandingKind.Soft
    ),
    resolveLanding: command(vi.fn((contact: GroundContactContext) => { contact.slide = true; })),
    updateFallTracking: command(vi.fn())
  } satisfies MotionExec;

  const showPose = vi.fn<(pose: MovementPose) => void>();
  const { events } = new EventEmitter({
    thrustStarted: handler<ThrustEvent>(),
    thrustEnded: handler<ThrustEvent>(),
    flightIgnited: handler<void>(),
    airTurned: handler<void>()
  });

  const machine = createMovementMachine(exec, events, showPose, (state, thrustMode) => {
    if (stepContext != null) {
      stepContext.prevState = state;
      stepContext.prevThrustMode = thrustMode;
    }
  });

  return { machine, exec, jump, showPose, events };
}

it("keeps the idle pose without checking gaits and starts moving on the first input", () => {
  const canSneak = vi.fn(() => false);
  const canSprint = vi.fn(() => false);
  let speed = 0;
  const frame = createFrame({ speed: () => speed, canSneak, canSprint });
  const { machine, showPose } = createMachine(frame);

  machine.beforeMove(frame);
  expect(machine.current).toBe(MovementState.Idle);
  expect(showPose).toHaveBeenLastCalledWith(MovementPose.Idle);
  expect(canSneak).not.toHaveBeenCalled();
  expect(canSprint).not.toHaveBeenCalled();

  speed = 300;
  frame.direction = 1;
  machine.beforeMove(frame);
  expect(machine.current).toBe(MovementState.Running);
  expect(showPose).toHaveBeenLastCalledWith(MovementPose.Running);
});

it("honors a buffered jump from idle without a new key press", () => {
  const { machine, jump, showPose } = createMachine();
  const pose = () => showPose.mock.lastCall?.[0] ?? MovementPose.Idle;
  const frame = createFrame({ speed: () => 0, canJump: () => true, pose });

  machine.beforeMove(frame);
  expect(machine.current).toBe(MovementState.Jumping);
  expect(jump).toHaveBeenCalledWith(false);
});

it("runs the first applicable transition and continues the resulting movement", () => {
  const { machine, exec, jump, showPose } = createMachine();

  expect(jump).not.toHaveBeenCalled();
  machine.beforeMove({ ...createFrame({ needsFlightWarmup: () => true }), wantsFlight: true });
  expect(machine.current).toBe(MovementState.TakingOff);
  expect(showPose).toHaveBeenLastCalledWith(MovementPose.TakingOff);

  const pose = () => showPose.mock.lastCall?.[0] ?? MovementPose.Idle;
  machine.beforeMove({ ...createFrame({ needsFlightWarmup: () => true, canJump: () => true, pose }), wantsFlight: true });
  expect(machine.current).toBe(MovementState.Jumping);
  expect(jump).toHaveBeenCalledOnce();
  expect(showPose).toHaveBeenCalledWith(MovementPose.Jumping);

  const lateBoost = {
    ...createFrame({ canAffordJumpBoost: () => true, jumpBoostWindowOpen: () => true, pose }),
    hasSupport: false,
    sprintHeld: true
  };

  machine.beforeMove(lateBoost);
  expect(machine.current).toBe(MovementState.Jumping);
  expect(exec.boostAfterJump()).toHaveBeenCalledOnce();

  const flyingNow = () => pose() === MovementPose.Hovering;
  machine.beforeMove({ ...lateBoost, ask: { ...lateBoost.ask, isFlightThrustActive: flyingNow }, wantsFlight: true });
  expect(machine.current).toBe(MovementState.Flying);
  expect(exec.applyFlightThrust()).toHaveBeenCalledOnce();
  expect(exec.boostAfterJump()).toHaveBeenCalledOnce();
});

it.each([
  { prevState: MovementState.Sprinting, fuel: true, launch: "boostJump" },
  { prevState: MovementState.Sprinting, fuel: false, launch: "jumpFromSprint" },
  { prevState: MovementState.AirborneIdle, fuel: true, launch: "boostJump" },
  { prevState: MovementState.Airborne, fuel: true, launch: "jump" },
  { prevState: MovementState.Braking, fuel: true, launch: "boostJump" },
  { prevState: MovementState.Braking, fuel: false, launch: "jump" }
] as const)("selects $launch from movement state $prevState with fuel=$fuel", ({ prevState, fuel, launch }) => {
  const { machine, exec, jump, showPose } = createMachine();
  const pose = () => showPose.mock.lastCall?.[0] ?? MovementPose.Idle;
  const frame = createFrame({ canJump: () => true, canAffordJumpBoost: () => fuel, pose });
  machine.beforeMove({ ...frame, prevState, sprintHeld: true });

  expect(machine.current).toBe(MovementState.Jumping);
  expect(jump).toHaveBeenCalledTimes(launch === "jump" ? 1 : 0);
  expect(exec.boostJump()).toHaveBeenCalledTimes(launch === "boostJump" ? 1 : 0);
  expect(exec.jumpFromSprint()).toHaveBeenCalledTimes(launch === "jumpFromSprint" ? 1 : 0);
});

it("opens the late boost window when jumping out of braking", () => {
  const { machine, exec, showPose } = createMachine();
  const pose = () => showPose.mock.lastCall?.[0] ?? MovementPose.Idle;
  const frame = createFrame({ canJump: () => true, pose });

  machine.beforeMove({ ...frame, prevState: MovementState.Braking, sprintHeld: false });

  expect(machine.current).toBe(MovementState.Jumping);
  expect(exec.openJumpBoostWindow()).toHaveBeenCalledOnce();
});

it("allows a buffered jump only after hard landing recovery", () => {
  const { machine, exec, jump, showPose } = createMachine();
  let recovering = true;
  let finished = false;
  vi.mocked(exec.clearLandingState()).mockImplementation(() => { recovering = false; });
  const frame = createFrame({
    canJump: () => true,
    poseFinished: (pose) => finished && pose === MovementPose.HardLanding,
    isLandingActive: () => recovering,
    isHardLandingActive: () => recovering,
    pose: () => showPose.mock.lastCall?.[0] ?? MovementPose.Idle
  });

  machine.beforeMove(frame);
  expect(machine.current).toBe(MovementState.Landing);
  expect(showPose).toHaveBeenLastCalledWith(MovementPose.HardLanding);
  expect(jump).not.toHaveBeenCalled();

  finished = true;
  machine.beforeMove(frame);
  expect(machine.current).toBe(MovementState.Jumping);
  expect(jump).toHaveBeenCalledOnce();
});

it("does not apply late thrust after the jump boost window closes", () => {
  const { machine, exec } = createMachine();
  const frame = createFrame({ canAffordJumpBoost: () => true, jumpBoostWindowOpen: () => false });
  machine.beforeMove({ ...frame, hasSupport: false, sprintHeld: true });

  expect(exec.boostAfterJump()).not.toHaveBeenCalled();
});

it("resolves support and landing slides after physics", () => {
  const { machine, exec } = createMachine();
  machine.beforeMove(createFrame());
  expect(machine.current).toBe(MovementState.Running);

  machine.afterMove({ hasSupport: false, justLanded: false, impactSpeed: undefined, canSlide: false, slide: false });
  expect(machine.current).toBe(MovementState.Airborne);
  expect(exec.updateFallTracking()).toHaveBeenCalledOnce();

  machine.afterMove({ hasSupport: true, justLanded: true, impactSpeed: 200, canSlide: true, slide: false });
  expect(machine.current).toBe(MovementState.Braking);
  expect(exec.resolveLanding()).toHaveBeenCalledOnce();
  expect(exec.startLandingSlide()).toHaveBeenCalledOnce();

  machine.afterMove({ hasSupport: true, justLanded: false, impactSpeed: undefined, canSlide: false, slide: false });
  expect(exec.resolveLanding()).toHaveBeenCalledOnce();
});

it("emits one burst per thrust edge and uses the previous speed on cutoff", () => {
  let thrust = false;
  let speed = 0;
  const frame = createFrame({ isJumpThrustActive: () => thrust, speed: () => speed });
  const { machine, events } = createMachine(frame);
  const started = vi.fn();
  const ended = vi.fn();
  events.thrustStarted.on(started);
  events.thrustEnded.on(ended);

  machine.beforeMove(frame);

  thrust = true;
  frame.now = 10;
  machine.beforeMove(frame);

  speed = 300;
  frame.now = 20;
  machine.beforeMove(frame);

  thrust = false;
  speed = 0;
  frame.now = 30;
  frame.prevSpeed = 300;
  machine.beforeMove(frame);

  frame.now = 40;
  frame.prevSpeed = 0;
  machine.beforeMove(frame);

  expect(started.mock.calls).toEqual([[{ now: 10, direction: ThrustDirection.Vertical }]]);
  expect(ended.mock.calls).toEqual([[{ now: 30, direction: ThrustDirection.Forward }]]);
});

it("keeps a single effect active when thrust switches between flight and sprint", () => {
  let thrust = true;
  let sprint = false;
  const frame = createFrame({ isJumpThrustActive: () => thrust, canSprint: () => sprint, sprintReady: () => sprint });
  const { machine, events } = createMachine(frame);
  const started = vi.fn();
  const ended = vi.fn();
  events.thrustStarted.on(started);
  events.thrustEnded.on(ended);

  frame.now = 10;
  machine.beforeMove(frame);

  thrust = false;
  sprint = true;
  frame.now = 20;
  machine.beforeMove(frame);

  sprint = false;
  frame.now = 30;
  frame.prevSpeed = 720;
  machine.beforeMove(frame);

  expect(started.mock.calls).toEqual([[{ now: 10, direction: ThrustDirection.Forward }]]);
  expect(ended.mock.calls).toEqual([[{ now: 30, direction: ThrustDirection.Ground }]]);
});
