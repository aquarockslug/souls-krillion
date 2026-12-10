import deepCutURL from "../assets/deep-cut.png";
import favicon from "../assets/favicon.png";
import krillURL from "../assets/krill.png";
import planktonURL from "../assets/plankton.png";
import rareURL from "../assets/rare.png";
import schoolerURL from "../assets/schooler.png";
import * as l from "../vendor/littlejs.esm.js";
import { categoryOf, DEMO_PACK, maxCategoryPoints, maxPoints, TIER_GLYPHS } from "./pack.js";
import { Bubbles, buildSurfaceScene, FishSchool, Jellies, Krill } from "./sprites.js";
import { freezeState, initialState, landmark, METERS_PER_POINT, step } from "./state.js";

// biome-ignore format: un-prefix frequently used littlejs functions
const { vec2, vec3, rgb, Color, clamp, min, max, ceil, round } = l;

/** World units per metre of depth — the diver sinks one unit per 10 m. */
const UNITS_PER_METER = 0.1;
/** The UI lays out in a virtual 900-pixel-tall canvas, centred on (0, 0). */
const NATIVE_H = 900;

const hex = (h, a = 1) =>
	new Color(
		parseInt(h.slice(1, 3), 16) / 255,
		parseInt(h.slice(3, 5), 16) / 255,
		parseInt(h.slice(5, 7), 16) / 255,
		a,
	);

// The original Deep Dive palette
const INK = hex("#e0e9f5");
const MUTED = hex("#93a6c4");
const CYAN = hex("#5de3f9");
const PINK = hex("#ff528d");
const PANEL = hex("#0c182b", 0.94);
const LINE = hex("#354963");
const BUTTON = hex("#111f34");
const HOVER = hex("#223b56");
const BUTTON_LINE = hex("#657b98");
const PRIMARY_BG = hex("#122037");
const ERROR_TEXT = hex("#ffbad0");
const BLOCK_DARK = hex("#09172b");
const BLOCK_LINE = hex("#7d8fa8");
const TRACK = hex("#102336");
const MY_ANSWER = hex("#abf0d5");
const CLEAR = new Color(0, 0, 0, 0);
const SKY_TOP = hex("#91c9da");
const SKY_HORIZON = hex("#e0f3f5");

// --- shell state (all side effects live here) ---
let state = initialState(DEMO_PACK); // state.js owns the game rules
let saved = { best: 0, sound: true };
let soundOn = true;
let recordBeaten = false;
let pendingActions = []; // UI/keyboard events queued for the next step()
const cues = []; // {at, fn} — frame-synced sound scheduling
let krill;
let fishSchool;
let jellies;
let bubbles;
const tierTiles = {}; // category id -> TileInfo for reward icons
let camYaw = 0;
let pulse = 0; // camera kick when an answer sinks us

// UI bookkeeping
let ui = {}; // refs to widgets updated per frame
let uiKey = ""; // what the current widgets represent
let dialogName = null; // 'help' | 'credits' | null
let expandedLog = -1; // results screen: which question's answers are open
let toastUntil = 0;

const push = (action) => pendingActions.push(action);

window.onload = () => {
	if (!PRODUCTION) {
		l.setDebugWatermark(false);
		window.l = l;
		Object.defineProperty(window, "state", { get: () => state });
		window.pushAction = push; // drive the game from the console/CDP in tests
		new EventSource("/esbuild").addEventListener("change", () => location.reload()); // reload on rebuild
	}
	// favicon can't be referenced from index.html, so it's imported and injected here
	const link = document.createElement("link");
	link.rel = "icon";
	link.href = favicon;
	document.head.append(link);
};

// ---------------------------------------------------------------------------
// Sound (ZzFX only — no hand-rolled WebAudio)

const WAVE = { sine: 0, triangle: 1 };
const S = {};

