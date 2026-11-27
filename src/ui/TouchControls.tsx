import { useEffect, useRef, useState } from "react";
import { useGame } from "../game/store";
import { director } from "../game/director";
import { rt } from "../game/runtime";
import { WORLD } from "../game/world/world";
import { escapeCommands, getEscape, useEscape } from "../game/escape/session";

const RADIUS = 52;

/** Left thumb stick. Writes straight into the runtime input (no React state per frame). */
function Joystick() {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const pointer = useRef<number | null>(null);
  const origin = useRef({ x: 0, y: 0 });
  // Hidden mid-touch (Boo is speaking, a close-up): the finger's last push must not keep walking later.
  useEffect(
    () => () => {
      rt.joy.x = 0;
      rt.joy.y = 0;
      rt.joy.active = false;
    },
    []
  );

  const update = (e: React.PointerEvent) => {
    let dx = e.clientX - origin.current.x;
    let dy = e.clientY - origin.current.y;
    const l = Math.hypot(dx, dy);
    if (l > RADIUS) {
      dx = (dx / l) * RADIUS;
      dy = (dy / l) * RADIUS;
    }
    setKnob({ x: dx, y: dy });
    const dead = 0.15;
    const nx = dx / RADIUS;
    const ny = -dy / RADIUS;
    rt.joy.x = Math.abs(nx) < dead ? 0 : nx;
    rt.joy.y = Math.abs(ny) < dead ? 0 : ny;
    rt.joy.active = true;
  };
  const end = () => {
    pointer.current = null;
    setKnob({ x: 0, y: 0 });
    rt.joy.x = 0;
    rt.joy.y = 0;
    rt.joy.active = false;
  };

  return (
    <div
      className="joystick ui"
      data-testid="joystick"
      onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        origin.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        update(e);
      }}
      onPointerMove={(e) => {
        if (pointer.current === e.pointerId) update(e);
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div className="joystick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}

export function TouchControls() {
  const touch = useGame((s) => s.touch);
  const screen = useGame((s) => s.screen);
  const phase = useGame((s) => s.phase);
  const focus = useGame((s) => s.focusId);
  if (!touch) return null;
  if (screen === "escape") return <EscapeTouchControls />;
  if (screen !== "game") return null;
  return (
    <>
      {phase === "explore" && <Joystick />}
      {phase === "explore" && focus && (
        <button className="touch-action ui" onClick={() => director.interact()} aria-label="Search" data-testid="touch-search">
          <span aria-hidden="true">{WORLD.objectById.get(focus)?.action === "fan" ? "🌀" : "🔍"}</span>
        </button>
      )}
    </>
  );
}

/** Keep held touch input live, including a sprint press while the stick is stationary. */
function EscapeTouchControls() {
  const enabled = useEscape((s) => Boolean(s.run && s.run.status === "playing" && !s.run.english && !s.paused && !s.card));
  const settingsOpen = useGame((s) => s.settingsOpen);
  const sprint = useRef(false);
  useEffect(() => {
    if (!enabled || settingsOpen) return;
    let frame = 0;
    let wasActive = false;
    let sent = { x: NaN, z: NaN, sprint: false };
    const tick = () => {
      const s = getEscape();
      if (!s.paused && !s.run?.english && rt.joy.active) {
        // Send only when the stick or sprint actually changes (each command re-renders the HUD).
        const next = { x: rt.joy.x, z: -rt.joy.y, sprint: sprint.current };
        if (!wasActive || next.sprint !== sent.sprint || Math.hypot(next.x - sent.x, next.z - sent.z) > 0.04) {
          escapeCommands.move({ x: next.x, z: next.z }, next.sprint);
          sent = next;
        }
        wasActive = true;
      } else if (wasActive) {
        escapeCommands.move({ x: 0, z: 0 });
        wasActive = false;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const release = () => { sprint.current = false; rt.joy.active = false; rt.joy.x = 0; rt.joy.y = 0; };
    window.addEventListener("blur", release);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("blur", release);
      release();
      if (wasActive) escapeCommands.move({ x: 0, z: 0 });
    };
  }, [enabled, settingsOpen]);
  if (!enabled || settingsOpen) return null;
  return <>
    <Joystick />
    <button className="secondary escape-sprint ui" data-testid="escape-sprint"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); sprint.current = true; }}
      onPointerUp={() => { sprint.current = false; }} onPointerCancel={() => { sprint.current = false; }}
      onLostPointerCapture={() => { sprint.current = false; }}>Sprint</button>
  </>;
}
