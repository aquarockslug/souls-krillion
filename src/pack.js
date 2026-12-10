/**
 * Deep Dive pack data and answer-matching rules.
 * Pure module — imports nothing from the engine (see AGENTS.md).
 */

const clone = (value) => JSON.parse(JSON.stringify(value));

/** The six built-in tiers; an answer's category decides how deep it sinks. */
export const DEFAULT_CATEGORIES = [
	{ id: "plankton", name: "Plankton", points: 10, color: "#afbdcb" },
	{ id: "too-clever", name: "Too Clever", points: 15, color: "#ffb16b" },
	{ id: "schooler", name: "Schooler", points: 30, color: "#79cfdf" },
	{ id: "rare", name: "Rare", points: 60, color: "#6af0bb" },
	{ id: "deep-cut", name: "Deep Cut", points: 85, color: "#c49aff" },
	{ id: "krillion", name: "One in a Krillion", points: 100, color: "#ff5896" },
];

/** The shipped expedition, in the original version-1 pack format (points per answer). */
const DEMO_V1 = {
	format: "deep-dive",
	version: 1,
	title: "Below the obvious",
	description: "Seven little tests of your big, strange brain. Find the less obvious answer.",
	seconds: 25,
	questions: [
		{
			prompt: "Name a planet in our solar system.",
			answers: [
				["Earth", 10, "Terra"],
				["Mars", 20, ""],
				["Jupiter", 30, ""],
				["Saturn", 40, ""],
				["Venus", 55, ""],
				["Mercury", 70, ""],
				["Neptune", 85, ""],
				["Uranus", 100, ""],
			],
		},
		{
			prompt: "Name a piece in standard chess.",
			answers: [
				["King", 10, ""],
				["Queen", 20, ""],
				["Pawn", 35, ""],
				["Knight", 65, ""],
				["Bishop", 80, ""],
				["Rook", 100, ""],
			],
		},
		{
			prompt: "Name a country that shares a land border with Myanmar.",
			answers: [
				["Thailand", 10, ""],
				["China", 25, ""],
				["India", 50, ""],
				["Bangladesh", 80, ""],
				["Laos", 100, "Lao PDR"],
			],
		},
		{
			prompt: "Name one of the eight living species of bear.",
			answers: [
				["Polar bear", 10, "Polar"],
				["Giant panda", 20, "Panda|Panda bear"],
				["Brown bear", 30, "Brown|Grizzly|Grizzly bear"],
				["American black bear", 45, "Black bear"],
				["Asian black bear", 65, "Asiatic black bear|Moon bear"],
				["Sun bear", 80, ""],
				["Sloth bear", 90, ""],
				["Spectacled bear", 100, "Andean bear"],
			],
		},
		{
			prompt: "Name one of the five Platonic solids.",
			answers: [
				["Cube", 10, "Hexahedron"],
				["Tetrahedron", 35, ""],
				["Octahedron", 60, ""],
				["Dodecahedron", 85, ""],
				["Icosahedron", 100, ""],
			],
		},
		{
			prompt: "Name a month with exactly 30 days.",
			answers: [
				["April", 10, ""],
				["June", 40, ""],
				["September", 75, ""],
				["November", 100, ""],
			],
		},
		{
			prompt: "Name a noble gas element.",
			answers: [
				["Helium", 10, "He"],
				["Neon", 25, "Ne"],
				["Argon", 45, "Ar"],
				["Krypton", 65, "Kr"],
				["Xenon", 85, "Xe"],
				["Radon", 95, "Rn"],
				["Oganesson", 100, "Og"],
			],
		},
	].map((q) => ({
		...q,
		answers: q.answers.map(([text, points, aliases]) => ({
			text,
			points,
			aliases: aliases ? aliases.split("|") : [],
		})),
	})),
};

/** Upgrade a version-1 pack (points per answer) to version 2 (categories), like the original. */
export function migrate(input) {
	const pack = clone(input);
	if (pack.version === 1) {
		pack.categories = clone(DEFAULT_CATEGORIES);
		for (const question of pack.questions)
			for (const answer of question.answers) {
				let category = pack.categories.find((c) => c.points === answer.points);
				if (!category) {
					category = {
						id: `legacy-${answer.points}`,
						name: `${answer.points} points`,
						points: answer.points,
						color: "#9bacc5",
					};
					pack.categories.push(category);
				}
				answer.category = category.id;
				delete answer.points;
			}
		pack.version = 2;
	}
	return pack;
}

/** The expedition this build ships with, already in the version-2 shape. */
export const DEMO_PACK = migrate(DEMO_V1);

/** Case/whitespace/unicode-insensitive form used for every comparison. */
export const normalize = (text) =>
	String(text).normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");

/** True when the two normalized strings are one edit apart (typo, drop/extra letter, adjacent swap). */
export function oneOff(a, b) {
	const left = Array.from(a);
	const right = Array.from(b);
	if (Math.abs(left.length - right.length) > 1) return false;
	if (left.length === right.length) {
		const dif = [];
		for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) dif.push(i);
		return (
			dif.length === 1 ||
			(dif.length === 2 &&
				dif[1] === dif[0] + 1 &&
				left[dif[0]] === right[dif[1]] &&
				left[dif[1]] === right[dif[0]])
		);
	}
	// one extra character somewhere in the longer string
	let short = left;
	let long = right;
	if (short.length > long.length) [short, long] = [long, short];
	let i = 0;
	let j = 0;
	let miss = 0;
	while (i < short.length && j < long.length) {
		if (short[i] === long[j]) {
			i++;
			j++;
		} else {
			miss++;
			j++;
			if (miss > 1) return false;
		}
	}
	return true;
}

export const categoryOf = (pack, id) => pack.categories.find((c) => c.id === id);

export const pointsOf = (pack, answer) => categoryOf(pack, answer.category).points;

/** The deepest a perfect run of this pack could sink, in points. */
export const maxPoints = (pack) =>
	pack.questions.reduce((sum, q) => sum + Math.max(...q.answers.map((a) => pointsOf(pack, a))), 0);

/** The richest single tier, used to pick the top chime note. */
export const maxCategoryPoints = (pack) => Math.max(1, ...pack.categories.map((c) => c.points));

/**
 * Match a raw guess against a question.
 * @returns {{exact: object}|{near: object[]}|null} exact hit, near misses, or nothing.
 */
export function matchAnswer(question, raw) {
	const typed = normalize(raw);
	const exact = question.answers.find((a) =>
		[a.text, ...a.aliases].some((s) => normalize(s) === typed),
	);
	if (exact) return { exact };
	const near = question.answers.filter((a) =>
		[a.text, ...a.aliases].some((s) => oneOff(typed, normalize(s))),
	);
	return near.length ? { near } : null;
}

/** Text icons for tiers that ship without sprite art. */
export const TIER_GLYPHS = { "too-clever": "¿?", none: "×", default: "◈" };
