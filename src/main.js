import ebgaramond from "../assets/EBGaramond.ttf";
import favicon from "../assets/favicon.png";
import titleArt from "../assets/title.jpg";
import * as l from "../vendor/littlejs.esm.js";
import { categoryOf, PACKS, maxCategoryPoints, maxPoints, TIER_GLYPHS } from "./pack.js";
import { freezeState, initialState, METERS_PER_POINT, step } from "./state.js";

// biome-ignore format: un-prefix frequently used littlejs functions
const { vec2, Color, clamp, min, max, ceil, round, mainCanvasSize } = l;

// the UI lays out in a virtual 900px-tall canvas centred on (0, 0); +y is down
const NATIVE_H = 900;

const hex = (h, a = 1) => Object.assign(new Color().setHex(h), { a });

const INK = hex("#ede6da");
const MUTED = hex("#918a7d");
const ORANGE = hex("#ff8c1a");
const EMBER = hex("#ff5a1f");
const PANEL = hex("#100e14", 0.94);
const LINE = hex("#2b2833");
const BUTTON = hex("#17151d");
const HOVER = hex("#282530");
const BUTTON_LINE = hex("#4c4759");
const PRIMARY_BG = hex("#1d130c");
const ERROR_TEXT = hex("#ffb98f");
const BLOCK_DARK = hex("#100f14");
const BLOCK_LINE = hex("#57525f");
const TRACK = hex("#1b1922");
const CLEAR = new Color(0, 0, 0, 0);

let state = initialState(PACKS);
let saved = { best: {}, sound: true };
let soundOn = true;
let recordBeaten = false;
let pendingActions = [];
const cues = [];
let ui = {};
let uiKey = "";
let toastUntil = 0;
let titleTile;

const push = (action) => pendingActions.push(action);

window.onload = () => {
	if (!PRODUCTION) {
		l.setDebugWatermark(false);
		window.l = l;
		Object.defineProperty(window, "state", { get: () => state });
		window.pushAction = push; // drive the game from the console/CDP in tests
		new EventSource("/esbuild").addEventListener("change", () => location.reload());
	}
	document.body.style.backgroundColor = "#0a0910";
	// favicon can't be referenced from index.html, so it's imported and injected here
	const link = document.createElement("link");
	link.rel = "icon";
	link.href = favicon;
	document.head.append(link);
};

const WAVE = { sine: 0, triangle: 1 };
const S = {};

const makeTone = (freq, dur, type = "sine", vol = 0.2, endFreq = freq) =>
	new l.Sound([
		vol,
		0,
		freq,
		0.008,
		dur * 0.5,
		dur * 0.5,
		WAVE[type],
		1,
		(endFreq - freq) / dur / 500,
	]);

function initSounds() {
	S.beep = makeTone(440, 0.13, "sine", 0.22);
	S.tick = makeTone(650, 0.06, "sine", 0.12);
	S.invalid = makeTone(150, 0.16, "triangle", 0.3, 95);
	S.fail = makeTone(110, 0.45, "triangle", 0.32);
	S.chime = [220, 330, 440, 550, 880].map((f) => makeTone(f, 0.4, "triangle", 0.15));
	S.splashTone = makeTone(320, 0.55, "sine", 0.16, 65);
	S.splashNoise = new l.Sound([0.2, 0.5, 700, 0.03, 0.2, 0.35, 0, 1, 0, 0, 0, 0, 0, 1]);
}

const cue = (delay, fn) => cues.push({ at: l.time + delay, fn });

function runCues() {
	for (let i = cues.length - 1; i >= 0; i--) if (l.time >= cues[i].at) cues.splice(i, 1)[0].fn();
}

function playChime(points) {
	[0, 1, 2, points / maxCategoryPoints(state.pack) > 0.8 ? 4 : 3].forEach((note, i) => {
		cue(i * 0.1, () => S.chime[note].play());
	});
}

const playSplash = () => {
	S.splashTone.play();
	S.splashNoise.play();
};

function consumeEvents() {
	for (const event of state.events) {
		switch (event.type) {
			case "splash":
				playSplash();
				break;
			case "beep":
				S.beep.play();
				break;
			case "tick":
				S.tick.play();
				break;
			case "invalid":
				S.invalid.play();
				if (ui.guess) ui.guess.text = "";
				break;
			case "correct":
				playChime(event.points);
				playSplash();
				break;
			case "fail":
				S.fail.play();
				break;
			case "toast":
				showToast(event.text);
				break;
			case "surface":
				playSplash();
				saveBest(event.depth);
				break;
		}
	}
}

