import { random } from "../hideSeek/random";
import { distance, moveWithSlide } from "./geometry";
import { canWalkSegment, findPath } from "./nav";
import type { DetectiveMode, DetectiveState, DetectiveView, EscapeEvent, EscapeSection, Patrol, Point, Stimulus } from "./types";

const RADIUS = 0.4;
const EPSILON = 1e-7;
const DEG = Math.PI / 180;
export const PATROL_TURN_RATE = 90 * DEG;
export const SUSPICIOUS_TURN_RATE = 120 * DEG;
export const INVESTIGATE_TURN_RATE = 150 * DEG;
export const SEARCH_TURN_RATE = 70 * DEG;
export const PURSUE_TURN_RATE = 270 * DEG;
const INSPECT_TURN_RATE = 45 * DEG;
const TURN_EASE_ANGLE = 10 * DEG;
const WALK_LOOK_AHEAD = 0.65;
const WALK_HEADING_DEADBAND = 4 * DEG;
const WALK_TURN_THRESHOLD = 35 * DEG;
const OBSERVATION_TIME = 2.5;
const DISTRACTION_NOTICE_TIME = 0.4;
const MIN_DISTANCE_SCALE = 0.96;
const MAX_DISTANCE_SCALE = 1.1;

const TURN_RATES: Record<DetectiveMode, number> = {
  patrol: PATROL_TURN_RATE, pause: PATROL_TURN_RATE, return: PATROL_TURN_RATE,
  suspicious: SUSPICIOUS_TURN_RATE, investigate: INVESTIGATE_TURN_RATE,
  search: SEARCH_TURN_RATE, pursue: PURSUE_TURN_RATE
};

function yawError(yaw: number, desiredYaw: number): number {
  const difference = desiredYaw - yaw;
  return Math.atan2(Math.sin(difference), Math.cos(difference));
}

function aim(self: DetectiveState, point: Point): void {
  if (distance(self, point) > EPSILON) self.desiredYaw = Math.atan2(point.x - self.x, point.z - self.z);
}

function turnTime(angle: number, rate: number): number {
  const easedAngle = Math.min(angle, TURN_EASE_ANGLE);
  return (angle - easedAngle + 2 * Math.sqrt(easedAngle * TURN_EASE_ANGLE)) / rate;
}

/** Constant speed until the final ten degrees, then ease to an exact stop. */
function turn(self: DetectiveState, dt: number, rate = TURN_RATES[self.mode]): number {
  const error = yawError(self.yaw, self.desiredYaw);
  const remainingTime = turnTime(Math.abs(error), rate) - dt;
  if (remainingTime <= EPSILON) {
    self.yaw = self.desiredYaw;
    return Math.max(0, -remainingTime);
  }
  const remainingAtRate = remainingTime * rate;
  // Invert turnTime to get the angle left after spending this tick's time.
  const remainingAngle = remainingAtRate >= 2 * TURN_EASE_ANGLE
    ? remainingAtRate - TURN_EASE_ANGLE
    : remainingAtRate ** 2 / (4 * TURN_EASE_ANGLE);
  self.yaw += error - Math.sign(error) * remainingAngle;
  return 0;
}

export function resetDetectiveTurn(self: DetectiveState): void {
  self.desiredYaw = self.yaw;
  self.turningToWalk = false;
  self.turningToNoise = false;
  self.sweepYaw = null;
  self.investigationPhase = "walk";
}

function changeMode(self: DetectiveState, mode: DetectiveMode, events: EscapeEvent[]): void {
  if (self.mode === mode) return;
  self.mode = mode;
  self.elapsed = 0;
  resetDetectiveTurn(self);
  events.push({ type: "detectiveMode", detectiveId: self.id, mode });
  if (mode === "pursue") events.push({ type: "line", detectiveId: self.id, line: "Hey! A ghost!", subtitle: "Hey! A ghost!" });
}

function target(self: DetectiveState, point: Point | null): void {
  if (!point) { self.target = null; self.path = []; return; }
  if (!self.target || distance(self.target, point) > 0.2) self.path = [];
  self.target = { x: point.x, z: point.z };
}

function pathLookAhead(self: DetectiveState): Point {
  let ahead = WALK_LOOK_AHEAD;
  let previous: Point = self;
  for (const point of self.path) {
    const gap = distance(previous, point);
    if (gap >= ahead) {
      return {
        x: previous.x + (point.x - previous.x) * ahead / gap,
        z: previous.z + (point.z - previous.z) * ahead / gap
      };
    }
    ahead -= gap;
    previous = point;
  }
  return previous;
}

