/**
 * Deep Dive pack data and answer-matching rules.
 * Pure module — imports nothing from the engine (see AGENTS.md).
 *
 * Answer rarities are taken from `wiki_rarity.json`. Some titles appear both
 * plain and with a `[slug]` suffix; the lower (better-covered) value wins.
 */

/** The six tiers; an answer's category decides how deep it sinks. */
const CATEGORIES = [
	{ id: "plankton", name: "Plankton", points: 10, color: "#9c968a" },
	{ id: "too-clever", name: "Too Clever", points: 15, color: "#c9a05a" },
	{ id: "schooler", name: "Schooler", points: 30, color: "#e0913c" },
	{ id: "rare", name: "Rare", points: 60, color: "#ff8c1a" },
	{ id: "deep-cut", name: "Deep Cut", points: 85, color: "#ff6a2a" },
	{ id: "krillion", name: "One in a Krillion", points: 100, color: "#ff4d14" },
];

/**
 * Upper bounds (exclusive) for the six tiers in the answers' 0..1 rarity space.
 * Calibrated to this pack's rarity distribution so the wiki-derived values
 * spread across the tiers instead of piling into "Rare".
 */
const TIER_CUTS = [0.415, 0.463, 0.568, 0.633, 0.75];

/** Map a 0..1 rarity onto its scoring tier (0 = easiest, 1 = richest). */
const categoryAt = (rarity = 0) => {
	const value = Number.isFinite(rarity) ? Math.min(1, Math.max(0, rarity)) : 0;
	const tier = TIER_CUTS.findIndex((cut) => value < cut);
	return CATEGORIES[tier === -1 ? CATEGORIES.length - 1 : tier];
};

/**
 * One answer: its text, a 0..1 rarity from the wiki analysis (higher = rarer),
 * and optional `|`-separated aliases.
 */
const answer = (text, rarity, aliases = "") => ({
	text,
	category: categoryAt(rarity).id,
	aliases: aliases ? aliases.split("|") : [],
});