/** A zzfx Sound for a simple tone; slide 1 is ~500 Hz/s, so convert the sweep. */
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
	const notes = [0, 1, 2, points / maxCategoryPoints(state.pack) > 0.8 ? 4 : 3];
	notes.forEach((note, i) => {
		cue(i * 0.1, () => S.chime[note].play());
	});
}

const playSplash = () => {
	S.splashTone.play();
	S.splashNoise.play();
};

/** Turn the pure state's event list into sounds, toasts and save writes. */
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
				pulse = 1;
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

function saveBest(depthMeters) {
	const depth = round(depthMeters);
	recordBeaten = depth > (saved.best || 0);
	saved.best = max(saved.best || 0, depth);
	l.writeSaveData("deepdive", { best: saved.best, sound: soundOn });
}

function toggleSound() {
	soundOn = !soundOn;
	l.setSoundEnable(soundOn);
	saved.sound = soundOn;
	l.writeSaveData("deepdive", { best: saved.best, sound: soundOn });
	if (ui.sound) ui.sound.text = soundOn ? "♫ SOUND ON" : "♫ SOUND OFF";
	if (soundOn) S.beep.play();
}

// ---------------------------------------------------------------------------
// Engine callbacks

async function gameInit() {
	// textures: the krill diver doubles as the "One in a Krillion" tier icon
	const krillTex = await l.loadTexture(1, krillURL);
	const iconTextures = {
		plankton: await l.loadTexture(2, planktonURL),
		schooler: await l.loadTexture(3, schoolerURL),
		rare: await l.loadTexture(4, rareURL),
		"deep-cut": await l.loadTexture(5, deepCutURL),
		krillion: krillTex,
	};
	for (const [id, tex] of Object.entries(iconTextures)) {
		tex.setPixelated(true);
		tierTiles[id] = new l.TileInfo(vec2(), tex.size.copy(), tex);
	}

	new l.Render3DPlugin();
	l.render3D.setSky(SKY_TOP, SKY_HORIZON, rgb(10 / 255, 69 / 255, 105 / 255), 0.62);
	l.render3D.setFog(10, 100);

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

	initSounds();
	saved = l.readSaveData("deepdive", { best: 0, sound: true });
	soundOn = saved.sound !== false;
	l.setSoundEnable(soundOn);

	// the underwater scene: surface, diver and ambient life
	buildSurfaceScene();
	krill = new Krill(krillTex);
	fishSchool = new FishSchool();
	jellies = new Jellies();
	bubbles = new Bubbles();
}

function gameUpdate() {
	const input = { actions: pendingActions };
	pendingActions = [];

	state = step(state, input, l.timeDelta);
	if (!PRODUCTION) freezeState(state); // catch accidental writes in dev

	runCues();
	consumeEvents();

	// pose the diver at the pure depth and keep the sea life around her
	const focus = vec3(0, -state.depth * UNITS_PER_METER, 0);
	krill.baseY = focus.y;
	fishSchool.update(focus);
	jellies.update(focus, state.depth);
	bubbles.update(focus);
	updateWater(state.depth);

	pulse *= 0.94;
	camYaw += l.timeDelta * (state.screen === "home" ? 0.09 : 0.035);

	syncUI();
}

function gameUpdatePost() {
	// slow orbit around the diver; a scored answer kicks the camera back a little
	const target = vec3(0, krill.pos3D.y + 0.3, 0);
	const diving = state.screen === "play";
	const distance = (diving ? 10 : 13) + pulse * 2.2;
	l.render3D.camera.orbit(target, distance, camYaw, diving ? 0.45 : 0.3);
}

function gameRender() {}
function gameRenderPost() {}