/** Follow only public waypoints and evidence, with the same radius as nav. */
function approach(view: DetectiveView, speed: number, dt: number): boolean {
  const self = view.self;
  if (!self.target || distance(self, self.target) < 0.06) { self.path = []; return true; }
  if (canWalkSegment(view.section, self, self.target, RADIUS)) self.path = [{ ...self.target }];
  else if (!self.path.length) self.path = findPath(view.section, self, self.target, RADIUS) ?? [];
  const ahead = pathLookAhead(self);
  if (distance(self, ahead) > EPSILON) {
    const heading = Math.atan2(ahead.x - self.x, ahead.z - self.z);
    if (Math.abs(yawError(self.desiredYaw, heading)) >= WALK_HEADING_DEADBAND) self.desiredYaw = heading;
    self.turningToWalk ||= Math.abs(yawError(self.yaw, heading)) > WALK_TURN_THRESHOLD;
  }
  const turnTimeLeft = turn(self, dt);
  if (self.turningToWalk) {
    if (self.yaw !== self.desiredYaw) return false;
    self.turningToWalk = false;
    dt = turnTimeLeft;
  }
  let remaining = speed * dt;
  while (self.path.length && remaining > EPSILON) {
    const next = self.path[0];
    const gap = distance(self, next);
    if (gap < 0.025) { self.path.shift(); continue; }
    const amount = Math.min(gap, remaining);
    const moved = moveWithSlide(view.section, self, {
      x: (next.x - self.x) / gap * amount, z: (next.z - self.z) / gap * amount
    }, RADIUS);
    const travelled = distance(self, moved);
    self.x = moved.x; self.z = moved.z;
    remaining -= amount;
    if (distance(self, next) < 0.025) self.path.shift();
    if (travelled < EPSILON) { self.path = []; break; }
  }
  return distance(self, self.target) < 0.06;
}

function startPause(self: DetectiveState, looks: number[]): void {
  let from = self.yaw;
  let turningTime = 0;
  for (const yaw of looks) {
    turningTime += turnTime(Math.abs(yawError(from, yaw)), PATROL_TURN_RATE);
    from = yaw;
  }
  self.pauseLookIndex = 0;
  self.pauseLookHold = Math.max(0, self.pauseDuration - turningTime) / looks.length;
  self.pauseHoldRemaining = self.pauseLookHold;
  self.desiredYaw = looks[0];
}

/** Give each look an equal share of the pause time left after its turns. */
function advancePause(self: DetectiveState, looks: number[], dt: number): boolean {
  while (self.pauseLookIndex < looks.length && dt > EPSILON) {
    self.desiredYaw = looks[self.pauseLookIndex];
    dt = turn(self, dt);
    if (self.yaw !== self.desiredYaw) return false;
    if (dt + EPSILON < self.pauseHoldRemaining) {
      self.pauseHoldRemaining -= dt;
      return false;
    }
    dt -= self.pauseHoldRemaining;
    self.pauseLookIndex++;
    self.pauseHoldRemaining = self.pauseLookHold;
  }
  return self.pauseLookIndex >= looks.length;
}

function nearestPatrol(view: DetectiveView, events: EscapeEvent[]): void {
  const self = view.self;
  const loop = view.section.patrols.find((patrol) => patrol.detectiveId === self.id)!.loop;
  self.patrolIndex = loop.reduce((nearest, point, index) => distance(self, point) < distance(self, loop[nearest]) ? index : nearest, 0);
  self.distractionId = null; self.distractionPriority = -1;
  target(self, loop[self.patrolIndex]);
  changeMode(self, "return", events);
}

function arriveAtPatrol(view: DetectiveView, events: EscapeEvent[]): void {
  const self = view.self;
  const loop = view.section.patrols.find((patrol) => patrol.detectiveId === self.id)!.loop;
  const point = loop[self.patrolIndex];
  if ((point.pause ?? 0) > 0) {
    changeMode(self, "pause", events);
    self.pauseDuration = point.pause! * (0.9 + random(self) * 0.2);
    startPause(self, point.look?.length ? point.look : [self.yaw]);
    target(self, null);
  } else {
    self.patrolIndex = (self.patrolIndex + 1) % loop.length;
    target(self, loop[self.patrolIndex]);
    changeMode(self, "patrol", events);
  }
}