/** Every question this build ships with, grouped into the three packs below. */
const QUESTIONS = [
	{
		prompt: "Name an Area in Dark Souls I.",
		answers: [
			answer("Anor Londo", 0.166783, "Kings Castle"),
			answer("Ash Lake", 0.43716, "Underground Lake"),
			answer("Battle of Stoicism", 0.668102, "Stoicism Arena"),
			answer("Battle of Stoicism Gazebo", 0.714019, "Stoicism Gazebo|Gazebo"),
			answer("Blighttown", 0.201324, "Shadow Town"),
			answer("Chasm of the Abyss", 0.419408, "Chasm|Past Forest"),
			answer("Crystal Cave", 0.446837, "Crystal Caves"),
			answer("Darkroot Basin", 0.328892, "Darkroot"),
			answer("Darkroot Garden", 0.263384, "Forestry Garden"),
			answer("Demon Ruins", 0.326528, "Scrapped City"),
			answer("Depths", 0.285376, "The Depths"),
			answer("Firelink Altar", 0.56777, "Altar"),
			answer("Firelink Shrine", 0.199196, "Firelink"),
			answer("Kiln of the First Flame", 0.446837, "Kiln|A Grave"),
			answer("Lordran", 0.617274),
			answer("Lost Izalith", 0.333729, "Izalith"),
			answer("Lower Undead Burg", 0.3, "Lower Burg"),
			answer("New Londo Ruins", 0.283572, "New Londo"),
			answer("Oolacile Sanctuary", 0.53867, "Sanctuary"),
			answer("Oolacile Township", 0.372444, "Oolacile"),
			answer("Painted World of Ariamis", 0.271488, "Painting World"),
			answer("Quelaag's Domain", 0.428037, "Quelaags Domain"),
			answer("Royal Wood", 0.372444, "The Royal Wood|Past Forest 2"),
			answer("Sanctuary Garden", 0.59061),
			answer("Sen's Fortress", 0.258712, "Sens Fortress"),
			answer("The Abyss", 0.56777, "Abyss"),
			answer("The Catacombs", 0.289045, "Catacombs"),
			answer("The Duke's Archives", 0.231931, "Duke's Archives|Dukes Archives|Crystal Tower"),
			answer("The Great Hollow", 0.457137, "Great Hollow"),
			answer("Tomb of the Giants", 0.285376, "Giant's Tomb"),
			answer("Undead Asylum", 0.382121, "Tutorial"),
			answer("Undead Burg", 0.209004, "Upper Undead Burg"),
			answer("Undead Parish", 0.221873, "Parish"),
			answer("Valley of Drakes", 0.375605, "Drake Valley"),
		],
	},
	{
		prompt: "Name a Boss in Dark Souls I.",
		answers: [
			answer("Asylum Demon", 0.53004, "Asylum"),
			answer("Bell Gargoyles", 0.468149, "Gargoyles|Bell Gargoyle"),
			answer("Black Dragon Kalameet", 0.557469, "Kalameet|Black Dragon"),
			answer("Capra Demon", 0.506641, "Capra"),
			answer("Ceaseless Discharge", 0.514066, "Ceaseless"),
			answer("Centipede Demon", 0.632486, "Centipede"),
			answer("Chaos Witch Quelaag", 0.521853, "Quelaag|Chaos Witch"),
			answer("Crossbreed Priscilla", 0.514066, "Priscilla"),
			answer("Dark Sun Gwyndolin", 0.411221, "Gwyndolin|Dark Sun"),
			answer("Demon Firesage", 0.499546, "Firesage"),
			answer(
				"Dragon Slayer Ornstein & Executioner Smough",
				0.423664,
				"Ornstein and Smough|Ornstein & Smough|O&S|Ornstein|Smough",
			),
			answer("Gaping Dragon", 0.521853, "Gaping"),
			answer("Gravelord Nito", 0.43716, "Nito|Gravelord"),
			answer("Gwyn, Lord of Cinder", 0.743119, "Gwyn|Lord of Cinder"),
			answer("Hydra", 0.451904, "The Hydra"),
			answer("Iron Golem", 0.557469, "Golem"),
			answer("Knight Artorias", 0.419408, "Artorias"),
			answer("Manus, Father of the Abyss", 0.506641, "Manus|Father of the Abyss"),
			answer("Moonlight Butterfly", 0.479978, "Butterfly"),
			answer("Parasitic Wall Hugger", 0.632486, "Wall Hugger|Parasitic Wall-Hugger"),
			answer("Pinwheel", 0.499546),
			answer("Sanctuary Guardian", 0.632486, "Guardian"),
			answer("Seath the Scaleless", 0.415262, "Seath|Scaleless"),
			answer("Sif, the Great Grey Wolf", 0.486238, "Sif|Great Grey Wolf"),
			answer("Stray Demon", 0.714019, "Stray"),
			answer("Taurus Demon", 0.462548, "Taurus"),
			answer("The Bed of Chaos", 0.557469, "Bed of Chaos|Bed"),
			answer("The Four Kings", 0.462548, "Four Kings|4 Kings"),
			answer("Undead Dragon", 0.521853),
		],
	},
	{
		prompt: "Name a Starting Class in Dark Souls I.",
		answers: [
			answer("Bandit", 0.56777),
			answer("Cleric", 0.486238),
			answer("Deprived", 0.649303, "Naked"),
			answer("Hunter", 0.53867),
			answer("Knight", 0.53867),
			answer("Pyromancer", 0.457137, "Pyro"),
			answer("Sorcerer", 0.473954, "Sorc"),
			answer("Thief", 0.53004),
			answer("Wanderer", 0.557469),
			answer("Warrior", 0.56777),
		],
	},
	{
		prompt: "Name a Covenant in Dark Souls I.",
		answers: [
			answer("Blade of the Darkmoon", 0.419408, "Darkmoon|Darkmoon Blade|Blades of the Darkmoon"),
			answer("Chaos Servant", 0.446837, "Chaos Servants|Chaos"),
			answer("Darkwraith", 0.40728, "Darkwraiths"),
			answer("Forest Hunter", 0.423664, "Forest Hunters"),
			answer("Gravelord Servant", 0.441925, "Gravelord Servants|Gravelord"),
			answer("Path of the Dragon", 0.53867, "Dragon Covenant"),
			answer("Princess's Guard", 0.53004, "Princess Guard|Princesses Guard"),
			answer("Warrior of Sunlight", 0.441925, "Warriors of Sunlight|Sunlight|Sunbros"),
			answer("Way of White", 0.547793),
		],
	},
	{
		prompt: "Name an NPC in Dark Souls I.",
		answers: [
			answer("Alvina", 0.506641),
			answer("Anastacia of Astora", 0.506641, "Anastacia"),
			answer("Black Iron Tarkus", 0.668102, "Tarkus"),
			answer("Crestfallen Warrior", 0.668102, "Crestfallen"),
			answer("Darkmoon Knightess", 0.547793, "Knightess"),
			answer("Darkstalker Kaathe", 0.462548, "Kaathe|Darkstalker"),
			answer("Gwynevere, Princess of Sunlight", 0.506641, "Gwynevere|Princess of Sunlight"),
			answer("Kingseeker Frampt", 0.689415, "Frampt|Kingseeker"),
			answer("Kirk, Knight of Thorns", 0.492753, "Kirk|Knight of Thorns"),
			answer("Knight Lautrec of Carim", 0.369345, "Lautrec|Lautrec of Carim"),
			answer("Lord's Blade Ciaran", 0.514066, "Ciaran|Lord's Blade"),
			answer("Maneater Mildred", 0.578782, "Mildred|Maneater"),
			answer("Oscar, Knight of Astora", 0.514066, "Oscar"),
			answer("Paladin Leeroy", 0.473954, "Leeroy"),
			answer("Quelaag's Sister", 0.462548, "The Fair Lady|Fair Lady"),
			answer("Sieglinde of Catarina", 0.603386, "Sieglinde"),
			answer("Siegmeyer of Catarina", 0.457137, "Siegmeyer"),
			answer("Solaire of Astora", 0.369345, "Solaire"),
			answer("Stone Dragon", 0.557469, "Everlasting Dragon"),
			answer("The Crow", 0.889367, "Crow"),
			answer("Vince and Nico of Thorolund", 0.617274, "Vince and Nico|Vince|Nico"),
			answer("Witch Beatrice", 0.668102, "Beatrice"),
			answer("Xanthous King, Jeremiah", 0.521853, "Jeremiah|Xanthous King"),
			answer("Andre of Astora", 0.248315, "Andre"),
			answer("Big Hat Logan", 0.392421, "Logan|Big Hat"),
			answer("Crestfallen Merchant", 0.351916),
			answer("Domhnall of Zena", 0.296647, "Domhnall"),
			answer("Dusk of Oolacile", 0.457137, "Dusk"),
			answer("Eingyi", 0.486238),
			answer("Elizabeth", 0.514066),
			answer("Giant Blacksmith", 0.273159, "Blacksmith Giant"),
			answer("Griggs of Vinheim", 0.423664, "Griggs"),
			answer("Hawkeye Gough", 0.432534, "Gough|Hawkeye"),
			answer("Ingward", 0.446837),
			answer("Laurentius of the Great Swamp", 0.468149, "Laurentius"),
			answer("Marvellous Chester", 0.419408, "Chester|Marvelous Chester"),
			answer("Oswald of Carim", 0.40728, "Oswald"),
			answer("Patches", 0.363321, "Patches the Hyena"),
			answer("Petrus of Thorolund", 0.428037, "Petrus"),
			answer("Quelana of Izalith", 0.617274, "Quelana"),
			answer("Rhea of Thorolund", 0.399678, "Rhea"),
			answer("Rickert of Vinheim", 0.360393, "Rickert"),
			answer("Shiva of the East", 0.411221, "Shiva"),
			answer("Snuggly the Crow", 0.428037, "Snuggly"),
			answer("Undead Merchant Female", 0.419408, "Female Undead Merchant"),
			answer("Undead Merchant Male", 0.304629, "Undead Merchant|Male Undead Merchant"),
			answer("Vamos", 0.336204),
		],
	},
	{
		prompt: "Name a Ring in Dark Souls I.",
		answers: [
			answer("Bellowing Dragoncrest Ring", 0.514066, "Bellowing Dragoncrest|Bellowing"),
			answer("Bloodbite Ring", 0.689415, "Bloodbite"),
			answer("Blue Tearstone Ring", 0.632486, "Blue Tearstone"),
			answer("Calamity Ring", 0.778735, "Calamity"),
			answer("Cat Covenant Ring", 0.59061, "Cat Ring|Cat Covenant"),
			answer("Cloranthy Ring", 0.547793, "Cloranthy|Chloranthy Ring"),
			answer("Covenant of Artorias", 0.53867, "Artorias Ring|Covenant Ring"),
			answer("Covetous Gold Serpent Ring", 0.486238, "Gold Serpent Ring|Gold Serpent"),
			answer("Covetous Silver Serpent Ring", 0.603386, "Silver Serpent Ring|Silver Serpent"),
			answer("Cursebite Ring", 0.617274, "Cursebite"),
			answer("Darkmoon Blade Covenant Ring", 0.632486, "Darkmoon Blade Ring"),
			answer("Darkmoon Seance Ring", 0.56777, "Darkmoon Seance"),
			answer("Dark Wood Grain Ring", 0.56777, "Dark Wood Grain|Wood Grain Ring"),
			answer("Dusk Crown Ring", 0.649303, "Dusk Crown"),
			answer("East Wood Grain Ring", 0.743119, "East Wood Grain"),
			answer("Flame Stoneplate Ring", 0.632486, "Flame Stoneplate"),
			answer("Havel's Ring", 0.514066, "Havels Ring|Havel"),
			answer("Hawk Ring", 0.514066, "Hawk"),
			answer("Hornet Ring", 0.59061, "Hornet"),
			answer("Leo Ring", 0.617274, "Leo"),
			answer("Lingering Dragoncrest Ring", 0.331292, "Lingering Dragoncrest"),
			answer("Old Witch's Ring", 0.617274, "Old Witch Ring|Old Witch"),
			answer("Orange Charred Ring", 0.521853, "Orange Charred|Charred Ring"),
			answer("Poisonbite Ring", 0.668102, "Poisonbite"),
			answer("Rare Ring of Sacrifice", 0.547793, "Rare Ring"),
			answer("Red Tearstone Ring", 0.462548, "Red Tearstone"),
			answer("Ring of Favor and Protection", 0.514066, "Ring of Favor|Favor and Protection"),
			answer("Ring of Fog", 0.372444, "Fog Ring"),
			answer("Ring of Sacrifice", 0.53004, "Sacrifice Ring"),
			answer("Ring of Steel Protection", 0.578782, "Steel Protection"),
			answer("Ring of the Evil Eye", 0.649303, "Evil Eye Ring"),
			answer("Ring of the Sun Princess", 0.632486, "Sun Princess Ring"),
			answer("Ring of the Sun's Firstborn", 0.59061, "Sun's Firstborn Ring|Firstborn Ring"),
			answer("Rusted Iron Ring", 0.547793, "Rusted Iron"),
			answer("Slumbering Dragoncrest Ring", 0.462548, "Slumbering Dragoncrest"),
			answer("Speckled Stoneplate Ring", 0.778735, "Speckled Stoneplate"),
			answer("Spell Stoneplate Ring", 0.689415, "Spell Stoneplate"),
			answer("Thunder Stoneplate Ring", 0.649303, "Thunder Stoneplate"),
			answer("Tiny Being's Ring", 0.668102, "Tiny Being"),
			answer("White Seance Ring", 0.743119, "White Seance"),
			answer("Wolf Ring", 0.603386, "Wolf"),
		],
	},
	{
		prompt: "Name a Shield in Dark Souls I.",
		answers: [
			answer("Black Iron Greatshield", 0.59061, "Black Iron Shield"),
			answer("Bonewheel Shield", 0.689415, "Bonewheel"),
			answer("Cleansing Greatshield", 0.59061, "Cleansing Shield"),
			answer("Eagle Shield", 0.53867, "Eagle"),
			answer("Giant Shield", 0.689415),
			answer("Greatshield of Artorias", 0.468149, "Artorias Greatshield|Artorias Shield"),
			answer("Havel's Greatshield", 0.514066, "Havels Greatshield|Havel's Shield|Havel Shield"),
			answer("Stone Greatshield", 0.603386, "Stone Shield"),
			answer("Tower Shield", 0.632486, "Tower"),
			answer("Balder Shield", 0.578782, "Balder"),
			answer("Black Knight Shield", 0.59061, "BK Shield"),
			answer("Bloodshield", 0.603386, "Blood Shield"),
			answer("Caduceus Kite Shield", 0.689415, "Caduceus Kite"),
			answer("Crest Shield", 0.547793, "Crest"),
			answer("Dragon Crest Shield", 0.578782, "Dragoncrest Shield"),
			answer("East-West Shield", 0.632486, "East West Shield"),
			answer("Gargoyle's Shield", 0.714019, "Gargoyle Shield"),
			answer("Grass Crest Shield", 0.492753, "Grass Crest"),
			answer("Heater Shield", 0.617274, "Heater"),
			answer("Hollow Soldier Shield", 0.689415, "Hollow Shield"),
			answer("Iron Round Shield", 0.689415, "Iron Round"),
			answer("Knight Shield", 0.603386),
			answer("Large Leather Shield", 0.632486, "Large Leather"),
			answer("Sanctus", 0.632486),
			answer("Silver Knight Shield", 0.632486, "Silver Knight"),
			answer("Spider Shield", 0.547793, "Spider"),
			answer("Sunlight Shield", 0.714019),
			answer("Tower Kite Shield", 0.689415, "Tower Kite"),
			answer("Wooden Shield", 0.689415, "Wooden"),
			answer("Buckler", 0.603386),
			answer("Caduceus Round Shield", 0.714019, "Caduceus Round"),
			answer("Cracked Round Shield", 0.617274, "Cracked Round"),
			answer("Effigy Shield", 0.632486, "Effigy"),
			answer("Leather Shield", 0.689415, "Leather"),
			answer("Plank Shield", 0.649303, "Plank"),
			answer("Red And White Round Shield", 0.743119, "Red and White Shield|Red White Shield"),
			answer("Small Leather Shield", 0.603386, "Small Leather"),
			answer("Target Shield", 0.557469, "Target"),
			answer("Warrior's Round Shield", 0.714019, "Warrior's Shield|Warriors Round Shield"),
			answer("Crystal Ring Shield", 0.603386, "Crystal Ring"),
			answer("Crystal Shield", 0.53004, "Crystal"),
			answer("Pierce Shield", 0.649303, "Pierce"),
			answer("Spiked Shield", 0.689415, "Spiked"),
		],
	},
	{
		prompt: "Name a Weapon Type in Dark Souls I.",
		answers: [
			answer("Axes", 0.714019, "Axe"),
			answer("Bows", 0.547793, "Bow"),
			answer("Crossbows", 0.632486, "Crossbow"),
			answer("Curved Greatswords", 0.778735, "Curved Greatsword"),
			answer("Curved Swords", 0.649303, "Curved Sword"),
			answer("Daggers", 0.59061, "Dagger"),
			answer("Fist Weapons", 0.743119, "Fist Weapon"),
			answer("Greataxes", 0.743119, "Greataxe"),
			answer("Greatbows", 0.743119, "Greatbow"),
			answer("Great Hammers", 0.668102, "Great Hammer"),
			answer("Greatswords", 0.53004, "Greatsword"),
			answer("Halberds", 0.617274, "Halberd"),
			answer("Hammers", 0.668102, "Hammer"),
			answer("Katanas", 0.59061, "Katana"),
			answer("Spears", 0.479978, "Spear"),
			answer("Straightswords", 0.56777, "Straight Sword|Straightsword"),
			answer("Thrusting Swords", 0.547793, "Thrusting Sword"),
			answer("Ultra Greatswords", 0.59061, "Ultra Greatsword"),
			answer("Whips", 0.714019, "Whip"),
		],
	},
	{
		prompt: "Name an Armor Set in Dark Souls I.",
		answers: [
			answer("Adventurer's Set", 0.632486, "Adventurer Set"),
			answer("Antiquated Set", 0.649303, "Antiquated Dress"),
			answer("Balder Set", 0.617274, "Balder Armor"),
			answer("Bandit Set", 0.649303, "Bandit Armor"),
			answer("Big Hat's Set", 0.668102, "Big Hat Set"),
			answer("Black Iron Set", 0.547793, "Black Iron Armor"),
			answer("Black Knight Set", 0.632486, "Black Knight Armor"),
			answer("Black Set", 0.617274, "Black Armor"),
			answer("Black Sorcerer Set", 0.617274, "Black Sorcerer Armor"),
			answer("Brass Set", 0.632486, "Brass Armor"),
			answer("Catarina Set", 0.603386, "Catarina Armor|Onion Set"),
			answer("Chain Set", 0.649303, "Chain Armor"),
			answer("Chester's Set", 0.668102, "Chester Set"),
			answer("Cleric Set", 0.649303, "Cleric Armor"),
			answer("Crimson Set", 0.56777, "Crimson Robe"),
			answer("Crystalline Set", 0.649303, "Crystalline Armor"),
			answer("Dark Set", 0.649303, "Dark Armor"),
			answer("Dingy Set", 0.59061, "Dingy Robe"),
			answer("Eastern Set", 0.603386, "Eastern Armor"),
			answer("Elite Cleric Armor Set", 0.632486, "Elite Cleric Set"),
			answer("Elite Knight Set", 0.603386, "Elite Knight Armor"),
			answer("Giant Set", 0.603386, "Giant Armor"),
			answer("Gold-Hemmed Black Set", 0.578782, "Gold-Hemmed Black"),
			answer("Golem Set", 0.632486, "Golem Armor"),
			answer("Guardian Set", 0.689415, "Guardian Armor"),
			answer("Havel's Set", 0.506641, "Havels Set|Havel Armor"),
			answer("Hawkeye Gough's Set", 0.668102, "Gough's Set"),
			answer("Hollow Soldier Set", 0.649303, "Hollow Soldier Armor"),
			answer("Hollow Thief's Set", 0.689415, "Hollow Thief Set"),
			answer("Hollow Warrior Set", 0.689415, "Hollow Warrior Armor"),
			answer("Holy Set", 0.617274, "Holy Robe"),
			answer("Hunter Set", 0.578782, "Hunter Armor"),
			answer("Iron & Sun Set", 0.632486, "Iron and Sun Set|Iron Sun Set"),
			answer("Knight Set", 0.632486, "Knight Armor"),
			answer("Lord's Blade Ciaran's Set", 0.668102, "Ciaran's Set|Lord's Blade Set"),
			answer("Mage Smith Set", 0.649303, "Mage Smith Coat"),
			answer("Maiden Set", 0.632486, "Maiden Robe"),
			answer("Moonlight Set", 0.649303, "Moonlight Robe"),
			answer("Ornstein's Set", 0.59061, "Ornstein Set|Ornstein Armor"),
			answer("Painting Guardian Set", 0.617274, "Painting Guardian Robe"),
			answer("Paladin Set", 0.578782, "Paladin Armor"),
			answer("Pyromancer Set", 0.59061, "Pyromancer Robe"),
			answer("Set of Artorias", 0.668102, "Artorias Set|Artorias Armor"),
			answer("Set of Favor", 0.59061, "Favor Set"),
			answer("Set of the Channelers", 0.668102, "Channeler Set|Channelers Set"),
			answer("Set of the Great Lord", 0.617274, "Great Lord Set"),
			answer("Set of Thorns", 0.603386, "Thorns Set"),
			answer("Shadow Set", 0.617274, "Shadow Garb"),
			answer("Silver Knight Set", 0.649303, "Silver Knight Armor"),
			answer("Smough's Set", 0.56777, "Smough Set|Smough Armor"),
			answer("Sorcerer Set", 0.603386, "Sorcerer Cloak"),
			answer("Steel Set", 0.603386, "Steel Armor"),
			answer("Stone Set", 0.59061, "Stone Armor"),
			answer("Thief Set", 0.59061, "Thief Armor"),
			answer("Wanderer Set", 0.649303, "Wanderer Coat"),
			answer("Warrior Set", 0.668102, "Warrior Armor"),
			answer("Witch Set", 0.617274, "Witch Cloak"),
			answer("Xanthous Set", 0.632486, "Xanthous Overcoat"),
		],
	},
	{
		prompt: "Name a Miracle in Dark Souls I.",
		answers: [
			answer("Bountiful Sunlight", 0.486238, "Bountiful"),
			answer("Darkmoon Blade", 0.462548, "Darkmoon"),
			answer("Emit Force", 0.649303, "Emit"),
			answer("Force", 0.492753),
			answer("Gravelord Greatsword Dance", 0.632486, "Greatsword Dance"),
			answer("Gravelord Sword Dance", 0.603386, "Sword Dance"),
			answer("Great Heal", 0.649303),
			answer("Great Heal Excerpt", 0.617274, "Heal Excerpt"),
			answer("Great Lightning Spear", 0.547793, "Great Lightning|GLS"),
			answer("Great Magic Barrier", 0.506641, "GMB"),
			answer("Heal", 0.521853),
			answer("Homeward", 0.428037),
			answer("Karmic Justice", 0.499546, "Karmic"),
			answer("Lightning Spear", 0.514066, "Lightning"),
			answer("Magic Barrier", 0.514066),
			answer("Replenishment", 0.486238, "Replenish"),
			answer("Seek Guidance", 0.557469, "Guidance"),
			answer("Soothing Sunlight", 0.578782, "Soothing"),
			answer("Sunlight Blade", 0.492753, "SB"),
			answer("Sunlight Spear", 0.578782, "SS"),
			answer("Tranquil Walk of Peace", 0.557469, "TWOP|Tranquil Walk"),
			answer("Vow of Silence", 0.649303, "Vow"),
			answer("Wrath of the Gods", 0.492753, "WotG|Wrath"),
		],
	},
	{
		prompt: "Name a Sorcery in Dark Souls I.",
		answers: [
			answer("Aural Decoy", 0.56777, "Aural"),
			answer("Cast Light", 0.578782, "Light"),
			answer("Chameleon", 0.521853),
			answer("Crystal Magic Weapon", 0.506641, "CMW"),
			answer("Crystal Soul Spear", 0.499546, "CSS"),
			answer("Dark Bead", 0.468149, "Bead"),
			answer("Dark Fog", 0.56777),
			answer("Dark Orb", 0.56777, "Orb"),
			answer("Fall Control", 0.59061, "Fall"),
			answer("Great Heavy Soul Arrow", 0.578782, "GHSA"),
			answer("Great Magic Weapon", 0.53004, "GMW"),
			answer("Great Soul Arrow", 0.547793, "GSA"),
			answer("Heavy Soul Arrow", 0.514066, "HSA"),
			answer("Hidden Body", 0.423664, "HB"),
			answer("Hidden Weapon", 0.56777, "HW"),
			answer("Homing Crystal Soulmass", 0.457137, "HCSM|Crystal Soulmass"),
			answer("Homing Soulmass", 0.446837, "HSM|Soulmass"),
			answer("Hush", 0.473954),
			answer("Magic Shield", 0.603386),
			answer("Magic Weapon", 0.514066, "MW"),
			answer("Pursuers", 0.492753, "Pursuer"),
			answer("Remedy", 0.778735),
			answer("Repair", 0.714019),
			answer("Resist Curse", 0.743119),
			answer("Soul Arrow", 0.415262, "SA"),
			answer("Soul Spear", 0.492753),
			answer("Strong Magic Shield", 0.59061, "SMS"),
			answer("White Dragon Breath", 0.59061, "WDB|Dragon Breath"),
		],
	},
	{
		prompt: "Name a Pyromancy in Dark Souls I.",
		answers: [
			answer("Acid Surge", 0.743119, "Acid"),
			answer("Black Flame", 0.714019, "Black"),
			answer("Chaos Fire Whip", 0.668102, "Chaos Whip"),
			answer("Chaos Storm", 0.578782),
			answer("Combustion", 0.547793),
			answer("Fireball", 0.473954),
			answer("Fire Orb", 0.53867, "Orb"),
			answer("Firestorm", 0.59061),
			answer("Fire Surge", 0.689415),
			answer("Fire Tempest", 0.603386, "Tempest"),
			answer("Fire Whip", 0.632486),
			answer("Flash Sweat", 0.486238, "Flash"),
			answer("Great Chaos Fireball", 0.473954, "GCF"),
			answer("Great Combustion", 0.486238, "GC"),
			answer("Great Fireball", 0.578782, "GF"),
			answer("Iron Flesh", 0.419408),
			answer("Poison Mist", 0.547793),
			answer("Power Within", 0.403433, "PW"),
			answer("Toxic Mist", 0.59061),
			answer("Undead Rapport", 0.617274, "Rapport"),
		],
	},
	{
		prompt: "Name a Spell Tool in Dark Souls I.",
		answers: [
			answer("Beatrice's Catalyst", 0.649303, "Beatrice Catalyst"),
			answer("Demon's Catalyst", 0.689415, "Demon Catalyst"),
			answer("Izalith Catalyst", 0.689415, "Izalith"),
			answer("Logan's Catalyst", 0.649303, "Logan Catalyst"),
			answer("Manus Catalyst", 0.668102, "Manus"),
			answer("Oolacile Catalyst", 0.714019, "Oolacile"),
			answer("Oolacile Ivory Catalyst", 0.668102, "Oolacile Ivory|Ivory Catalyst"),
			answer("Sorcerer's Catalyst", 0.547793, "Sorcerer Catalyst"),
			answer("Tin Banishment Catalyst", 0.714019, "Tin Banishment"),
			answer("Tin Crystallization Catalyst", 0.603386, "Tin Crystallization|Tin Crystal"),
			answer("Tin Darkmoon Catalyst", 0.714019, "Tin Darkmoon"),
			answer("Pyromancy Flame", 0.419408, "Pyro Flame|Flame"),
			answer("Pyromancy Flame (Ascended)", 0.578782, "Ascended Pyromancy Flame|Ascended Flame"),
			answer("Canvas Talisman", 0.578782, "Canvas"),
			answer("Darkmoon Talisman", 0.56777, "Darkmoon"),
			answer("Ivory Talisman", 0.603386, "Ivory"),
			answer("Sunlight Talisman", 0.617274, "Sunlight"),
			answer("Talisman", 0.632486),
			answer("Thorolund Talisman", 0.59061, "Thorolund"),
			answer("Velka's Talisman", 0.603386, "Velka"),
		],
	},
	{
		prompt: "Name a Stat in Dark Souls I.",
		answers: [
			answer("Attunement", 0.446837, "Att"),
			answer("Dexterity", 0.369345, "Dex"),
			answer("Endurance", 0.43716, "End"),
			answer("Equipment Load", 0.088035, "Equip Load|Load"),
			answer("Faith", 0.378829, "Fth"),
			answer("Hit Points", 0.824651, "HP|Health"),
			answer("Intelligence", 0.319637, "Int"),
			answer("Resistance", 0.468149, "Res"),
			answer("Soul Level", 0.649303, "SL|Level"),
			answer("Strength", 0.360393, "Str"),
			answer("Vitality", 0.423664, "Vit"),
		],
	},
	{
		prompt: "Name a Game Mechanic in Dark Souls I.",
		answers: [
			answer("Blood Stains", 0.778735, "Bloodstain|Blood Stain"),
			answer("Bonfires", 0, "Bonfire"),
			answer("Counter Damage", 0.56777, "Counter"),
			answer("Criticals", 0.889367, "Critical|Critical Hit"),
			answer("Deflection", 0.547793, "Deflect"),
			answer("Fall Damage", 0.824651, "Falling Damage"),
			answer("Gestures", 0.632486, "Gesture"),
			answer("Grab Damage Reduction", 0.824651, "Grab Damage|Grab Reduction"),
			answer("Headshot", 0.649303, "Head Shot"),
			answer("Hollowed", 0.778735, "Hollowing|Hollow"),
			answer("Humanity", 0.201324),
			answer("Illusory Wall", 0.423664, "Hidden Wall|Fake Wall"),
			answer("Invasion Cooldown Timer", 0.824651, "Invasion Cooldown|Invasion Timer"),
			answer("Item Discovery", 0.419408, "Discovery"),
			answer("New Game Plus", 0.143541, "NG+|NG"),
			answer("Overkill", 0.632486, "Over Kill"),
			answer("Parry", 0.506641, "Parrying"),
			answer("Poise", 0.075869),
			answer("Reinforcement Formulas", 0.889367, "Reinforcement"),
			answer("Sin", 0.557469, "Sins"),
			answer("Absolution", 0.578782, "Absolve"),
			answer("Stagger", 0.668102, "Staggering"),
			answer("Stamina", 0.514066, "Stam"),
			answer("Status Effects", 0.649303, "Status Effect|Status"),
			answer("Bleed", 0.351916, "Bleeding"),
			answer("Curse", 0.428037, "Cursed"),
			answer("Parasite Egg", 0.617274, "Egg|Parasitic Egg"),
			answer("Poison", 0.388913, "Poisoned"),
			answer("Toxic", 0.441925, "Toxicity"),
		],
	},
	{
		prompt: "Name a Soul Item in Dark Souls I.",
		answers: [
			answer("Core of an Iron Golem", 0.632486, "Iron Golem Core|Golem Core"),
			answer("Fire Keeper Soul", 0.486238, "Fire Keeper"),
			answer("Guardian Soul", 0.778735, "Guardian"),
			answer("Large Soul of a Brave Warrior", 0.778735, "Large Brave Warrior Soul"),
			answer("Large Soul of a Lost Undead", 0.714019, "Large Lost Undead Soul"),
			answer("Large Soul of a Nameless Soldier", 0.714019, "Large Nameless Soldier Soul"),
			answer("Large Soul of a Proud Knight", 0.714019, "Large Proud Knight Soul"),
			answer("Soul of a Brave Warrior", 0.668102, "Brave Warrior Soul"),
			answer("Soul of a Great Hero", 0.743119, "Great Hero Soul"),
			answer("Soul of a Hero", 0.617274, "Hero Soul"),
			answer("Soul of a Lost Undead", 0.668102, "Lost Undead Soul"),
			answer("Soul of a Nameless Soldier", 0.778735, "Nameless Soldier Soul"),
			answer("Soul of a Proud Knight", 0.743119, "Proud Knight Soul"),
			answer("Soul of Artorias", 0.603386, "Artorias Soul"),
			answer("Soul of Gwyndolin", 0.668102, "Gwyndolin Soul"),
			answer("Soul of Gwyn, Lord of Cinder", 0.59061, "Gwyn Soul|Soul of Gwyn"),
			answer("Soul of Manus", 0.632486, "Manus Soul"),
			answer("Soul of Ornstein", 0.649303, "Ornstein Soul"),
			answer("Soul of Priscilla", 0.668102, "Priscilla Soul"),
			answer("Soul of Quelaag", 0.617274, "Quelaag Soul"),
			answer("Soul of Sif", 0.56777, "Sif Soul"),
			answer("Soul of Smough", 0.617274, "Smough Soul"),
			answer("Soul of the Moonlight Butterfly", 0.632486, "Moonlight Butterfly Soul"),
		],
	},
	{
		prompt: "Name a Key in Dark Souls I.",
		answers: [
			answer("Annex Key", 0.689415, "Annex"),
			answer("Archive Tower Cell Key", 0.824651, "Archive Cell Key"),
			answer("Archive Tower Extra Key", 0.743119, "Archive Extra Key"),
			answer("Archive Tower Giant Cell Key", 0.714019, "Giant Cell Key"),
			answer("Archive Tower Giant Door Key", 0.824651, "Giant Door Key"),
			answer("Basement Key", 0.689415, "Basement"),
			answer("Big Pilgrim's Key", 0.714019, "Pilgrim's Key|Big Pilgrim Key"),
			answer("Blighttown Key", 0.778735, "Blighttown"),
			answer("Broken Pendant", 0.649303, "Pendant"),
			answer("Cage Key", 0.743119, "Cage"),
			answer("Crest Key", 0.743119, "Crest"),
			answer("Crest of Artorias", 0.557469, "Artorias Crest"),
			answer("Dungeon Cell Key", 0.778735, "Dungeon Cell"),
			answer("Key to New Londo Ruins", 0.778735, "New Londo Key"),
			answer("Key to the Depths", 0.778735, "Depths Key"),
			answer("Key To The Seal", 0.689415, "Seal Key"),
			answer("Master Key", 0.457137, "Master"),
			answer("Mystery Key", 0.649303, "Mystery"),
			answer("Peculiar Doll", 0.714019, "Doll"),
			answer("Residence Key", 0.603386, "Residence"),
			answer("Sewer Chamber Key", 0.778735, "Sewer Key"),
			answer("Undead Asylum F2 East Key", 0.778735, "Asylum F2 Key|F2 East Key"),
			answer("Watchtower Basement Key", 0.714019, "Watchtower Key"),
		],
	},
	{
		prompt: "Name an Ember in Dark Souls I.",
		answers: [
			answer("Chaos Flame Ember", 0.40728, "Chaos Ember"),
			answer("Crystal Ember", 0.419408),
			answer("Dark Ember", 0.415262),
			answer("Divine Ember", 0.399678),
			answer("Enchanted Ember", 0.403433),
			answer("Large Divine Ember", 0.399678),
			answer("Large Ember", 0.363321),
			answer("Large Flame Ember", 0.40728),
			answer("Large Magic Ember", 0.423664),
			answer("Very Large Ember", 0.372444),
		],
	},
	{
		prompt: "Name an Upgrade Material in Dark Souls I.",
		answers: [
			answer("Blue Titanite Chunk", 0.457137, "Blue Chunk"),
			answer("Blue Titanite Slab", 0.53867, "Blue Slab"),
			answer("Demon Titanite", 0.419408),
			answer("Dragon Scale", 0.415262),
			answer("Green Titanite Shard", 0.248315, "Green Shard"),
			answer("Large Titanite Shard", 0.310889, "Large Shard"),
			answer("Red Titanite Chunk", 0.486238, "Red Chunk"),
			answer("Red Titanite Slab", 0.547793, "Red Slab"),
			answer("Titanite Chunk", 0.302596),
			answer("Titanite Shard", 0.313031),
			answer("Titanite Slab", 0.324197),
			answer("Twinkling Titanite", 0.189955),
			answer("White Titanite Chunk", 0.457137, "White Chunk"),
			answer("White Titanite Slab", 0.557469, "White Slab"),
		],
	},
	{
		prompt: "Name a Multiplayer Item in Dark Souls I.",
		answers: [
			answer("Black Eye Orb", 0.578782, "Black Eye"),
			answer("Black Separation Crystal", 0.778735, "Black Separation|Separation Crystal"),
			answer("Blue Eye Orb", 0.59061, "Blue Eye"),
			answer("Book of the Guilty", 0.578782, "Book of Guilty|Guilty Book"),
			answer("Cracked Red Eye Orb", 0.514066, "Cracked Red Eye|Cracked Orb"),
			answer("Dragon Eye", 0.617274),
			answer("Dried Finger", 0.778735, "Finger"),
			answer("Eye of Death", 0.506641),
			answer("Hello Carving", 0.778735, "Hello"),
			answer("Help me! Carving", 0.778735, "Help Me"),
			answer("I'm Sorry Carving", 0.743119, "I'm Sorry|Im Sorry|Sorry Carving"),
			answer("Indictment", 0.617274, "Indict"),
			answer("Orange Guidance Soapstone", 0.578782, "Orange Soapstone|Guidance Soapstone"),
			answer("Purple Coward's Crystal", 0.824651, "Purple Coward|Coward's Crystal"),
			answer("Red Eye Orb", 0.632486, "Red Eye"),
			answer("Red Sign Soapstone", 0.578782, "Red Soapstone|Red Sign"),
			answer("Servant Roster", 0.778735, "Roster"),
			answer("Souvenir of Reprisal", 0.53867, "Souvenir"),
			answer("Sunlight Medal", 0.53867, "Medal"),
			answer("Thank You Carving", 0.778735, "Thank You"),
			answer("Very Good! Carving", 0.778735, "Very Good"),
			answer("White Sign Soapstone", 0.53867, "White Soapstone|White Sign"),
		],
	},
];