const bestFor = (packId) => saved.best?.[packId] ?? 0;

function saveBest(depthMeters) {
	const depth = round(depthMeters);
	const best = bestFor(state.pack.id);
	recordBeaten = depth > best;
	saved.best = { ...saved.best, [state.pack.id]: max(best, depth) };
	l.writeSaveData("deepdive", { best: saved.best, sound: soundOn });
}

function toggleSound() {
	soundOn = !soundOn;
	l.setSoundEnable(soundOn);
	saved.sound = soundOn;
	l.writeSaveData("deepdive", { best: saved.best, sound: soundOn });
	if (ui.sound) ui.sound.text = soundOn ? "♫ ON" : "♫ OFF";
	if (soundOn) S.beep.play();
}

async function gameInit() {
	new l.UISystemPlugin();
	l.uiSystem.nativeHeight = NATIVE_H;
	l.uiSystem.defaultFont = "monospace";
	l.uiSystem.defaultColor = PANEL;
	l.uiSystem.defaultLineColor = LINE;
	l.uiSystem.defaultTextColor = INK;
	l.uiSystem.defaultButtonColor = BUTTON;
	l.uiSystem.defaultHoverColor = HOVER;
	l.uiSystem.defaultCornerRadius = 0;
	l.uiSystem.defaultLineWidth = 1;
	l.uiSystem.defaultShadowColor = new Color(0, 0, 0, 0.35);
	l.uiSystem.defaultShadowOffset = vec2(3, -3);
	try {
		const face = new FontFace("EB Garamond", `url(${ebgaramond})`);
		await face.load();
		document.fonts.add(face);
		l.uiSystem.defaultFont = '"EB Garamond", serif';
	} catch {
		// monospace stays the fallback
	}
	titleTile = l.loadSprite(titleArt);
	await l.spritesReady;
	initSounds();
	saved = l.readSaveData("deepdive", { best: {}, sound: true });
	// older saves stored one global best number; keep it with the first pack
	if (typeof saved.best === "number") saved.best = { [PACKS[0].id]: saved.best };
	if (!saved.best || typeof saved.best !== "object") saved.best = {};
	soundOn = saved.sound !== false;
	l.setSoundEnable(soundOn);
}

function gameUpdate() {
	const input = { actions: pendingActions };
	pendingActions = [];
	state = step(state, input, l.timeDelta);
	if (!PRODUCTION) freezeState(state);
	runCues();
	consumeEvents();
	if (l.keyWasPressed("Escape") && state.run?.phase === "confirm") push({ kind: "retry" });
	if (l.keyWasPressed("Enter")) {
		if (state.screen === "home" || state.screen === "results") push({ kind: "begin" });
		else if (state.run?.phase === "result") push({ kind: "next" });
	}
	syncUI();
}

function gameUpdatePost() {}
function gameRender() {}
function gameRenderPost() {}

class GuessInput extends l.UITextInput {
	onKeyDown(e) {
		if (e.key === "Enter") {
			if (!e.repeat) push({ kind: "submit", text: this.text });
			return;
		}
		super.onKeyDown(e);
	}
}

function panel(pos, size, o = {}) {
	const p = new l.UIObject(pos, size);
	p.anchor.set(o.ax ?? 0, o.ay ?? 0);
	p.lineWidth = o.lineWidth ?? 1;
	p.lineColor = o.lineColor ?? LINE;
	p.canBeHover = o.hover ?? false;
	if (o.color) p.color = o.color;
	if (o.cornerRadius) p.cornerRadius = o.cornerRadius;
	if (o.transparent) Object.assign(p, { color: CLEAR, lineWidth: 0, shadowColor: CLEAR });
	return p;
}

function label(pos, size, text, o = {}) {
	const t = new l.UIText(pos, size, text, o.align ?? "center");
	t.anchor.set(o.ax ?? 0, o.ay ?? 0);
	t.textColor = o.color ?? INK;
	if (o.textHeight) t.textHeight = o.textHeight;
	if (o.textWidth) t.textWidth = o.textWidth;
	t.textLineWidth = o.outline ?? 0;
	t.textLineColor = o.outlineColor ?? hex("#05040a");
	return t;
}

