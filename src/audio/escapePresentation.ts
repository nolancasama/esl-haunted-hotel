import { audio, type SfxName } from "./audio";
import { tts } from "./tts";
import { getGame } from "../game/store";
import { onEscapeEvent } from "../game/escape/session";

/** A single presentation subscription; gameplay and subtitle ownership stay in the session. */
export function installEscapePresentation(): () => void {
  const { settings } = getGame();
  audio.setVolumes(settings.music, settings.sfx);
  const unlock = () => audio.unlock();
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
  const off = onEscapeEvent((event, run) => {
    if (getGame().screen !== "escape") return;
    let sound: SfxName | undefined;
    switch (event.type) {
      case "line":
        // English's view speaks the question together with the beginner model.
        if (run.english && !event.detectiveId) break;
        speakEscape(event.line, Boolean(event.detectiveId));
        break;
      case "distractionStart": {
        const kind = run.section.distractions.find((d) => d.id === event.distractionId)?.kind;
        sound = kind === "bell" ? "chime" : kind === "radio" ? "musicbox" : kind === "books" || kind === "furniture" ? "thud" : "click";
        break;
      }
      case "hidden": sound = run.section.hides.find((h) => h.id === event.hideId)?.prep === "in" ? "lid" : "whoosh"; break;
      case "unhidden": sound = "whoosh"; break;
      case "flushedOut": sound = "poof"; break;
      case "captured": sound = "capture"; break;
      case "sectionComplete": sound = "unlock"; break;
      case "areaComplete": sound = "fanfare"; break;
      case "answerJudged": sound = event.correct ? "correct" : "error"; break;
    }
    if (sound) audio.play(sound);
  });
  return () => {
    off();
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
    tts.cancel();
  };
}

export function speakEscape(text: string, detective = false) {
  const { settings } = getGame();
  tts.cancel();
  tts.setRate(settings.slowVoice ? 0.8 : 1);
  void tts.speak(text, { pitch: detective ? 0.8 : 1.05, volume: settings.sfx });
}