/** Sky, fog and sun follow the depth: bright surface palette to the black hadal blue. */
function updateWater(depth) {
	const deep = clamp(depth / 3500, 0, 1);
	const submerged = clamp(depth / 120, 0, 1); // crossfade as we slip under
	const oceanTop = rgb((10 - 7 * deep) / 255, (69 - 52 * deep) / 255, (105 - 72 * deep) / 255);
	const oceanBottom = rgb(3 / 255, (31 - 22 * deep) / 255, (52 - 30 * deep) / 255);
	const top = lerpColor(SKY_TOP, oceanTop, submerged);
	const horizon = lerpColor(SKY_HORIZON, lerpColor(oceanTop, oceanBottom, 0.45), submerged);
	l.render3D.setSky(top, horizon, oceanBottom, 0.62 - deep * 0.4);
	l.render3D.setFog(10, 100 - deep * 62);
	const sun = 1 - deep * 0.85;
	l.render3D.sunColor = new Color(sun, sun, min(1, sun * 1.05));
}

const lerpColor = (a, b, t) =>
	new Color(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t, 1);

// ---------------------------------------------------------------------------
// UI widgets

/** Answer field: Enter submits without leaving edit mode (unlike stock UITextInput). */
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
	if (o.color) p.color = o.color;
	p.lineWidth = o.lineWidth ?? 1;
	p.lineColor = o.lineColor ?? LINE;
	if (o.transparent) {
		p.color = CLEAR;
		p.lineWidth = 0;
		p.shadowColor = CLEAR;
	}
	if (o.cornerRadius) p.cornerRadius = o.cornerRadius;
	p.canBeHover = o.hover ?? false;
	return p;
}