function button(pos, size, text, onClick, o = {}) {
	const b = new l.UIButton(pos, size, text, o.color ?? BUTTON);
	b.anchor.set(o.ax ?? 0, o.ay ?? 0);
	b.textColor = o.textColor ?? INK;
	b.lineWidth = o.lineWidth ?? 1;
	b.lineColor = o.lineColor ?? BUTTON_LINE;
	if (o.align) b.align = o.align;
	if (o.textHeight) b.textHeight = o.textHeight;
	if (o.textWidth) b.textWidth = o.textWidth;
	b.onClick = onClick;
	return b;
}

const primary = { color: PRIMARY_BG, lineColor: ORANGE, lineWidth: 2 };
const quiet = { color: hex("#121017", 0.75), lineColor: CLEAR, textColor: MUTED };
const hot = { color: EMBER, lineColor: hex("#ff9166"), textColor: hex("#14100c") };

const truncate = (text, n) => (text.length > n ? `${text.slice(0, n - 1)}…` : text);

function syncUI() {
	const run = state.run;
	const key = [
		state.screen,
		state.pack.id,
		run?.phase,
		run?.index,
		run?.pending ? run.pending.matches.length : "",
	].join("|");
	if (key !== uiKey) {
		uiKey = key;
		buildUI();
	}
	updateUI();
}

function buildUI() {
	l.uiSystem.destroyObjects();
	ui = {};
	ui.sound = button(vec2(-340, -48), vec2(96, 42), soundOn ? "♫ ON" : "♫ OFF", toggleSound, {
		ay: 1,
		...quiet,
		textHeight: 16,
	});
	if (state.screen === "home") buildHome();
	else if (state.screen === "play") buildPlay();
	else buildResults();
}

function buildHome() {
	ui.bg = new l.UITile(vec2(), vec2(), titleTile, hex("#a09888"));
	label(vec2(0, -300), vec2(680, 44), state.pack.title, { color: INK, textHeight: 32, outline: 3 });
	label(vec2(0, -252), vec2(680, 28), state.pack.description, {
		color: MUTED,
		textHeight: 18,
		outline: 2,
	});

	state.packs.forEach((pack, i) => {
		const x = (i - (state.packs.length - 1) / 2) * 184;
		const active = pack.id === state.pack.id;
		button(
			vec2(x, -202),
			vec2(172, 40),
			pack.title.toUpperCase(),
			() => push({ kind: "select", packId: pack.id }),
			{ ...(active ? primary : quiet), textHeight: 15 },
		);
	});

	button(vec2(0, -120), vec2(560, 86), "BEGIN DESCENT", () => push({ kind: "begin" }), {
		...primary,
		textHeight: 30,
	});
	const best = bestFor(state.pack.id);
	if (best > 0)
		label(vec2(0, -30), vec2(600, 26), `BEST · ${best.toLocaleString()} m`, {
			color: ORANGE,
			textHeight: 20,
			outline: 3,
		});
}

function sizeBackground() {
	if (!ui.bg) return;
	const side = max(NATIVE_H, (mainCanvasSize.x * NATIVE_H) / mainCanvasSize.y);
	ui.bg.size.set(side, side);
	ui.bg.localPos.set(0, (NATIVE_H - side) / 2);
}