/** Find a question by the start of its prompt (prompts are unique). */
const byPrompt = (prompt) => {
	const match = QUESTIONS.find((q) => q.prompt.startsWith(prompt));
	if (!match) throw new Error(`Missing question: ${prompt}`);
	return match;
};

/** Build one expedition: shared tiers, its own question set. */
const makePack = (id, title, description, prompts) => ({
	id,
	title,
	description,
	seconds: 25,
	categories: CATEGORIES,
	questions: prompts.map((prompt) => byPrompt(prompt)),
});

/** Three shorter expeditions so every run has a different flavour. */
export const PACKS = [
	makePack("lordran", "Lordran Pack", "Places, bosses, and people.", [
		"Name an Area",
		"Name a Boss",
		"Name an NPC",
		"Name a Starting Class",
		"Name a Covenant",
		"Name a Key",
		"Name a Soul Item",
	]),
	makePack("arsenal", "Arsenal Pack", "Rings, shields, armor, and weapons.", [
		"Name a Ring",
		"Name a Shield",
		"Name a Weapon Type",
		"Name an Armor Set",
		"Name an Ember",
		"Name an Upgrade Material",
	]),
	makePack("arcane", "Arcane Pack", "Spells, stats, and game mechanics.", [
		"Name a Miracle",
		"Name a Sorcery",
		"Name a Pyromancy",
		"Name a Spell Tool",
		"Name a Stat",
		"Name a Game Mechanic",
		"Name a Multiplayer Item",
	]),
];

/** The expedition a fresh install opens with. */
export const DEFAULT_PACK = PACKS[0];

/** Case/whitespace/unicode-insensitive form used for every comparison. */
const normalize = (text) =>
	String(text).normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");

/** True when the two normalized strings are one edit apart (typo, drop/extra letter, adjacent swap). */
function oneOff(a, b) {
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

const pointsOf = (pack, answer) => categoryOf(pack, answer.category).points;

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