function label(pos, size, text, o = {}) {
	const t = new l.UIText(pos, size, text, o.align ?? "center");
	t.anchor.set(o.ax ?? 0, o.ay ?? 0);
	t.textColor = o.color ?? INK;
	if (o.textHeight) t.textHeight = o.textHeight;
	if (o.textWidth) t.textWidth = o.textWidth;
	if (o.outline) {
		t.textLineWidth = o.outline;
		t.textLineColor = o.outlineColor ?? hex("#020811");
	}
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

const primary = { color: PRIMARY_BG, lineColor: CYAN, lineWidth: 2 };
const quiet = { color: hex("#0c1c2c", 0.75), lineColor: CLEAR, textColor: MUTED };
const pink = { color: PINK, lineColor: hex("#ff8eb8"), textColor: hex("#11182d") };

const truncate = (text, n) => (text.length > n ? `${text.slice(0, n - 1)}…` : text);

function syncUI() {
	const run = state.run;
	const key = [
		state.screen,
		dialogName,
		run?.phase,
		run?.index,
		run?.pending ? run.pending.matches.length : "",
		expandedLog,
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
	ui.sound = button(
		vec2(-340, -48),
		vec2(128, 42),
		soundOn ? "♫ SOUND ON" : "♫ SOUND OFF",
		toggleSound,
		{ ay: 1, ...quiet, textHeight: 16 },
	);
	if (state.screen === "home") buildHome();
	else if (state.screen === "play") buildPlay();
	else buildResults();
	if (dialogName) buildDialog(dialogName);
}

function buildHome() {
	const pack = state.pack;
	label(vec2(0, 200), vec2(800, 130), "DEEP DIVE", {
		color: hex("#def9ff"),
		textHeight: 104,
		outline: 4,
		outlineColor: PINK,
	});
	label(vec2(0, 108), vec2(600, 34), "THE CUSTOM DESCENT", {
		color: hex("#188aa8"),
		textHeight: 26,
	});
	label(
		vec2(0, 58),
		vec2(840, 26),
		`${pack.questions.length} prompts · ${pack.seconds} seconds each · rarer answers sink deeper`,
		{ color: hex("#466981"), textHeight: 18 },
	);
	label(vec2(0, -30), vec2(680, 44), pack.title, { color: hex("#f0ecff"), textHeight: 32 });
	label(vec2(0, -92), vec2(760, 60), pack.description, { color: hex("#a7bcd4"), textHeight: 20 });
	button(vec2(0, -205), vec2(560, 86), "▼ BEGIN DESCENT ▼", () => push({ kind: "begin" }), {
		...primary,
		textHeight: 30,
	});
	button(vec2(-160, -320), vec2(280, 54), "▸ HOW TO PLAY", () => (dialogName = "help"), {
		textHeight: 18,
	});
	button(vec2(160, -320), vec2(280, 54), "ABOUT / CREDITS", () => (dialogName = "credits"), {
		textHeight: 18,
	});
	if (saved.best > 0)
		label(vec2(0, -385), vec2(600, 26), `BEST DEPTH · ${saved.best.toLocaleString()} m`, {
			color: PINK,
			textHeight: 20,
		});
	label(vec2(0, -425), vec2(760, 22), "CUSTOM TRIVIA · ENTIRELY OFFLINE · BUILT WITH LITTLEJS", {
		color: hex("#7a94b1"),
		textHeight: 15,
	});
}

function buildPlay() {
	const run = state.run;
	const pack = state.pack;
	const n = pack.questions.length;

	// HUD: depth and score boxes
	ui.depthValue = hudBox(-1, "DEPTH", CYAN);
	ui.scoreValue = hudBox(1, "SCORE", PINK);

	// round blocks + prompt counter
	const shown = min(n, 30);
	for (let i = 0; i < shown; i++)
		panel(vec2((i - (shown - 1) / 2) * 18, -44), vec2(13, 13), {
			ay: 1,
			color: i < run.index ? CYAN : i === run.index ? PINK : BLOCK_DARK,
			lineColor: i === run.index ? hex("#ff91bc") : BLOCK_LINE,
		});
	label(vec2(0, -78), vec2(340, 20), `PROMPT ${min(run.index + 1, n)} OF ${n}`, {
		ay: 1,
		color: hex("#9bbad0"),
		textHeight: 14,
	});

	// the prompt card (hidden once the round is locked and the reward shows)
	if (run.phase !== "result") {
		panel(vec2(0, 95), vec2(700, 215));
		label(vec2(0, 172), vec2(520, 22), `PROMPT ${min(run.index + 1, n)} OF ${n}`, {
			color: PINK,
			textHeight: 17,
		});
		label(vec2(0, 95), vec2(640, 110), pack.questions[run.index].prompt, { textHeight: 34 });
		label(vec2(0, 18), vec2(520, 20), "▼ rarer answers sink deeper ▼", {
			color: MUTED,
			textHeight: 15,
		});
	}

	if (run.phase === "reading") {
		panel(vec2(0, -95), vec2(660, 72));
		ui.countdown = label(vec2(0, -95), vec2(620, 40), "", {
			color: hex("#abc4db"),
			textHeight: 22,
		});
	}

	if (run.phase === "answer") {
		ui.clock = panel(vec2(-385, -200), vec2(84, 84), {
			color: CLEAR,
			lineWidth: 3,
			lineColor: hex("#67dced", 0.55),
			cornerRadius: 42,
		});
		ui.clockText = label(vec2(-385, -200), vec2(70, 40), "", { color: CYAN, textHeight: 32 });

		ui.guess = new GuessInput(vec2(-15, -200), vec2(560, 76));
		ui.guess.maxLength = 150;
		ui.guess.color = hex("#081426");
		ui.guess.lineColor = hex("#4aa6c1");
		ui.guess.lineWidth = 2;
		ui.guess.textColor = INK;
		ui.guess.textHeight = 30;

		button(
			vec2(330, -200),
			vec2(150, 76),
			"DIVE",
			() => push({ kind: "submit", text: ui.guess ? ui.guess.text : "" }),
			{ ...pink, textHeight: 26 },
		);

		const track = panel(vec2(-15, -252), vec2(560, 5), { color: TRACK, lineWidth: 0 });
		track.shadowColor = CLEAR;
		ui.fill = track.addChild(panel(vec2(), vec2(560, 5), { ax: -1, color: CYAN, lineWidth: 0 }));
		ui.fill.shadowColor = CLEAR;

		ui.error = label(vec2(0, -292), vec2(780, 24), "", { color: ERROR_TEXT, textHeight: 18 });
		label(vec2(-140, -330), vec2(450, 22), "Invalid answers? Keep trying until time runs out.", {
			color: MUTED,
			textHeight: 14,
		});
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
					"Leave this dive? Your current run will end.",
					() => push({ kind: "home" }),
					() => {},
				);
		},
		{ ax: -1, ay: -1, ...quiet, textHeight: 16 },
	);

	buildRuler();
	ui.landmarkLabel = label(vec2(290, -100), vec2(430, 22), "", {
		ax: -1,
		align: "left",
		color: hex("#c1d7e0", 0.35),
		textHeight: 16,
		textWidth: 430,
	});
}