function buildPlay() {
	const run = state.run;
	const pack = state.pack;
	const n = pack.questions.length;

	const hud = panel(vec2(0, 30), vec2(215, 100), { ay: -1, color: hex("#131118", 0.93) });
	hud.addChild(label(vec2(0, 28), vec2(180, 18), "DEPTH", { color: MUTED, textHeight: 13 }));
	ui.depthValue = hud.addChild(
		label(vec2(0, -10), vec2(195, 42), "0", { color: ORANGE, textHeight: 30 }),
	);

	const shown = min(n, 30);
	for (let i = 0; i < shown; i++)
		panel(vec2((i - (shown - 1) / 2) * 18, -44), vec2(13, 13), {
			ay: 1,
			color: i < run.index ? ORANGE : i === run.index ? EMBER : BLOCK_DARK,
			lineColor: i === run.index ? hex("#ff9166") : BLOCK_LINE,
		});
	label(vec2(0, -78), vec2(340, 20), `PROMPT ${min(run.index + 1, n)} OF ${n}`, {
		ay: 1,
		color: MUTED,
		textHeight: 14,
	});

	if (run.phase !== "result") {
		panel(vec2(0, 95), vec2(700, 215));
		label(vec2(0, 95), vec2(640, 110), pack.questions[run.index].prompt, { textHeight: 34 });
	}

	if (run.phase === "reading") {
		panel(vec2(0, -95), vec2(660, 72));
		ui.countdown = label(vec2(0, -95), vec2(620, 40), "", { color: MUTED, textHeight: 22 });
	}

	if (run.phase === "answer") {
		ui.clock = panel(vec2(-385, -200), vec2(84, 84), {
			color: CLEAR,
			lineWidth: 3,
			lineColor: hex("#ff8c1a", 0.55),
			cornerRadius: 42,
		});
		ui.clockText = label(vec2(-385, -200), vec2(70, 40), "", { color: ORANGE, textHeight: 32 });

		ui.guess = new GuessInput(vec2(-15, -200), vec2(560, 76));
		ui.guess.maxLength = 150;
		ui.guess.color = hex("#0c0a10");
		ui.guess.lineColor = hex("#8a5a24");
		ui.guess.lineWidth = 2;
		ui.guess.textColor = INK;
		ui.guess.textHeight = 30;

		button(
			vec2(330, -200),
			vec2(150, 76),
			"DIVE",
			() => push({ kind: "submit", text: ui.guess ? ui.guess.text : "" }),
			{ ...hot, textHeight: 26 },
		);

		const track = panel(vec2(-15, -252), vec2(560, 5), { color: TRACK, lineWidth: 0 });
		track.shadowColor = CLEAR;
		ui.fill = track.addChild(panel(vec2(), vec2(560, 5), { ax: -1, color: ORANGE, lineWidth: 0 }));
		ui.fill.shadowColor = CLEAR;

		ui.error = label(vec2(0, -292), vec2(780, 24), "", { color: ERROR_TEXT, textHeight: 18 });
		button(vec2(255, -330), vec2(190, 28), "skip round →", () => push({ kind: "skip" }), {
			...quiet,
			textHeight: 16,
		});
	}

	if (run.phase === "confirm") buildConfirm(run);
	if (run.phase === "result") buildReward(run);

	button(
		vec2(85, 42),
		vec2(132, 42),
		"⌂ ABANDON",
		() => {
			if (!l.uiSystem.confirmDialog)
				l.uiSystem.showConfirmDialog(
					"Leave this dive?",
					() => push({ kind: "home" }),
					() => {},
				);
		},
		{ ax: -1, ay: -1, ...quiet, textHeight: 16 },
	);
}

function buildConfirm(run) {
	dimmer();
	const matches = run.pending.matches.slice(0, 5);
	const h = 200 + matches.length * 76;
	const dlg = panel(vec2(0, 30), vec2(660, h), {
		color: hex("#141219"),
		lineColor: hex("#8a5a24"),
		lineWidth: 2,
	});
	dlg.addChild(label(vec2(0, h / 2 - 60), vec2(560, 48), "DID YOU MEAN?", { textHeight: 36 }));
	matches.forEach((match, i) => {
		dlg.addChild(
			button(
				vec2(0, h / 2 - 148 - i * 76),
				vec2(540, 62),
				match.text,
				() => push({ kind: "choose", index: i }),
				{ ...primary, textHeight: 24 },
			),
		);
	});
	dlg.addChild(
		button(vec2(-140, -h / 2 + 52), vec2(250, 54), "KEEP TYPING", () => push({ kind: "retry" }), {
			textHeight: 18,
		}),
	);
	dlg.addChild(
		button(vec2(140, -h / 2 + 52), vec2(250, 54), "AS TYPED", () => push({ kind: "asTyped" }), {
			...quiet,
			textHeight: 18,
		}),
	);
}

function buildReward(run) {
	const result = run.lastResult;
	const cat = result.category ? categoryOf(state.pack, result.category) : null;
	const tierColor = cat ? hex(cat.color) : MUTED;
	const card = panel(vec2(0, 55), vec2(680, 480));
	card.addChild(
		label(
			vec2(0, 150),
			vec2(140, 90),
			cat ? (TIER_GLYPHS[cat.id] ?? TIER_GLYPHS.default) : TIER_GLYPHS.none,
			{ color: tierColor, textHeight: 64 },
		),
	);
	card.addChild(
		label(vec2(0, 60), vec2(620, 50), (cat ? cat.name : "DRIFTING").toUpperCase(), {
			color: tierColor,
			textHeight: 38,
		}),
	);
	card.addChild(
		label(vec2(0, -10), vec2(620, 46), result.answer ? `“${result.answer}”` : result.raw, {
			color: INK,
			textHeight: 32,
		}),
	);
	card.addChild(
		label(
			vec2(0, -80),
			vec2(620, 36),
			result.answer
				? `+${result.points} PTS · ${(result.points * METERS_PER_POINT).toLocaleString()}m`
				: "NO DESCENT",
			{ color: tierColor, textHeight: 26 },
		),
	);
	button(
		vec2(0, -330),
		vec2(620, 84),
		run.index + 1 === state.pack.questions.length ? "SURFACE" : "DESCEND ▼",
		() => push({ kind: "next" }),
		{ ...primary, textHeight: 26 },
	);
}