/** All randomness is serialized; only pause durations use it. */
export function createDetective(section: EscapeSection, patrol: Patrol, seed: number): DetectiveState {
  if (!patrol.loop.length) throw new Error("Escape patrols need at least one waypoint");
  const first = patrol.loop[0];
  const next = patrol.loop[1] ?? first;
  const yaw = first.look?.[0] ?? Math.atan2(next.x - first.x, next.z - first.z);
  const self: DetectiveState = {
    id: patrol.detectiveId, x: first.x, z: first.z,
    yaw, desiredYaw: yaw, turningToWalk: false, turningToNoise: false,
    mode: "patrol", meter: 0, elapsed: 0, rng: seed >>> 0,
    patrolIndex: 0, path: [], target: { x: first.x, z: first.z }, lastSeen: null,
    unseen: 0, pauseDuration: 0, inspectRemaining: 0,
    pauseLookIndex: 0, pauseLookHold: 0, pauseHoldRemaining: 0,
    investigationPhase: "walk", sweepYaw: null,
    distractionId: null, distractionPriority: -1, handledDistractions: [],
    checkingHide: null, stunned: 0, resumePursue: false
  };
  arriveAtPatrol({ section, self, time: 0, stimuli: [] }, []);
  return self;
}

function sweep(self: DetectiveState, dt: number, amplitude: number, rate: number): void {
  if (self.sweepYaw === null) {
    self.sweepYaw = self.yaw;
    self.desiredYaw = self.sweepYaw - amplitude;
  }
  if (self.yaw === self.desiredYaw) {
    self.desiredYaw = self.sweepYaw + (self.desiredYaw < self.sweepYaw ? amplitude : -amplitude);
  }
  turn(self, dt, rate);
}

function stepInvestigation(view: DetectiveView, dt: number, events: EscapeEvent[]): void {
  const { self, section } = view;
  if (self.checkingHide || self.distractionId === null) {
    if (approach(view, 1.9, dt) && !self.checkingHide) nearestPatrol(view, events);
    return;
  }
  switch (self.investigationPhase) {
    case "notice":
      if (self.elapsed >= DISTRACTION_NOTICE_TIME - EPSILON) self.investigationPhase = "turn";
      break;
    case "turn":
      turn(self, dt);
      if (self.yaw === self.desiredYaw) self.investigationPhase = "walk";
      break;
    case "walk":
      if (approach(view, 1.9, dt)) {
        const definition = section.distractions.find((entry) => entry.id === self.distractionId);
        const object = definition && section.obstacles.find((entry) => entry.id === definition.objectId);
        if (object) aim(self, object);
        self.investigationPhase = "face";
      }
      break;
    case "face":
      turn(self, dt);
      if (self.yaw === self.desiredYaw) self.investigationPhase = "inspect";
      break;
    case "inspect":
      if (self.inspectRemaining <= EPSILON) nearestPatrol(view, events);
      else {
        sweep(self, Math.min(dt, self.inspectRemaining), 30 * DEG, INSPECT_TURN_RATE);
        self.inspectRemaining = Math.max(0, self.inspectRemaining - dt);
      }
      break;
  }
}

