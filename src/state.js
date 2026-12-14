import { curry, pipe } from "./fp.js";
import { categoryOf, matchAnswer } from "./pack.js";

/** Every point earned sinks the diver this many metres. */
export const METERS_PER_POINT = 10;
/** The reading pause before a prompt's clock starts, in seconds. */
const READ_SECONDS = 3;
/** How fast the visible depth chases the target (fraction per 60fps frame). */
const DEPTH_EASE = 0.035;

/**
 * The whole game as one plain value:
 * - `packs`   every expedition available this build
 * - `pack`    the selected expedition
 * - `screen`  'home' | 'play' | 'results'
 * - `run`     the active dive (see newRun), null outside a dive
 * - `depth`   the visible depth in metres, eased toward `targetDepth`
 * - `events`  one-frame list of side-effect requests (sounds, toasts) for the shell
 */
export const initialState = (packs, packId) => {
	const list = Array.isArray(packs) ? packs : [packs];
	return {
		packs: list,
		pack: list.find((pack) => pack.id === packId) ?? list[0],
		screen: "home",
		run: null,
		depth: 0,
		targetDepth: 0,
		time: 0,
		events: [],
	};
};

const newRun = (pack) => ({
	index: 0,
	total: 0,
	results: [],
	phase: "reading", // 'reading' | 'answer' | 'confirm' | 'result' | 'done'
	readLeft: READ_SECONDS,
	timeLeft: pack.seconds,
	attempts: 0,
	error: null,
	pending: null, // { raw, matches } while the 'confirm' dialog is up
	lastResult: null, // the round's outcome, shown on the reward card
});

const withEvent = (state, event) => ({ ...state, events: [...state.events, event] });

/** Advance the clock and drop last frame's events (curried so it composes). */
const advanceClock = curry((dt, state) => ({ ...state, time: state.time + dt, events: [] }));

/** Fold this frame's input actions into the state. */
const applyActions = curry((actions, state) => actions.reduce(act, state));

function act(state, action) {
	switch (action.kind) {
		case "begin":
			return state.screen === "play" ? state : beginRun(state);
		case "home":
			return { ...state, screen: "home", run: null, targetDepth: 0 };
		case "select":
			return selectPack(state, action.packId);
		case "submit":
			return submitAnswer(state, action.text);
		case "skip":
			return state.run?.phase === "answer" ? finishRound(state, null, "Skipped") : state;
		case "choose":
			return choosePending(state, action.index);
		case "retry":
			return state.run?.phase === "confirm" ? resumeTyping(state) : state;
		case "asTyped":
			return state.run?.phase === "confirm" ? reject(state, state.run.pending.raw) : state;
		case "next":
			return descendNext(state);
		default:
			return state;
	}
}

function beginRun(state) {
	return withEvent(
		{ ...state, screen: "play", run: newRun(state.pack), targetDepth: 0 },
		{ type: "splash" },
	);
}

/** Pick the expedition shown on the home screen. */
function selectPack(state, packId) {
	const pack = state.packs.find((p) => p.id === packId);
	if (state.screen !== "home" || !pack || pack === state.pack) return state;
	return { ...state, pack };
}

function submitAnswer(state, text) {
	const run = state.run;
	if (run?.phase !== "answer") return state;
	if (run.timeLeft <= 0) return finishRound(state, null, "Time ran out");
	const raw = String(text ?? "").trim();
	if (!raw) return withEvent(state, { type: "toast", text: "Type an answer, or skip this round." });
	const match = matchAnswer(state.pack.questions[run.index], raw);
	if (match?.exact) return finishRound(state, match.exact, raw);
	if (match?.near)
		return { ...state, run: { ...run, phase: "confirm", pending: { raw, matches: match.near } } };
	return reject(state, raw);
}