function hudBox(side, title, valueColor) {
	const box = panel(vec2(-side * 128, -78), vec2(215, 100), {
		ax: side,
		ay: 1,
		color: hex("#0d1c30", 0.93),
	});
	box.addChild(label(vec2(0, 28), vec2(180, 18), title, { color: hex("#a4b6d3"), textHeight: 13 }));
	return box.addChild(
		label(vec2(0, -10), vec2(195, 42), "0", { color: valueColor, textHeight: 30 }),
	);
}

function buildConfirm(run) {
	const dim = dimmer();
	const matches = run.pending.matches.slice(0, 5);
	const h = 330 + matches.length * 76;
	const dlg = panel(vec2(0, 30), vec2(660, h), {
		color: hex("#101c30"),
		lineColor: hex("#5da7bb"),
		lineWidth: 2,
	});
	dlg.addChild(
		label(vec2(0, h / 2 - 45), vec2(580, 22), "A TINY COURSE CORRECTION", {
			color: PINK,
			textHeight: 17,
		}),
	);
	dlg.addChild(label(vec2(0, h / 2 - 105), vec2(560, 48), "DID YOU MEAN…?", { textHeight: 36 }));
	dlg.addChild(
		label(
			vec2(0, h / 2 - 178),
			vec2(580, 60),
			`You typed “${run.pending.raw}”. The clock is paused while you choose.`,
			{
				color: MUTED,
				textHeight: 19,
			},
		),
	);
	matches.forEach((match, i) => {
		dlg.addChild(
			button(
				vec2(0, h / 2 - 258 - i * 76),
				vec2(540, 62),
				match.text,
				() => push({ kind: "choose", index: i }),
				{
					...primary,
					textHeight: 24,
				},
			),
		);
	});
	dlg.addChild(
		button(vec2(-140, -h / 2 + 52), vec2(250, 54), "KEEP TYPING", () => push({ kind: "retry" }), {
			textHeight: 18,
		}),
	);
	dlg.addChild(
		button(
			vec2(140, -h / 2 + 52),
			vec2(250, 54),
			"SUBMIT AS TYPED",
			() => push({ kind: "asTyped" }),
			{
				...quiet,
				textHeight: 18,
			},
		),
	);
}

function buildReward(run) {
	const result = run.lastResult;
	const cat = result.category ? categoryOf(state.pack, result.category) : null;
	const tierColor = cat ? hex(cat.color) : hex("#8ea5c2");
	const card = panel(vec2(0, 55), vec2(680, 560));

	const iconTile = cat ? tierTiles[cat.id] : undefined;
	if (iconTile) card.addChild(new l.UITile(vec2(0, 195), vec2(120, 120), iconTile));
	else
		card.addChild(
			label(
				vec2(0, 195),
				vec2(140, 90),
				cat ? (TIER_GLYPHS[cat.id] ?? TIER_GLYPHS.default) : TIER_GLYPHS.none,
				{
					color: tierColor,
					textHeight: 64,
				},
			),
		);
	card.addChild(
		label(vec2(0, 95), vec2(620, 50), (cat ? cat.name : "DRIFTING").toUpperCase(), {
			color: tierColor,
			textHeight: 38,
		}),
	);
	card.addChild(
		label(vec2(0, 20), vec2(620, 46), result.answer ? `“${result.answer}”` : result.raw, {
			color: hex("#e6edff"),
			textHeight: 32,
		}),
	);
	card.addChild(
		label(
			vec2(0, -50),
			vec2(620, 36),
			result.answer
				? `+${result.points} PTS · SINK ${(result.points * METERS_PER_POINT).toLocaleString()}m`
				: "NO DESCENT THIS ROUND",
			{ color: tierColor, textHeight: 26 },
		),
	);
	card.addChild(
		label(
			vec2(0, -110),
			vec2(620, 28),
			result.corrected
				? "Typo corrected. Answer locked."
				: result.answer
					? "Answer locked. Down we go."
					: "Another question waits below.",
			{ color: MUTED, textHeight: 19 },
		),
	);

	const last = run.index + 1 === state.pack.questions.length;
	button(
		vec2(0, -330),
		vec2(620, 84),
		last ? "▲ SURFACE & VIEW RESULTS" : "DESCEND ▼",
		() => push({ kind: "next" }),
		{
			...primary,
			textHeight: 26,
		},
	);
}