/** Evidence-only state machine. This module never receives a run or ghost pose. */
export function stepDetective(view: DetectiveView, dt: number): EscapeEvent[] {
  const { self, section, stimuli } = view;
  const events: EscapeEvent[] = [];
  if (!(dt > 0) || !Number.isFinite(dt)) return events;
  if (self.desiredYaw === undefined) {
    resetDetectiveTurn(self);
    if (self.mode === "pause") {
      const point = section.patrols.find((entry) => entry.detectiveId === self.id)!.loop[self.patrolIndex];
      self.pauseDuration = Math.max(0, self.pauseDuration - self.elapsed);
      startPause(self, point.look?.length ? point.look : [self.yaw]);
    }
  }
  if (self.stunned > 0) {
    self.stunned = Math.max(0, self.stunned - dt);
    if (self.stunned <= EPSILON && self.resumePursue) {
      self.resumePursue = false; self.unseen = 0;
      target(self, self.lastSeen);
      changeMode(self, "pursue", events);
    }
    return events;
  }
  self.elapsed += dt;
  const sight = stimuli.find((stimulus): stimulus is Extract<Stimulus, { kind: "sight" }> => stimulus.kind === "sight");
  const previousMeter = self.meter;
  if (sight && sight.strength > 0) {
    const distanceScale = Math.max(MIN_DISTANCE_SCALE, Math.min(MAX_DISTANCE_SCALE, 4 / Math.max(0.01, distance(self, sight))));
    const meter = self.meter + dt * sight.strength * distanceScale / section.detection.fillTime;
    self.meter = meter >= 1 - EPSILON ? 1 : meter;
  } else self.meter = Math.max(0, self.meter - section.detection.drain * dt);
  if (Math.abs(self.meter - previousMeter) > EPSILON) events.push({ type: "detectionChanged", detectiveId: self.id, meter: self.meter });
  if (sight) {
    self.lastSeen = { x: sight.x, z: sight.z };
    self.unseen = 0;
  } else self.unseen += dt;

  if (self.meter >= 1 - EPSILON && sight) {
    self.checkingHide = null; self.distractionId = null; self.distractionPriority = -1;
    changeMode(self, "pursue", events);
  }
  if (self.mode === "pursue") {
    if (sight) target(self, sight);
    if (self.unseen >= section.detection.pursuitLoss - EPSILON) {
      target(self, self.lastSeen);
      self.inspectRemaining = section.detection.searchDuration;
      changeMode(self, "search", events);
      return events;
    } else { approach(view, 3.1, dt); return events; }
  }

  const distraction = stimuli
    .filter((stimulus): stimulus is Extract<Stimulus, { kind: "distraction" }> => stimulus.kind === "distraction")
    .filter((stimulus) => !self.handledDistractions.includes(stimulus.token ?? stimulus.id))
    .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id))[0];
  if (distraction && !self.checkingHide && (self.distractionId === null || distraction.priority > self.distractionPriority)) {
    const definition = section.distractions.find((entry) => entry.id === distraction.id);
    if (definition) {
      self.handledDistractions.push(distraction.token ?? distraction.id);
      self.distractionId = definition.id; self.distractionPriority = distraction.priority;
      if (self.mode === "investigate") resetDetectiveTurn(self);
      else changeMode(self, "investigate", events);
      self.elapsed = 0;
      self.investigationPhase = "notice";
      self.inspectRemaining = definition.duration;
      target(self, definition.response === "glance" ? null : definition.stand);
      const object = section.obstacles.find((entry) => entry.id === definition.objectId);
      aim(self, object ?? distraction);
      events.push({ type: "line", detectiveId: self.id, line: "What was that?", subtitle: "What was that?" });
    }
  }
  if (self.mode === "investigate") {
    stepInvestigation(view, dt, events);
    return events;
  }

  const noise = stimuli.find((stimulus): stimulus is Extract<Stimulus, { kind: "noise" }> => stimulus.kind === "noise");
  if (sight && sight.strength > 0 && (self.mode === "suspicious" || self.meter >= section.detection.suspiciousThreshold)) {
    changeMode(self, "suspicious", events);
    self.turningToNoise = false;
    self.turningToWalk = false;
    target(self, null);
    aim(self, sight);
    turn(self, dt);
    return events;
  }
  if (noise && self.mode !== "search") {
    const gap = distance(self, noise);
    const amount = Math.min(2, gap);
    changeMode(self, "suspicious", events);
    self.elapsed = 0;
    target(self, gap < EPSILON ? null : { x: self.x + (noise.x - self.x) / gap * amount, z: self.z + (noise.z - self.z) / gap * amount });
    self.turningToWalk = false;
    self.desiredYaw = self.yaw;
    aim(self, noise);
    self.turningToNoise = true;
  }
  if (self.mode === "suspicious") {
    if (!self.turningToNoise && !self.target && self.unseen >= OBSERVATION_TIME - EPSILON &&
      self.elapsed >= OBSERVATION_TIME - EPSILON && self.meter < section.detection.suspiciousThreshold) {
      nearestPatrol(view, events);
    } else if (self.turningToNoise) {
      turn(self, dt);
      self.turningToNoise = self.yaw !== self.desiredYaw;
    } else if (self.target) {
      if (approach(view, 1, dt) || !self.path.length) target(self, null);
    } else turn(self, dt);
    return events;
  }
  if (self.mode === "search") {
    if (self.inspectRemaining <= EPSILON) nearestPatrol(view, events);
    else if (self.sweepYaw !== null) {
      sweep(self, Math.min(dt, self.inspectRemaining), 70 * DEG, SEARCH_TURN_RATE);
      self.inspectRemaining = Math.max(0, self.inspectRemaining - dt);
    } else if (approach(view, 1.9, dt)) {
      self.sweepYaw = self.yaw;
      self.desiredYaw = self.yaw - 70 * DEG;
    }
    return events;
  }
  const patrol = section.patrols.find((entry) => entry.detectiveId === self.id)!;
  if (self.mode === "pause") {
    const point = patrol.loop[self.patrolIndex];
    if (advancePause(self, point.look?.length ? point.look : [self.yaw], dt)) {
      self.patrolIndex = (self.patrolIndex + 1) % patrol.loop.length;
      target(self, patrol.loop[self.patrolIndex]);
      changeMode(self, "patrol", events);
    }
  } else if (approach(view, patrol.speed ?? 1.5, dt)) arriveAtPatrol(view, events);
  return events;
}
