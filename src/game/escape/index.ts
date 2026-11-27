/**
 * Escape simulation: pure, seeded, JSON-serializable; no renderer, clock or platform state.
 * createRun({sectionIndex:1|2|3, seed, level}) starts a Library checkpoint.
 * setMoveInput(run,{x,z},sprint), moveTo(run,{x,z},sprint), stop(run) control movement.
 * activate(run,id) walks into range and haunts; requestHide(run,id) walks to its approach
 * and opens English. answerEnglish(run,rankedAlternatives) accepts speech or a bare
 * preposition tile; cancelHide(run) is free, leaveHide(run) needs no English.
 * Every command mutates only run and returns {ok:true}|{ok:false,reason}.
 * step(run,dtSeconds) advances deterministic 50 ms ticks and returns newly emitted events;
 * it changes nothing while English is open. takeEvents(run) drains all queued events.
 * Capture emits captured and holds the checkpoint for presentation; restartSection(run)
 * resets only this section, preserving cumulative stats. nextSection(run) advances after
 * sectionComplete; section 3 also emits areaComplete. level affects English help only.
 * Detective AI receives only section, its own state, time and perception stimuli.
 */
export * from "./types";
export * from "./run";
export { concealment } from "./hiding";
export { accept, placePhrase, sentenceFor, prompt } from "./english";
export { visibilityPolygon, inVisionCone, hasLineOfSight } from "./vision";
export { LIBRARY_SECTIONS } from "./sections/library";
