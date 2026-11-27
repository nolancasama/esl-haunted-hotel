import { random } from "../hideSeek/random";
import { distance, moveWithSlide } from "./geometry";
import { canWalkSegment, findPath } from "./nav";
import type { DetectiveMode, DetectiveState, DetectiveView, EscapeEvent, EscapeSection, Patrol, Point, Stimulus } from "./types";

const RADIUS = 0.4;
const EPSILON = 1e-7;
const face = (self: DetectiveState, point: Point) => {
  if (distance(self, point) > EPSILON) self.yaw = Math.atan2(point.x - self.x, point.z - self.z);
};

function changeMode(self: DetectiveState, mode: DetectiveMode, events: EscapeEvent[]): void {
  if (self.mode === mode) return;
  self.mode = mode;
  self.elapsed = 0;
  events.push({ type: "detectiveMode", detectiveId: self.id, mode });
  if (mode === "pursue") events.push({ type: "line", detectiveId: self.id, line: "Hey! A ghost!", subtitle: "Hey! A ghost!" });
}

function target(self: DetectiveState, point: Point | null): void {
  if (!point) { self.target = null; self.path = []; return; }
  if (!self.target || distance(self.target, point) > 0.2) self.path = [];
  self.target = { x: point.x, z: point.z };
}

/** Follow only public waypoints and evidence, with the same radius as nav. */
function approach(view: DetectiveView, speed: number, dt: number): boolean {
  const self = view.self;
  if (!self.target || distance(self, self.target) < 0.06) { self.path = []; return true; }
  if (canWalkSegment(view.section, self, self.target, RADIUS)) self.path = [{ ...self.target }];
  else if (!self.path.length) self.path = findPath(view.section, self, self.target, RADIUS) ?? [];
  let remaining = speed * dt;
  while (self.path.length && remaining > EPSILON) {
    const next = self.path[0];
    const gap = distance(self, next);
    if (gap < 0.025) { self.path.shift(); continue; }
    face(self, next);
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
    self.pauseDuration = point.pause! * (0.9 + random(self) * 0.2);
    changeMode(self, "pause", events);
    if (point.look?.length) self.yaw = point.look[0];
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
  const self: DetectiveState = {
    id: patrol.detectiveId, x: first.x, z: first.z,
    yaw: first.look?.[0] ?? Math.atan2(next.x - first.x, next.z - first.z),
    mode: "patrol", meter: 0, elapsed: 0, rng: seed >>> 0,
    patrolIndex: 0, path: [], target: { x: first.x, z: first.z }, lastSeen: null,
    unseen: 0, pauseDuration: 0, inspectRemaining: 0,
    distractionId: null, distractionPriority: -1, handledDistractions: [],
    checkingHide: null, stunned: 0, resumePursue: false
  };
  arriveAtPatrol({ section, self, time: 0, stimuli: [] }, []);
  return self;
}

/** Evidence-only state machine. This module never receives a run or ghost pose. */
export function stepDetective(view: DetectiveView, dt: number): EscapeEvent[] {
  const { self, section, stimuli } = view;
  const events: EscapeEvent[] = [];
  if (!(dt > 0) || !Number.isFinite(dt)) return events;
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
    const distanceScale = Math.max(0.5, Math.min(2, 4 / Math.max(0.01, distance(self, sight))));
    self.meter = Math.min(1, self.meter + dt * sight.strength * distanceScale / section.detection.fillTime);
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
      self.inspectRemaining = definition.duration;
      target(self, definition.response === "glance" ? null : definition.stand);
      face(self, distraction);
      changeMode(self, "investigate", events);
      events.push({ type: "line", detectiveId: self.id, line: "What was that?", subtitle: "What was that?" });
    }
  }
  if (self.mode === "investigate") {
    if (approach(view, 1.9, dt) && !self.checkingHide) {
      // Arrived: look at the haunted object itself (its public position), not along the walk.
      const definition = section.distractions.find((entry) => entry.id === self.distractionId);
      const object = definition && section.obstacles.find((entry) => entry.id === definition.objectId);
      if (object) face(self, object);
      self.inspectRemaining = Math.max(0, self.inspectRemaining - dt);
      if (self.inspectRemaining <= EPSILON) nearestPatrol(view, events);
    }
    return events;
  }

  const noise = stimuli.find((stimulus): stimulus is Extract<Stimulus, { kind: "noise" }> => stimulus.kind === "noise");
  if (noise && self.mode !== "search") {
    const gap = distance(self, noise);
    const amount = Math.min(2, gap);
    target(self, gap < EPSILON ? self : { x: self.x + (noise.x - self.x) / gap * amount, z: self.z + (noise.z - self.z) / gap * amount });
    face(self, noise);
    changeMode(self, "suspicious", events);
  }
  if (sight && sight.strength > 0 && self.meter >= section.detection.suspiciousThreshold) {
    target(self, null); face(self, sight);
    changeMode(self, "suspicious", events);
  }
  if (self.mode === "suspicious") {
    if (sight) face(self, sight);
    else if (self.target) approach(view, 1, dt);
    if (!sight && self.meter < section.detection.suspiciousThreshold && self.elapsed >= 2) nearestPatrol(view, events);
    return events;
  }
  if (self.mode === "search") {
    if (approach(view, 1.9, dt)) {
      self.inspectRemaining = Math.max(0, self.inspectRemaining - dt);
      self.yaw += dt * Math.PI / 2;
      if (self.inspectRemaining <= EPSILON) nearestPatrol(view, events);
    }
    return events;
  }
  const patrol = section.patrols.find((entry) => entry.detectiveId === self.id)!;
  if (self.mode === "pause") {
    const point = patrol.loop[self.patrolIndex];
    if (point.look?.length) self.yaw = point.look[Math.min(point.look.length - 1, Math.floor(self.elapsed / self.pauseDuration * point.look.length))];
    if (self.elapsed >= self.pauseDuration - EPSILON) {
      self.patrolIndex = (self.patrolIndex + 1) % patrol.loop.length;
      target(self, patrol.loop[self.patrolIndex]);
      changeMode(self, "patrol", events);
    }
  } else if (approach(view, patrol.speed ?? 1.5, dt)) arriveAtPatrol(view, events);
  return events;
}