function buildResults() {
	const run = state.run;
	const pack = state.pack;
	const depthM = run.total * METERS_PER_POINT;
	const accepted = run.results.filter((r) => r.answer).length;

	label(vec2(0, 400), vec2(760, 26), pack.title.toUpperCase(), { color: PINK, textHeight: 19 });
	label(vec2(0, 330), vec2(720, 84), "YOU SURFACED.", {
		color: CYAN,
		textHeight: 66,
		outline: 3,
		outlineColor: hex("#10394b"),
	});
	label(vec2(0, 232), vec2(640, 84), `${depthM.toLocaleString()} m`, {
		color: CYAN,
		textHeight: 70,
	});
	label(
		vec2(0, 162),
		vec2(840, 28),
		`${run.total.toLocaleString()} / ${maxPoints(pack).toLocaleString()} points · ${accepted} / ${pack.questions.length} accepted`,
		{ color: MUTED, textHeight: 20 },
	);
	if (saved.best > 0)
		label(
			vec2(0, 120),
			vec2(720, 26),
			recordBeaten
				? `NEW RECORD · ${saved.best.toLocaleString()} m`
				: `BEST DEPTH · ${saved.best.toLocaleString()} m`,
			{
				color: PINK,
				textHeight: 19,
			},
		);
	button(
		vec2(-170, 58),
		vec2(300, 64),
		"DIVE AGAIN",
		() => {
			expandedLog = -1;
			push({ kind: "begin" });
		},
		{ ...primary, textHeight: 20 },
	);
	button(vec2(170, 58), vec2(300, 64), "BACK TO SURFACE", () => push({ kind: "home" }), {
		textHeight: 20,
	});
	label(vec2(0, -5), vec2(780, 22), "▼ click a question to explore every possible answer ▼", {
		color: MUTED,
		textHeight: 15,
	});

	let y = -40;
	run.results.forEach((result, i) => {
		const cat = result.category ? categoryOf(pack, result.category) : null;
		const rowText = `${i + 1}. ${truncate(result.prompt, 40)}  ·  ${truncate(result.answer ?? result.raw, 24)}${
			result.corrected ? " (typo)" : ""
		}  ·  ${result.points} pts${cat ? ` · ${cat.name}` : ""}`;
		button(
			vec2(0, y - 21),
			vec2(820, 42),
			rowText,
			() => {
				expandedLog = expandedLog === i ? -1 : i;
			},
			{
				color: PANEL,
				lineColor: hex("#425671"),
				textColor: cat ? hex(cat.color) : MUTED,
				align: "left",
				textHeight: 21,
				textWidth: 790,
			},
		);
		y -= 46;
		if (expandedLog === i) y = buildAnswerReveal(pack.questions[i], result, y);
	});
}