/** An unknown answer: the clock keeps running, the diver keeps typing. */
function reject(state, raw) {
	const run = state.run;
	return withEvent(
		{
			...state,
			run: {
				...run,
				phase: "answer",
				pending: null,
				attempts: run.attempts + 1,
				error: `“${raw}” isn't in this game's answer list. Try again.`,
			},
		},
		{ type: "invalid" },
	);
}

function resumeTyping(state) {
	return { ...state, run: { ...state.run, phase: "answer", pending: null, error: null } };
}

function choosePending(state, index) {
	const { pending } = state.run;
	if (!pending?.matches[index]) return state;
	return finishRound(state, pending.matches[index], pending.raw, true);
}

/** Lock a round: score the answer (or none), aim the depth, record the result. */
function finishRound(state, answer, raw, corrected = false) {
	const { pack, run } = state;
	if (run?.phase !== "answer" && run?.phase !== "confirm") return state;
	const category = answer ? categoryOf(pack, answer.category) : null;
	const points = category ? category.points : 0;
	const total = run.total + points;
	const result = {
		prompt: pack.questions[run.index].prompt,
		raw,
		answer: answer ? answer.text : null,
		category: category ? category.id : null,
		points,
		corrected,
		attempts: run.attempts,
	};
	return withEvent(
		{
			...state,
			targetDepth: total * METERS_PER_POINT,
			run: {
				...run,
				total,
				results: [...run.results, result],
				phase: "result",
				pending: null,
				error: null,
				lastResult: result,
			},
		},
		answer ? { type: "correct", points } : { type: "fail" },
	);
}

function descendNext(state) {
	const run = state.run;
	if (run?.phase !== "result") return state;
	const index = run.index + 1;
	if (index >= state.pack.questions.length)
		return withEvent(
			{
				...state,
				screen: "results",
				run: { ...run, index, phase: "done" },
				targetDepth: 0,
			},
			{ type: "surface", depth: run.total * METERS_PER_POINT },
		);
	return {
		...state,
		run: {
			...run,
			index,
			phase: "reading",
			readLeft: READ_SECONDS,
			timeLeft: state.pack.seconds,
			attempts: 0,
			error: null,
			pending: null,
			lastResult: null,
		},
	};
}

/** Run the reading pause and the answer clock; 'confirm' and 'result' freeze time. */
const advanceTimers = curry((dt, state) => {
	const run = state.run;
	if (state.screen !== "play" || !run) return state;
	if (run.phase === "reading") {
		const readLeft = run.readLeft - dt;
		if (readLeft > 0) return { ...state, run: { ...run, readLeft } };
		return withEvent(
			{ ...state, run: { ...run, readLeft: 0, phase: "answer", timeLeft: state.pack.seconds } },
			{ type: "beep" },
		);
	}
	if (run.phase === "answer") {
		const timeLeft = run.timeLeft - dt;
		if (timeLeft <= 0)
			return finishRound({ ...state, run: { ...run, timeLeft: 0 } }, null, "Time ran out");
		const second = Math.ceil(timeLeft);
		const ticked = second !== Math.ceil(run.timeLeft) && second <= 5;
		const next = { ...state, run: { ...run, timeLeft } };
		return ticked ? withEvent(next, { type: "tick" }) : next;
	}
	return state;
});

/** Ease the visible depth toward the scored depth, frame-rate independently. */
const smoothDepth = curry((dt, state) => {
	const ease = 1 - (1 - DEPTH_EASE) ** (dt * 60);
	const depth = state.depth + (state.targetDepth - state.depth) * ease;
	return Math.abs(state.targetDepth - depth) < 0.05
		? { ...state, depth: state.targetDepth }
		: { ...state, depth };
});

/** Run one frame of simulation: clock, actions, timers, then the depth chase. */
export const step = (state, input, dt) =>
	pipe(advanceClock(dt), applyActions(input.actions), advanceTimers(dt), smoothDepth(dt))(state);

/** Freeze a state so accidental writes throw (dev builds only). */
export const freezeState = (state) => Object.freeze(state);
