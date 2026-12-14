import { curry, pipe } from "./fp.js";
import { categoryOf, matchAnswer } from "./pack.js";
export const METERS_PER_POINT = 10;
const READ_SECONDS = 3;
const DEPTH_EASE = 0.035;
export const initialState = (packs, packId) => {
	const list = Array.isArray(packs) ? packs : [packs];
	return { packs: list, pack: list.find((pack) => pack.id === packId) ?? list[0], screen: "home", run: null, depth: 0, targetDepth: 0, time: 0, events: [] };
};
const newRun = (pack) => ({
	index: 0, total: 0, results: [], phase: "reading", readLeft: READ_SECONDS, timeLeft: pack.seconds,
	attempts: 0, error: null, pending: null, lastResult: null,
});
const withEvent = (state, event) => ({ ...state, events: [...state.events, event] });
const advanceClock = curry((dt, state) => ({ ...state, time: state.time + dt, events: [] }));
const applyActions = curry((actions, state) => actions.reduce(act, state));
function act(state, action) {
	switch (action.kind) {
		case "begin": return state.screen === "play" ? state : beginRun(state);
		case "home": return { ...state, screen: "home", run: null, targetDepth: 0 };
		case "select": return selectPack(state, action.packId);
		case "submit": return submitAnswer(state, action.text);
		case "skip": return state.run?.phase === "answer" ? finishRound(state, null, "Skipped") : state;
		case "choose": return choosePending(state, action.index);
		case "retry": return state.run?.phase === "confirm" ? resumeTyping(state) : state;
		case "asTyped": return state.run?.phase === "confirm" ? reject(state, state.run.pending.raw) : state;
		case "next": return descendNext(state);
		default: return state;
	}
}
const beginRun = (state) =>
	withEvent({ ...state, screen: "play", run: newRun(state.pack), targetDepth: 0 }, { type: "splash" });
function selectPack(state, packId) {
	const pack = state.packs.find((p) => p.id === packId);
	return state.screen !== "home" || !pack || pack === state.pack ? state : { ...state, pack };
}
function submitAnswer(state, text) {
	const run = state.run;
	if (run?.phase !== "answer") return state;
	if (run.timeLeft <= 0) return finishRound(state, null, "Time ran out");
	const raw = String(text ?? "").trim();
	if (!raw) return withEvent(state, { type: "toast", text: "Type an answer, or skip this round." });
	const match = matchAnswer(state.pack.questions[run.index], raw);
	if (match?.exact) return finishRound(state, match.exact, raw);
	if (match?.near) return { ...state, run: { ...run, phase: "confirm", pending: { raw, matches: match.near } } };
	return reject(state, raw);
}
function reject(state, raw) {
	const run = state.run;
	return withEvent(
		{ ...state, run: { ...run, phase: "answer", pending: null, attempts: run.attempts + 1, error: `“${raw}” isn't in this game's answer list. Try again.` } },
		{ type: "invalid" },
	);
}
const resumeTyping = (state) => ({ ...state, run: { ...state.run, phase: "answer", pending: null, error: null } });
function choosePending(state, index) {
	const { pending } = state.run;
	return pending?.matches[index] ? finishRound(state, pending.matches[index], pending.raw, true) : state;
}
function finishRound(state, answer, raw, corrected = false) {
	const { pack, run } = state;
	if (run?.phase !== "answer" && run?.phase !== "confirm") return state;
	const category = answer ? categoryOf(pack, answer.category) : null;
	const points = category ? category.points : 0;
	const total = run.total + points;
	const result = { prompt: pack.questions[run.index].prompt, raw, answer: answer ? answer.text : null, category: category ? category.id : null, points, corrected, attempts: run.attempts };
	return withEvent(
		{ ...state, targetDepth: total * METERS_PER_POINT, run: { ...run, total, results: [...run.results, result], phase: "result", pending: null, error: null, lastResult: result } },
		answer ? { type: "correct", points } : { type: "fail" },
	);
}
function descendNext(state) {
	const run = state.run;
	if (run?.phase !== "result") return state;
	const index = run.index + 1;
	if (index >= state.pack.questions.length)
		return withEvent(
			{ ...state, screen: "results", run: { ...run, index, phase: "done" }, targetDepth: 0 },
			{ type: "surface", depth: run.total * METERS_PER_POINT },
		);
	return { ...state, run: { ...run, index, phase: "reading", readLeft: READ_SECONDS, timeLeft: state.pack.seconds, attempts: 0, error: null, pending: null, lastResult: null } };
}
const advanceTimers = curry((dt, state) => {
	const run = state.run;
	if (state.screen !== "play" || !run) return state;
	if (run.phase === "reading") {
		const readLeft = run.readLeft - dt;
		if (readLeft > 0) return { ...state, run: { ...run, readLeft } };
		return withEvent({ ...state, run: { ...run, readLeft: 0, phase: "answer", timeLeft: state.pack.seconds } }, { type: "beep" });
	}
	if (run.phase === "answer") {
		const timeLeft = run.timeLeft - dt;
		if (timeLeft <= 0) return finishRound({ ...state, run: { ...run, timeLeft: 0 } }, null, "Time ran out");
		const second = Math.ceil(timeLeft);
		const ticked = second !== Math.ceil(run.timeLeft) && second <= 5;
		const next = { ...state, run: { ...run, timeLeft } };
		return ticked ? withEvent(next, { type: "tick" }) : next;
	}
	return state;
});
const smoothDepth = curry((dt, state) => {
	const ease = 1 - (1 - DEPTH_EASE) ** (dt * 60);
	const depth = state.depth + (state.targetDepth - state.depth) * ease;
	return Math.abs(state.targetDepth - depth) < 0.05 ? { ...state, depth: state.targetDepth } : { ...state, depth };
});
export const step = (state, input, dt) =>
	pipe(advanceClock(dt), applyActions(input.actions), advanceTimers(dt), smoothDepth(dt))(state);
export const freezeState = (state) => Object.freeze(state);