/** The expanded answer browser for one results row; returns the new cursor y. */
function buildAnswerReveal(question, result, y) {
	const groups = state.pack.categories
		.slice()
		.sort((a, b) => b.points - a.points)
		.map((cat) => ({
			cat,
			list: question.answers
				.filter((a) => a.category === cat.id)
				.sort((a, b) => a.text.localeCompare(b.text)),
		}))
		.filter((g) => g.list.length);
	const rows = groups.reduce((count, g) => count + 1 + g.list.length, 0);
	const h = rows * 23 + 18;
	const box = panel(vec2(0, y - h / 2), vec2(820, h), {
		color: hex("#0b172b", 0.92),
		lineColor: hex("#425671"),
	});
	let ry = h / 2 - 16;
	for (const group of groups) {
		box.addChild(
			label(
				vec2(0, ry),
				vec2(790, 21),
				`${group.cat.name} (${group.list.length}) · ${group.cat.points} pts`,
				{
					align: "left",
					color: hex(group.cat.color),
					textHeight: 17,
					textWidth: 780,
				},
			),
		);
		ry -= 23;
		for (const answer of group.list) {
			const mine = result.answer === answer.text;
			box.addChild(
				label(
					vec2(0, ry),
					vec2(790, 20),
					`${mine ? "✓" : "·"} ${answer.text}${mine ? "   YOUR ANSWER" : ""}`,
					{
						align: "left",
						color: mine ? MY_ANSWER : hex("#c6d4e8"),
						textHeight: 17,
						textWidth: 780,
					},
				),
			);
			ry -= 23;
		}
	}
	return y - h - 8;
}

/** A full-screen dim that also swallows clicks, so dialogs are modal. */
function dimmer() {
	const dim = panel(vec2(), vec2(4000, 2000), { color: hex("#00091b", 0.72), lineWidth: 0 });
	dim.shadowColor = CLEAR;
	dim.canBeHover = true;
	dim.interactive = true; // eats presses; widgets drawn after it stay clickable
	return dim;
}

const HELP_TEXT =
	"Answer each prompt before the clock runs out. Rarer answers score more, and every point takes you 10 metres deeper.\n\nInvalid answer? Try again while the timer keeps running. A one-letter typo or a swapped adjacent pair gets a confirmation — the clock pauses while you choose.\n\nAccepted answers lock the round. Skip a round to drift on without points. You can browse every possible answer once you surface.";
const CREDITS_TEXT =
	"An independent, offline custom-trivia descent, ported to LittleJS.\n\nOriginal game, tier art and krill: Deep Dive by @erlinghaalandcat, inspired by krillion.io and not affiliated with it. Tier sprites embedded from krillion.io; original asset rights remain with their creators. Pixel font: VT323 by Peter Hull (SIL Open Font License).\n\nEngine: LittleJS · Sound: ZzFX";

function buildDialog(name) {
	const dim = dimmer();
	const dlg = panel(vec2(), vec2(780, 640), {
		color: hex("#101c30"),
		lineColor: hex("#5da7bb"),
		lineWidth: 2,
	});
	if (name === "help") {
		dlg.addChild(
			label(vec2(0, 262), vec2(600, 46), "HOW TO DIVE", { color: CYAN, textHeight: 36 }),
		);
		dlg.addChild(label(vec2(0, 30), vec2(690, 400), HELP_TEXT, { color: MUTED, textHeight: 23 }));
	} else {
		dlg.addChild(
			label(vec2(0, 262), vec2(680, 46), "DEEP DIVE · LITTLEJS EDITION", {
				color: CYAN,
				textHeight: 30,
			}),
		);
		dlg.addChild(
			label(vec2(0, 20), vec2(700, 420), CREDITS_TEXT, { color: MUTED, textHeight: 23 }),
		);
	}
	dlg.addChild(
		button(vec2(0, -262), vec2(280, 58), "GOT IT", () => (dialogName = null), {
			...primary,
			textHeight: 20,
		}),
	);
}

