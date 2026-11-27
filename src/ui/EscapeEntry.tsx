import { useEffect } from "react";
import { audio } from "../audio/audio";
import { getGame, setGame, useGame } from "../game/store";
import { getEscape, leaveEscape, loadEscapeProgress, restartEscapeSection, setEscapePaused, startEscape, useEscape } from "../game/escape/session";
import { EscapeEnglish } from "./EscapeEnglish";
import { EscapeHud } from "./EscapeHud";

function title() {
  leaveEscape();
  setGame({ screen: "title", escapeLink: null });
}

/** Escape's entry and cards are views of the session; the scene owns the run clock. */
export function EscapeEntry() {
  const screen = useGame((s) => s.screen);
  const japanese = useGame((s) => s.settings.japanese);
  // Narrow selectors: the session's per-frame clock must not re-render these views.
  const run = useEscape((s) => s.run);
  const card = useEscape((s) => s.card);
  const paused = useEscape((s) => s.paused);
  useEscape((s) => s.revision);

  useEffect(() => {
    if (screen !== "escape") return;
    const key = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (getEscape().card === "captured" && (event.code === "Enter" || event.code === "Space")) {
        // App's fresh-key handler restarts; suppress a focused button's native click.
        event.preventDefault();
        return;
      }
      if (event.code !== "Escape" || event.repeat || target?.closest("input, textarea, [contenteditable=true]")) return;
      const state = getEscape();
      if (!state.run || state.run.english || state.card || getGame().settingsOpen) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setEscapePaused(!state.paused);
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [screen]);

  if (screen !== "escape") return null;
  const start = (section: number) => { void audio.unlock(); startEscape({ section }); };
  if (!run) {
    const progress = loadEscapeProgress();
    return <div className="title-screen escape-entry ui" data-testid="escape-entry">
      <section className="panel escape-entry-card" aria-labelledby="escape-title">
        <span className="hs-eyebrow">Haunted Hotel · Escape</span>
        <h1 id="escape-title">Escape from the Library</h1>
        {japanese && <span className="ja" lang="ja">としょかんから だっしゅつ</span>}
        <p>Sneak past the detectives!</p>
        <p className="escape-entry-help">Stay out of the light. Hide, haunt, and find the exit.</p>
        <div className="escape-card-actions">
          <button className="primary" data-testid="escape-start" onClick={() => start(1)}>Start</button>
          {progress.section > 1 && <button className="secondary" data-testid="escape-continue" onClick={() => start(progress.section)}>Continue (Section {progress.section})</button>}
          <button className="secondary" data-testid="escape-title" onClick={title}>Back to title</button>
        </div>
      </section>
    </div>;
  }

  const restart = () => { restartEscapeSection(); setEscapePaused(false); };
  return <>
    <EscapeHud />
    {run.english && !card && <EscapeEnglish key={`${run.sectionIndex}:${run.english.hideId}`} run={run} />}
    {(card || paused) && <div className="escape-card-stage ui" role="dialog" aria-modal="true" aria-label={card === "captured" ? "Caught! Try again" : card === "areaComplete" ? "Public Library cleared!" : "Paused"}>
      <section className="panel escape-result-card" data-testid={card === "captured" ? "escape-captured" : card === "areaComplete" ? "escape-cleared" : "escape-paused"}>
        <h1>{card === "captured" ? "Caught! Try again" : card === "areaComplete" ? "Public Library cleared!" : "Paused"}</h1>
        {japanese && <span className="ja" lang="ja">{card === "captured" ? "つかまった！もういちど" : card === "areaComplete" ? "こうりつとしょかん クリア！" : "ひとやすみ"}</span>}
        {card === "areaComplete" && <dl className="escape-stats">
          <div><dt>Hides used</dt><dd>{run.stats.hidesUsed}</dd></div>
          <div><dt>Haunts used</dt><dd>{run.stats.hauntsUsed}</dd></div>
          <div><dt>Times caught</dt><dd>{run.stats.timesCaught}</dd></div>
          <div><dt>First-try English</dt><dd>{Math.round(run.stats.firstTryAccuracy * 100)}%</dd></div>
        </dl>}
        <div className="escape-card-actions">
          {card === "captured" ? <button className="primary" data-testid="escape-retry" onClick={restart}>Try again</button>
            : card === "areaComplete" ? <button className="primary" onClick={() => start(1)}>Play again</button>
              : <><button className="primary" onClick={() => setEscapePaused(false)}>Resume</button><button className="secondary" onClick={restart}>Restart section</button></>}
          <button className="secondary" data-testid="escape-title" onClick={title}>Title</button>
        </div>
      </section>
    </div>}
  </>;
}
