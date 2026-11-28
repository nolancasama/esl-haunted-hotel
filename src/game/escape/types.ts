export type Prep = "in" | "on" | "under" | "by";
export type EnglishLevel = "beginner" | "standard" | "advanced";
export interface Point { x: number; z: number }
export type Side = "left" | "right" | "top" | "bottom";
export interface Box extends Point { id: string; w: number; d: number; rotY: number }
export interface Obstacle extends Box { kind: string; height: number; blocksSight: boolean; blocksMove: boolean }
export interface Hide extends Point {
  id: string; prep: Prep; noun: string; objectId: string; y: number; approach: Point;
  moving?: { pathId: string };
}
export interface Distraction {
  id: string; objectId: string; kind: "bell" | "phone" | "radio" | "books" | "furniture" | "light";
  activationRange: number; soundRadius: number; duration: number; priority: number;
  cooldown: number; uses: number | null; response: "investigate" | "glance";
  /** Accessible inspection/activation point; object centre is the sound origin. */
  stand: Point;
}
export interface PatrolStep extends Point { pause?: number; look?: number[] }
export interface Patrol { detectiveId: string; loop: PatrolStep[]; speed?: number }
export interface DetectionTuning {
  range: number; halfAngle: number; fillTime: number; drain: number;
  suspiciousThreshold: number; pursuitLoss: number; searchDuration: number;
}
export interface EscapeSection {
  id: string; area: string; index: number; title: { en: string; ja: string }; size: { w: number; d: number };
  walls: Box[]; obstacles: Obstacle[]; hides: Hide[]; distractions: Distraction[]; patrols: Patrol[];
  entrance: Point & { side: Side }; exit: Point & { side: Side; width: number; leadsTo?: string };
  camera: { pitch: number; target: Point; follow: { x: number; z: number }; width: number };
  tutorials: {
    id: string; trigger: "move" | "vision" | "hide" | "distraction" | "exit";
    line: string; after?: string; afterHide?: boolean;
  }[];
  theme: string; detection: DetectionTuning;
  lighting?: { id: string; x: number; z: number; w: number; d: number; rangeScale: number }[];
}
export type DetectiveMode = "patrol" | "pause" | "suspicious" | "investigate" | "pursue" | "search" | "return";
export interface DetectiveState extends Point {
  id: string; yaw: number; desiredYaw: number; turningToWalk: boolean; turningToNoise: boolean;
  mode: DetectiveMode; meter: number; elapsed: number; rng: number;
  patrolIndex: number; path: Point[]; target: Point | null; lastSeen: Point | null;
  /** Base pause with seeded jitter, before extending it to fit the turns. */
  pauseDuration: number;
  unseen: number; inspectRemaining: number;
  pauseLookIndex: number; pauseLookHold: number; pauseHoldRemaining: number;
  investigationPhase: "notice" | "turn" | "walk" | "face" | "inspect";
  sweepYaw: number | null;
  distractionId: string | null; distractionPriority: number; handledDistractions: string[];
  checkingHide: string | null; stunned: number; resumePursue: boolean;
  /** Seconds this detective has waited for another to clear its way (separation rule). */
  blocked?: number;
}
/** No run, ghost, hidden spot, or other truth-bearing state crosses this boundary. */
export interface DetectiveView { section: EscapeSection; self: DetectiveState; time: number; stimuli: Stimulus[] }
export type Stimulus =
  | ({ kind: "sight"; strength: number } & Point)
  | ({ kind: "noise"; loudness: number } & Point)
  | ({ kind: "distraction"; id: string; priority: number; token?: string } & Point);
export interface GhostState extends Point {
  y: number; hidden: string | null; input: Point; sprint: boolean; path: Point[];
  moving: boolean; pendingHide: string | null; pendingActivation: string | null;
}
export interface EnglishPanel { hideId: string; attempts: number; showJapaneseNoun: boolean }
export interface DistractionState {
  cooldown: number; remaining: number; usesLeft: number | null; serial: number;
  /** One-shot sound recipients, fixed at activation and drained on the next tick. */
  recipients: string[];
}
export interface RunStats {
  hidesUsed: number; hauntsUsed: number; timesCaught: number; questions: number;
  acceptedAnswers: number; firstTryAnswers: number; wrongAnswers: number; firstTryAccuracy: number;
}
export type EscapeEvent =
  | { type: "detectiveMode"; detectiveId: string; mode: DetectiveMode }
  | { type: "detectionChanged"; detectiveId: string; meter: number }
  | ({ type: "noise"; loudness: number } & Point)
  | { type: "distractionStart" | "distractionEnd"; distractionId: string }
  | { type: "hideOpened" | "hidden" | "unhidden"; hideId: string }
  | { type: "answerJudged"; hideId: string; correct: boolean; showJapaneseNoun: boolean }
  | { type: "flushedOut"; hideId: string; detectiveId: string }
  | { type: "captured"; detectiveId: string; sectionIndex: number }
  | { type: "sectionComplete"; sectionIndex: number }
  | { type: "areaComplete"; stats: RunStats }
  | { type: "tutorial"; id: string; line: string }
  | { type: "line"; line: string; subtitle: string; detectiveId?: string };
export interface RunConfig { sectionIndex: number; seed: number; level: EnglishLevel }
export interface RunState {
  config: RunConfig; section: EscapeSection; sectionIndex: number;
  status: "playing" | "captured" | "sectionComplete" | "areaComplete";
  time: number; remainder: number; rng: number; ghost: GhostState; detectives: DetectiveState[];
  english: EnglishPanel | null; distractions: Record<string, DistractionState>;
  noiseTimer: number; concealDrainRemaining: number; stats: RunStats; events: EscapeEvent[];
  tutorialsShown: string[];
}
export type EscapeRun = RunState;
export type CommandResult = { ok: true } | { ok: false; reason: string };