/** The metre ruler on the right edge, drawn in the UI pass from live state. */
function buildRuler() {
	const ruler = panel(vec2(-64, -20), vec2(110, 620), { ax: 1, transparent: true });
	ruler.onRender = () => {
		const p = ruler.nativePos;
		const half = ruler.size.y / 2;
		const lineX = p.x + 45;
		const pxPerMeter = 0.26; // 26 px per 100 m
		l.uiSystem.drawLine(vec2(lineX, p.y - half), vec2(lineX, p.y + half), 2, hex("#acd9e8", 0.28));
		const depth = state.depth;
		const first = max(0, ceil((depth - half / pxPerMeter) / 100) * 100);
		for (let d = first; ; d += 100) {
			const y = p.y + (depth - d) * pxPerMeter;
			if (y < p.y - half) break;
			if (y > p.y + half) continue;
			const long = d % 200 === 0;
			l.uiSystem.drawLine(vec2(lineX - (long ? 9 : 5), y), vec2(lineX, y), 2, hex("#98ccdd", 0.3));
			if (long)
				l.drawTextScreen(
					`${d}m`,
					vec2(lineX - 14, y),
					14,
					hex("#a1c3d1", 0.5),
					0,
					undefined,
					"right",
					"monospace",
				);
		}
	};
	ui.ruler = ruler;
}

function showToast(text) {
	if (!ui.toastPanel) {
		const p = panel(vec2(0, -392), vec2(780, 54), {
			color: hex("#142b3c", 0.95),
			lineColor: hex("#5db4bd"),
		});
		ui.toastText = p.addChild(
			label(vec2(), vec2(740, 40), "", { color: hex("#e1f2ff"), textHeight: 20 }),
		);
		ui.toastPanel = p;
	}
	ui.toastText.text = text;
	ui.toastPanel.visible = true;
	toastUntil = l.time + 4.5;
}

/** Per-frame widget updates: numbers, clock, progress bar, focus. */
function updateUI() {
	if (toastUntil && l.time > toastUntil && ui.toastPanel) {
		ui.toastPanel.visible = false;
		toastUntil = 0;
	}
	const run = state.run;
	if (state.screen !== "play" || !run) return;

	if (ui.depthValue) ui.depthValue.text = `${round(state.depth).toLocaleString()}m`;
	if (ui.scoreValue) ui.scoreValue.text = run.total.toLocaleString();
	if (ui.landmarkLabel) ui.landmarkLabel.text = landmark(state.depth);

	if (run.phase === "reading" && ui.countdown)
		ui.countdown.text = `descending · the clock starts in ${max(1, ceil(run.readLeft))}`;

	if (run.phase === "answer") {
		const seconds = max(0, ceil(run.timeLeft));
		const urgent = seconds <= 5;
		if (ui.clockText) {
			ui.clockText.text = `${seconds}`;
			ui.clockText.textColor = urgent ? PINK : CYAN;
		}
		if (ui.clock) ui.clock.lineColor = urgent ? PINK : hex("#67dced", 0.55);
		if (ui.fill) ui.fill.size.x = 560 * clamp(run.timeLeft / state.pack.seconds, 0, 1);
		if (ui.error) ui.error.text = run.error ?? "";
		// keep the caret in the field unless a dialog owns the keyboard
		if (
			ui.guess &&
			!dialogName &&
			!l.uiSystem.confirmDialog &&
			l.uiSystem.keyInputObject !== ui.guess
		)
			ui.guess.click(false);
	}
}

// Enter/Escape shortcuts, mirroring the original's autofocused buttons and modal
window.addEventListener("keydown", (e) => {
	if (!state) return;
	const run = state.run;
	if (e.key === "Escape") {
		if (dialogName) dialogName = null;
		else if (run?.phase === "confirm") push({ kind: "retry" });
	} else if (e.key === "Enter" && !dialogName) {
		if (state.screen === "home") push({ kind: "begin" });
		else if (state.screen === "results" && !e.repeat) {
			expandedLog = -1;
			push({ kind: "begin" });
		} else if (run?.phase === "result") push({ kind: "next" });
	}
});

l.engineInit(gameInit, gameUpdate, gameUpdatePost, gameRender, gameRenderPost);
