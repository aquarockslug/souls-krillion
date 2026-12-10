import * as l from "../vendor/littlejs.esm.js";

// biome-ignore format: un-prefix frequently used littlejs functions
const { vec3, rand, rgb, Color, PI, sin } = l;

/**
 * Thin 3D views for the descent scene. The shell positions the diver from pure
 * state; everything here is decoration with visual-only motion in update().
 */

/** The diver — a krill billboard. The shell writes baseY from state.depth. */
export class Krill extends l.EngineObject3D {
	constructor(tileInfo) {
		super(vec3(), undefined, tileInfo, l.WHITE); // no mesh = billboard sprite
		this.size3D = vec3(1.8);
		this.pixelated = true;
		this.baseY = 0;
		this.transparent = true;
	}

	update() {
		this.pos3D.y = this.baseY + sin(l.time * 2.1) * 0.09;
		this.rotation3D.z = sin(l.time * 1.4) * 0.07;
	}
}

const FISH_COLOR = new Color(0.02, 0.13, 0.21, 1);

class Fish extends l.EngineObject3D {
	constructor() {
		super(vec3(), l.render3D.boxMesh, undefined, FISH_COLOR);
		this.scale3D = vec3(rand(0.35, 0.7), rand(0.12, 0.22), rand(0.08, 0.14));
		this.dir = rand(0, 1) < 0.5 ? -1 : 1;
		this.speed = rand(0.9, 2.4);
		this.wobble = rand(0, PI * 2);
		this.baseY = 0;
		this.rotation3D.y = this.dir > 0 ? 0 : PI;
		this.transparent = true;
	}

	update() {
		this.pos3D.x += this.dir * this.speed * l.timeDelta;
		this.pos3D.y = this.baseY + sin(l.time * 3 + this.wobble) * 0.14;
	}
}

/** A school of silhouette fish kept swimming around whatever depth we're at. */
export class FishSchool {
	constructor(count = 26) {
		this.fish = [];
		for (let i = 0; i < count; i++) {
			const fish = new Fish();
			this.respawn(fish, vec3(), true);
			this.fish.push(fish);
		}
	}

	respawn(fish, focus, anywhere = false) {
		// keep the school under the surface even when the diver floats at the top
		fish.baseY = Math.min(focus.y + rand(-11, 11), -0.8);
		fish.pos3D.y = fish.baseY;
		fish.pos3D.z = rand(-24, 24);
		fish.pos3D.x = anywhere ? rand(-30, 30) : fish.dir > 0 ? rand(-44, -26) : rand(26, 44);
	}

	update(focus) {
		for (const fish of this.fish)
			if (Math.abs(fish.pos3D.x) > 46 || Math.abs(fish.baseY - focus.y) > 18)
				this.respawn(fish, focus);
	}
}

const JELLY_COLORS = [new Color(0.35, 0.84, 0.82, 0.3), new Color(0.56, 0.42, 0.71, 0.32)];

class Jelly extends l.EngineObject3D {
	constructor(index) {
		super(vec3(), l.render3D.sphereMesh, undefined, JELLY_COLORS[index % JELLY_COLORS.length]);
		this.scale3D = vec3(0.9, 0.55, 0.9);
		this.transparent = true; // alpha color needs the transparent stage
		this.pulse = rand(0, PI * 2);
		this.baseY = 0;
		this.visible = false;
		this.transparent = true;
	}

	update() {
		const beat = 1 + sin(l.time * 1.8 + this.pulse) * 0.14;
		this.scale3D = vec3(0.9 * beat, 0.62 / beat, 0.9 * beat);
		this.pos3D.y = this.baseY + sin(l.time * 0.7 + this.pulse) * 0.5;
		this.rotation3D.z = sin(l.time * 0.5 + this.pulse) * 0.1;
	}
}

/** Glowing jellies that only drift through the midnight zone (800–4000 m). */
export class Jellies {
	constructor(count = 4) {
		this.jellies = [];
		for (let i = 0; i < count; i++) this.jellies.push(new Jelly(i));
	}

	respawn(jelly, focus) {
		jelly.baseY = focus.y + rand(-13, 13);
		jelly.pos3D.y = jelly.baseY;
		jelly.pos3D.x = rand(-18, 18);
		jelly.pos3D.z = rand(-18, 18);
	}

	update(focus, depthMeters) {
		const inBand = depthMeters > 700 && depthMeters < 4200;
		for (const jelly of this.jellies) {
			jelly.visible = inBand;
			if (inBand && Math.abs(jelly.baseY - focus.y) > 26) this.respawn(jelly, focus);
		}
	}
}

