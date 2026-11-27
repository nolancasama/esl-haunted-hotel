import { useEffect, useState } from "react";
import { useGame } from "../game/store";
import { escapeCommands, getEscape, nearestAction, setEscapePaused, useEscape } from "../game/escape/session";

type Action = ReturnType<typeof nearestAction>;
const actionKey = (a: Action) => (a ? `${a.kind}:${"id" in a ? a.id : ""}` : "");

/** True for `seconds` after `at` changes (tips and subtitles fade without per-frame renders). */
function useRecent(at: number | null | undefined, seconds: number): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (at === null || at === undefined) { setShown(false); return; }
    setShown(true);
    const timer = window.setTimeout(() => setShown(false), seconds * 1000);
    return () => window.clearTimeout(timer);
  }, [at, seconds]);
  return shown;
}

/** The contextual Hide / Leave / Haunt action, re-checked ~6 times a second as the ghost moves. */
function useNearestAction(enabled: boolean): Action {
  const [action, setAction] = useState<Action>(null);
  useEffect(() => {
    if (!enabled) { setAction(null); return; }
    const check = () => {
      const run = getEscape().run;
      const next = run ? nearestAction(run) : null;
      setAction((prev) => (actionKey(prev) === actionKey(next) ? prev : next));
    };
    check();
    const timer = window.setInterval(check, 160);
    return () => window.clearInterval(timer);
  }, [enabled]);
  return action;
}

export function EscapeHud() {
  const run = useEscape((s) => s.run);
  useEscape((s) => s.revision);
  const tutorial = useEscape((s) => s.tutorial);
  const subtitle = useEscape((s) => s.subtitle);
  const message = useEscape((s) => s.message);
  const card = useEscape((s) => s.card);
  const paused = useEscape((s) => s.paused);
  const japanese = useGame((s) => s.settings.japanese);
  const [toast, setToast] = useState("");
  useEffect(() => {
    setToast(message);
    if (!message) return;
    const timer = window.setTimeout(() => setToast(""), 4000);
    return () => window.clearTimeout(timer);
  }, [message]);
  const tipShown = useRecent(tutorial?.at, 5);
  const subtitleShown = useRecent(subtitle?.at, 5);
  const calm = Boolean(run && !run.english && !card && !paused && run.status === "playing");
  const action = useNearestAction(calm);
  if (!run) return null;
  const activate = () => {
    if (action?.kind === "leave") escapeCommands.leave();
    else if (action?.kind === "hide") escapeCommands.hide(action.id);
    else if (action?.kind === "haunt") escapeCommands.activate(action.id);
  };
  return <>
    {/* Stepped aside while the English panel is open (on short screens they would overlap). */}
    {!run.english && <header className="panel compact escape-section" data-testid="escape-hud">
      <span className="escape-section-number">Section {run.sectionIndex}</span>
      <strong>{run.section.title.en}</strong>
      {japanese && <span className="ja" lang="ja">{run.section.title.ja}</span>}
    </header>}
    {calm && <button className="secondary escape-pause ui" data-testid="escape-pause" onClick={() => setEscapePaused(true)}>Pause</button>}
    {calm && tutorial && <div className={`escape-tip ${tipShown ? "shown" : ""}`} role="status" data-testid="escape-tutorial"><span className="panel compact">{tutorial.line}</span></div>}
    {toast && <div className="escape-toast" role="status" data-testid="escape-toast"><span className="panel">{toast}</span></div>}
    {!card && !run.english && subtitle && subtitleShown && <div className="escape-subtitle" role="status" data-testid="escape-subtitle"><span>{subtitle.line}</span></div>}
    {calm && action && <button className="primary escape-action ui" data-testid="escape-action" onClick={activate}>{action.kind === "leave" ? "Leave" : action.kind === "hide" ? "Hide" : "Haunt"}</button>}
  </>;
}