function buildResults() {
	const run = state.run;
	const pack = state.pack;
	const depthM = run.total * METERS_PER_POINT;

	label(vec2(0, 400), vec2(760, 26), pack.title.toUpperCase(), { color: EMBER, textHeight: 19 });
	label(vec2(0, 330), vec2(720, 84), "YOU SURFACED.", {
		color: ORANGE,
		textHeight: 66,
		outline: 3,
		outlineColor: hex("#3a1d05"),
	});
	label(vec2(0, 232), vec2(640, 84), `${depthM.toLocaleString()} m`, {
		color: ORANGE,
		textHeight: 70,
	});
	label(
		vec2(0, 162),
		vec2(840, 28),
		`${run.total.toLocaleString()} / ${maxPoints(pack).toLocaleString()} points`,
		{
			color: MUTED,
			textHeight: 20,
		},
	);
	const best = bestFor(pack.id);
	if (best > 0)
		label(
			vec2(0, 120),
			vec2(720, 26),
			recordBeaten
				? `NEW RECORD · ${best.toLocaleString()} m`
				: `BEST · ${best.toLocaleString()} m`,
			{ color: EMBER, textHeight: 19 },
		);
	button(vec2(-170, 58), vec2(300, 64), "DIVE AGAIN", () => push({ kind: "begin" }), {
		...primary,
		textHeight: 20,
	});
	button(vec2(170, 58), vec2(300, 64), "PACKS", () => push({ kind: "home" }), { textHeight: 20 });

	let y = -40;
	run.results.forEach((result, i) => {
		const cat = result.category ? categoryOf(pack, result.category) : null;
		label(
			vec2(0, y - 21),
			vec2(820, 42),
			`${i + 1}. ${truncate(result.prompt, 40)} · ${truncate(result.answer ?? result.raw, 24)} · ${result.points} pts`,
			{ color: cat ? hex(cat.color) : MUTED, textHeight: 21 },
		);
		y -= 46;
	});
}

function dimmer() {
	const dim = panel(vec2(), vec2(4000, 2000), { color: hex("#05040a", 0.72), lineWidth: 0 });
	dim.shadowColor = CLEAR;
	dim.canBeHover = true;
	dim.interactive = true; // eats presses; widgets drawn after it stay clickable
	return dim;
}

function showToast(text) {
	if (!ui.toastPanel) {
		const p = panel(vec2(0, -392), vec2(780, 54), {
			color: hex("#241608", 0.95),
			lineColor: hex("#8a5a24"),
		});
		ui.toastText = p.addChild(label(vec2(), vec2(740, 40), "", { color: INK, textHeight: 20 }));
		ui.toastPanel = p;
	}
	ui.toastText.text = text;
	ui.toastPanel.visible = true;
	toastUntil = l.time + 4.5;
}

function updateUI() {
	sizeBackground();
	if (toastUntil && l.time > toastUntil && ui.toastPanel) {
		ui.toastPanel.visible = false;
		toastUntil = 0;
	}
	const run = state.run;
	if (state.screen !== "play" || !run) return;

	if (ui.depthValue) ui.depthValue.text = `${round(state.depth).toLocaleString()}m`;

	if (run.phase === "reading" && ui.countdown) ui.countdown.text = `${max(1, ceil(run.readLeft))}`;

	if (run.phase === "answer") {
		const seconds = max(0, ceil(run.timeLeft));
		const urgent = seconds <= 5;
		if (ui.clockText) {
			ui.clockText.text = `${seconds}`;
			ui.clockText.textColor = urgent ? EMBER : ORANGE;
		}
		if (ui.clock) ui.clock.lineColor = urgent ? EMBER : hex("#ff8c1a", 0.55);
		if (ui.fill) ui.fill.size.x = 560 * clamp(run.timeLeft / state.pack.seconds, 0, 1);
		if (ui.error) ui.error.text = run.error ?? "";
		// keep the caret in the field unless a dialog owns the keyboard
		if (ui.guess && !l.uiSystem.confirmDialog && l.uiSystem.keyInputObject !== ui.guess)
			ui.guess.click(false);
	}
}

l.engineInit(gameInit, gameUpdate, gameUpdatePost, gameRender, gameRenderPost);