const BUBBLE_COLOR = new Color(0.72, 0.95, 0.96, 0.35);

/** A column of rising bubbles recycled around the diver. */
export class Bubbles {
	constructor(count = 34) {
		this.bubbles = [];
		for (let i = 0; i < count; i++) {
			const bubble = new l.EngineObject3D(vec3(), l.render3D.sphereMesh, undefined, BUBBLE_COLOR);
			bubble.scale3D = vec3(rand(0.03, 0.09));
			bubble.transparent = true; // alpha color needs the transparent stage
			bubble.rise = rand(0.8, 2.2);
			bubble.wobble = rand(0, 9);
			this.respawn(bubble, vec3(), true);
			this.bubbles.push(bubble);
		}
	}

	respawn(bubble, focus, anywhere = false) {
		bubble.pos3D.x = rand(-14, 14);
		bubble.pos3D.z = rand(-14, 14);
		bubble.pos3D.y = focus.y - (anywhere ? rand(-12, 12) : rand(2, 16));
	}

	update(focus) {
		const ceiling = Math.min(focus.y + 13, -0.15); // pop at the surface, never above it
		for (const bubble of this.bubbles) {
			bubble.pos3D.y += bubble.rise * l.timeDelta;
			bubble.pos3D.x += sin(l.time * 2 + bubble.wobble) * 0.004;
			if (bubble.pos3D.y > ceiling) this.respawn(bubble, focus);
		}
	}
}

const HULL_COLOR = rgb(0.03, 0.17, 0.23);
const GLASS_COLOR = rgb(0.73, 0.87, 0.92);
const FLAG_COLOR = rgb(0.98, 0.31, 0.54);

/** The little boat bobbing on the surface, built from boxes like the original pixel art. */
export class Boat extends l.EngineObject3D {
	constructor(pos) {
		super(pos, l.render3D.boxMesh, undefined, HULL_COLOR);
		this.scale3D = vec3(4.4, 0.5, 1.6);
		this.baseY = pos.y;
		this.parts = [];
		const part = (dx, dy, dz, size, color) => {
			const piece = new l.EngineObject3D(
				vec3(pos.x + dx, pos.y + dy, pos.z + dz),
				l.render3D.boxMesh,
				undefined,
				color,
			);
			piece.scale3D = size;
			this.parts.push({ piece, dy });
		};
		part(0.4, 0.7, 0, vec3(1.8, 0.95, 1.2), HULL_COLOR); // cabin
		part(0.95, 0.75, 0, vec3(0.5, 0.45, 1.02), GLASS_COLOR); // window
		part(-0.9, 1.5, 0, vec3(0.14, 2.2, 0.14), HULL_COLOR); // mast
		part(-0.55, 2.3, 0, vec3(0.7, 0.45, 0.08), FLAG_COLOR); // flag

		this.transparent = true;
	}

	update() {
		const bob = sin(l.time * 1.1) * 0.12;
		this.pos3D.y = this.baseY + bob;
		this.rotation3D.z = sin(l.time * 0.9) * 0.035;
		for (const { piece, dy } of this.parts) {
			piece.pos3D.y = this.baseY + dy + bob;
			piece.rotation3D.z = this.rotation3D.z;
		}
	}
}

/** A blocky cloud drifting over the water, wrapping around the scene. */
export class Cloud extends l.EngineObject3D {
	constructor(pos) {
		super(pos, l.render3D.boxMesh, undefined, new Color(0.92, 0.96, 0.95, 0.95));
		this.scale3D = vec3(rand(5, 11), rand(1, 1.8), rand(2, 3.5));
		this.speed = rand(0.25, 0.7);
		this.transparent = true;
	}

	update() {
		this.pos3D.x += this.speed * l.timeDelta;
		if (this.pos3D.x > 90) this.pos3D.x = -90;
	}
}

/** The top of the ocean: the see-through plane, the boat and a few clouds. */
export function buildSurfaceScene() {
	const water = new l.EngineObject3D(
		vec3(),
		l.render3D.planeMeshDoubleSided,
		undefined,
		new Color(0.15, 0.42, 0.5, 0.5),
	);
	water.scale3D = vec3(700, 1, 700);
	water.transparent = true; // see-through surface
	new Boat(vec3(-6, 0.15, 4));
	for (let i = 0; i < 6; i++) new Cloud(vec3(rand(-70, 70), rand(9, 18), rand(-60, 10)));
}
