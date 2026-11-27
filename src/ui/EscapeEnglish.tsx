import { useEffect, useRef, useState } from "react";
import { audio } from "../audio/audio";
import { HARD_ERRORS, recognition } from "../audio/recognition";
import { tts } from "../audio/tts";
import { speakEscape } from "../audio/escapePresentation";
import { sentenceFor } from "../game/escape/english";
import type { RunState } from "../game/escape/types";
import { escapeCommands } from "../game/escape/session";
import { useGame } from "../game/store";
import { PREPS } from "../game/types";
import { nounJa } from "../game/world/nounJa";

/** The simulation owns judgement and freezes the room until this panel closes. */
export function EscapeEnglish({ run }: { run: RunState }) {
  const settings = useGame((s) => s.settings);
  const micState = useGame((s) => s.micState);
  const [listening, setListening] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [hint, setHint] = useState("");
  const [heard, setHeard] = useState("");
  const cancel = useRef<(() => void) | null>(null);
  const panel = run.english!;
  const hide = run.section.hides.find((h) => h.id === panel.hideId)!;
  const level = run.config.level;
  const japaneseNoun = settings.japanese && panel.showJapaneseNoun ? nounJa(hide.noun) : null;
  const mic = settings.mic && recognition.supported && !blocked && micState !== "blocked" && micState !== "unsupported";

  useEffect(() => {
    speakEscape(level === "beginner" ? `Where are you? ${sentenceFor(hide)}` : "Where are you?");
    return () => { cancel.current?.(); audio.setListening(false); tts.cancel(); };
  }, [hide, level]);

  const submit = (alternatives: string[]) => {
    const result = escapeCommands.answer(alternatives);
    audio.setListening(false);
    if (!result.ok) setHint("Try another place word. Look at your hiding place.");
  };
  const listen = () => {
    cancel.current?.();
    tts.cancel();
    audio.setListening(true);
    setHeard("");
    setListening(true);
    let answered = false;
    cancel.current = recognition.listen({
      onResult(alternatives, final) {
        setHeard(alternatives[0] ?? "");
        if (final && !answered) { answered = true; submit(alternatives); }
      },
      onError(error) {
        audio.setListening(false);
        if (HARD_ERRORS.has(error)) { setBlocked(true); setHint("Let’s use the word tiles."); }
        else setHint("Try again, or use the word tiles.");
      },
      onEnd() {
        audio.setListening(false);
        setListening(false);
        if (!answered) setHint("Try speaking again, or use the word tiles.");
      }
    });
  };

  return <section className={`answer-panel panel escape-english ui ${hint ? "wrong" : ""}`} data-testid="escape-english" data-level={level} aria-label="English hiding answer">
    <div className="question">Where are you?</div>
    {settings.japanese && <span className="ja" lang="ja">どこに いるの？</span>}
    {level === "standard" && <div className="escape-frame" data-testid="escape-frame">I'm <span className="blank">___</span> the {hide.noun}.</div>}
    {level === "beginner" && <p>Listen, then choose the place word.</p>}
    {level === "advanced" && <p>Say where you are, or choose a place word.</p>}
    {japaneseNoun && <p className="ja escape-noun" lang="ja" data-testid="escape-noun-ja">{hide.noun} = {japaneseNoun}</p>}
    {mic && <button className={`mic-button escape-mic ${listening ? "listening" : ""}`} aria-label="Speak your answer" data-testid="escape-mic" disabled={listening} onClick={listen}>{listening ? "Listening…" : "Speak"}</button>}
    <div className="words escape-words" role="group" aria-label="Answer word tiles">
      {PREPS.map((prep) => <button className="word tap" key={prep} data-testid={`escape-word-${prep}`} onClick={() => { cancel.current?.(); setListening(false); submit([prep]); }}>{prep}</button>)}
    </div>
    <div className="status-line escape-english-status" role="status">{hint || (listening ? "I’m listening…" : "Take your time. The room waits while you answer.")}{heard && <span className="heard">“{heard}”</span>}</div>
    <div className="escape-english-tools">
      {panel.attempts > 0 && <button className="secondary" onClick={() => speakEscape(sentenceFor(hide))}>Hear model</button>}
      <button className="secondary" data-testid="escape-cancel" onClick={() => escapeCommands.cancelHide()}>Cancel</button>
    </div>
  </section>;
}
