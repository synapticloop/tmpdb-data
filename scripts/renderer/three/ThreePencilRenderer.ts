import * as THREE from "three";
import {mergeGeometries} from "./BufferGeometryUtils.ts";

import {Pencil} from "../../model/Pencil.ts";
import {Component} from "../../model/Component.ts";
import {Part} from "../../model/Part.ts";
import {Extra} from "../../model/Extra.ts";
import {ExtraPart} from "../../model/ExtraPart.ts";
import {Finish, decorationValues} from "../../model/meta/Finish.ts";
import {decorationToSvg, parsePatternAttributes, COLOUR_PLACEHOLDERS} from "../../utils/finish-decoration.ts";
import {listFiles} from "../../utils/filesystem.ts";
import fs from "fs";
import {ObjectMapper} from "json-object-mapper";
import {FrontBack} from "../../model/FrontBack.ts";

import {
	annulusGeometry,
	boreGeometry,
	discGeometry,
	extrudeProfile,
	flatShade,
	plainGeometry,
	ProfilePoint,
	quadraticBezier,
	revolveProfile,
	sampleQuadratic,
	shapeFromProfile,
	strokeOutline,
	swapUV
} from "./three-geometry.ts";

/**
 * The description of a single mesh that was generated, along with the colour
 * that each colour variant of the pencil gives it.
 *
 * The colour variants are kept out of the mesh itself so that a single scene
 * can be re-coloured in the browser without re-building the geometry.
 */
export interface ThreeMeshRecord {
	/** The unique name of the mesh within the pencil */
	name: string;
	/** The type of the component the mesh came from - "tip", "grip", "clip" and so on */
	componentType: string;
	/** The shape in the JSON that produced the mesh */
	shape: string;
	/** The material - "metal", "plastic" or "rubber" */
	material: string;
	/** The finish applied to the part - "" when there is none */
	finish: string;
	/** The hex colour for each colour variant of the pencil */
	colours: string[];
	/** The names of the meshes in the scene that this record covers */
	meshNames: string[];
}

/**
 * A hole that is cut into one end of a part.
 *
 * The lead and the plug that come out of the ends of a pencil are described
 * in the data by the `front` and `back` pieces. They are not drawn as rods -
 * they are the openings that the lead and the plug come through.
 */
export interface HoleOption {
	/** The radius of the hole */
	radius: number;
	/** Which end of the part the hole is at - "start" or "end" */
	end: "start" | "end";
}

/**
 * A finish that the viewer needs to be able to draw.
 */
export interface ThreeFinishPayload {
	name: string;
	pattern: string[];
	patternUnits: string;
	width: number;
	height: number;
}

export interface ThreeRenderResult {
	/** The scene, as three.js JSON that an ObjectLoader can read back */
	scene: unknown;
	/** The parts of the pencil, with the colour of each variant */
	records: ThreeMeshRecord[];
	/** The colour variants of the pencil */
	colours: string[];
	/** The finishes that the pencil uses */
	finishes: {[name: string]: ThreeFinishPayload};
	/** The length of the pencil in millimetres */
	totalLength: number;
}

const RADIAL_SEGMENTS = 64;

/**
 * The number of segments around the inside of a hole.
 */
const BORE_SEGMENTS = 32;

/**
 * How deep a hole goes into the end of a part.
 */
const BORE_DEPTH = 1.5;

/**
 * The number of SVG units to the millimetre that the SVG renderer draws at.
 */
const SVG_SCALE = 5;

/**
 * Turn a colour from the data into a hex code.
 *
 * The data uses hex codes for the mapped colours and CSS colour names for
 * everything else - "silver", "dimgray" and so on. Anything that is neither
 * is given a neutral grey, because the data has a few names that are not real
 * colours ("brass" for instance).
 */
export function toHexColour(colour: string): string {
	if(!colour) {
		return("#ffffff");
	}

	if(colour.startsWith("#")) {
		return(colour.toLowerCase());
	}

	const named = (THREE.Color as unknown as {NAMES: {[key: string]: number}}).NAMES;
	const value = named ? named[colour.toLowerCase()] : undefined;

	if(value === undefined) {
		return("#cccccc");
	}

	return("#" + value.toString(16).padStart(6, "0"));
}

/**
 * The physical properties that go with each of the materials in the data.
 */
function materialProperties(material: string): {metalness: number, roughness: number} {
	switch(material) {
		case "metal":
			return({metalness: 0.95, roughness: 0.3});
		case "plastic":
			return({metalness: 0.0, roughness: 0.42});
		case "rubber":
			return({metalness: 0.0, roughness: 0.88});
		case "lead":
			return({metalness: 0.05, roughness: 0.6});
		default:
			return({metalness: 0.1, roughness: 0.5});
	}
}

/**
 * Render a pencil as a three.js scene.
 *
 * This is an outside view only - the internal components of the pencil (the
 * `internal_start` and `internal_end` parts) are not rendered at all, and the
 * `joined` field is not used because it only describes how the lines between
 * two parts are drawn in the 2D cross section.
 */
export class ThreePencilRenderer {
	private static defaultFinishMap: Map<string, Finish> = new Map();

	private readonly pencil: Pencil;
	private readonly pencilDir: string;
	private readonly variantCount: number;
	private readonly finishMap: Map<string, Finish> = new Map();

	private records: ThreeMeshRecord[] = [];
	private usedNames: Set<string> = new Set();

	constructor(pencil: Pencil, pencilDir: string) {
		this.pencil = pencil;
		this.pencilDir = pencilDir;
		this.variantCount = pencil.getColours().length;

		this.loadFinishes(pencilDir);
	}

	/**
	 * Load the finishes - the ones that come with the project and the ones
	 * that the brand has added itself.
	 */
	private loadFinishes(pencilDir: string): void {
		if(ThreePencilRenderer.defaultFinishMap.size === 0) {
			for(const listFile of listFiles("./meta/finish")) {
				const finishName = listFile.substring(0, listFile.lastIndexOf("."));
				const finish: Finish = ObjectMapper.deserialize(Finish, JSON.parse(fs.readFileSync("./meta/finish/" + listFile, "utf8")));
				ThreePencilRenderer.defaultFinishMap.set(finishName, finish);
			}
		}

		const customDir = "./data/pencil/" + pencilDir + "/finish/";
		if(fs.existsSync(customDir)) {
			for(const listFile of listFiles(customDir)) {
				const finishName = listFile.substring(0, listFile.lastIndexOf("."));
				const finish: Finish = ObjectMapper.deserialize(Finish, JSON.parse(fs.readFileSync(customDir + listFile, "utf8")));
				this.finishMap.set(finishName, finish);
			}
		}
	}

	/**
	 * Find the definition of a finish.
	 *
	 * A finish that a brand has added itself wins over one of the ones that
	 * come with the project.
	 */
	private findFinish(name: string): Finish {
		return(this.finishMap.get(name) ?? ThreePencilRenderer.defaultFinishMap.get(name) ?? null);
	}

	/**
	 * Render the pencil.
	 *
	 * The result is everything that is needed to draw it - the scene, the
	 * colour of every part and the finishes that are used on it.
	 */
	render(colourIndex: number): ThreeRenderResult {
		const built = this.build(colourIndex);

		const finishes: {[name: string]: ThreeFinishPayload} = {};
		for(const record of built.records) {
			for(const name of record.finish.split(",")) {
				const finishName = name.trim();
				if(finishes[finishName]) {
					continue;
				}

				const definition = this.findFinish(finishName);
				if(!definition || !definition.pattern || definition.pattern.length === 0) {
					continue;
				}

				const attributes = parsePatternAttributes(definition.pattern[0] ?? "");
				finishes[finishName] = {
					name: definition.name,
					pattern: definition.pattern,
					patternUnits: attributes.patternUnits,
					width: attributes.width,
					height: attributes.height
				};
			}
		}

		return({
			scene: built.group.toJSON(),
			records: built.records,
			colours: this.pencil.getColours(),
			finishes,
			totalLength: built.totalLength
		});
	}

	/**
	 * Build the scene for the pencil.
	 */
	build(colourIndex: number): {group: THREE.Group, records: ThreeMeshRecord[], totalLength: number} {
		this.records = [];
		this.usedNames = new Set();

		const group = new THREE.Group();
		group.name = this.pencil.text;

		let cursorX = 0;
		let rearExtent = 0;

		// the lead comes out of the front of the pencil and the plug comes out
		// of the back, so there is a hole at each end of it
		const frontHole = this.holeFrom(this.pencil.front, "start");
		const backHole = this.holeFrom(this.pencil.back, "end");

		// the first and the last parts that are actually on the outside
		let firstPart: Part = null;
		let lastPart: Part = null;
		for(const component of this.pencil.components) {
			if(component.isHidden || component.parts.length === 0) {
				continue;
			}
			if(firstPart === null) {
				firstPart = component.parts[0];
			}
			lastPart = component.parts[component.parts.length - 1];
		}

		for(const component of this.pencil.components) {
			// a component with no external parts is entirely internal to the
			// pencil and is not part of the outside view
			if(component.isHidden || component.parts.length === 0) {
				continue;
			}

			const componentStartX = cursorX;
			let partCursorX = cursorX;

			for(const [partIndex, part] of component.parts.entries()) {
				let hole: HoleOption = null;
				if(part === firstPart) {
					hole = frontHole;
				} else if(part === lastPart) {
					hole = backHole;
				}

				const mesh = this.buildPart(part, component, partIndex, hole);
				if(mesh) {
					mesh.position.x = partCursorX + part.internalOffset;
					group.add(mesh);
				}

				const shell = this.buildFinishShell(part, component, partIndex);
				if(shell) {
					shell.position.x = partCursorX + part.internalOffset;
					group.add(shell);
				}

				partCursorX += part.length;
				rearExtent = Math.max(rearExtent, this.partEnd(part, partCursorX - part.length));
			}

			cursorX = partCursorX;

			for(const [extraIndex, extra] of component.extras.entries()) {
				const mesh = this.buildExtra(extra, component, extraIndex);
				if(mesh) {
					mesh.position.x = componentStartX;
					group.add(mesh);
				}
			}
		}

		// the `front` and `back` pieces are deliberately not rendered.
		//
		// They describe the lead and the plug that sit at the two ends of the
		// pencil, but the length that they carry is a placeholder - it is
		// 10mm in every pencil in the data, whether the pencil takes a 0.5mm
		// lead or none at all. The width is the real measurement, and the SVG
		// renderer only ever uses that, drawing the lead as a circle in the
		// front view rather than as a rod. Rendering the length would put a
		// long spike on the front of every pencil.

		// the matrix of each mesh is only worked out when the scene is
		// updated, and the matrix is what gets written out when the scene is
		// saved - so make sure it is up to date
		group.updateMatrixWorld(true);

		return({
			group,
			records: this.records,
			totalLength: this.pencil.totalLength
		});
	}


	/**
	 * The hole that the lead or the plug comes through.
	 *
	 * The `front` and `back` pieces describe the lead and the plug that come
	 * out of the ends of the pencil. Their width is the diameter of the lead
	 * or the plug, which is the size of the opening it comes through.
	 */
	private holeFrom(pieces: FrontBack[], end: "start" | "end"): HoleOption {
		if(pieces.length === 0) {
			return(null);
		}

		const width = pieces[0].width;
		if(!width || width <= 0) {
			return(null);
		}

		return({radius: width / 2, end});
	}

	/**
	 * Work out the colour that each variant of the pencil gives a part.
	 */
	private coloursFor(colourSource: {getOpacityColour: (index: number) => {colour: string}}): string[] {
		const colours: string[] = [];
		for(let index = 0; index < this.variantCount; index++) {
			colours.push(toHexColour(colourSource.getOpacityColour(index).colour));
		}
		return(colours);
	}

	/**
	 * The colours that the marking of a finish uses, for each colour variant.
	 *
	 * The marking is drawn with the colour of the part, and the colour of the
	 * part changes with the colour variant, so the viewer needs to be able to
	 * draw the marking again for the variant that is being shown.
	 */
	private decorationColoursFor(part: Part): {background: string, colour: string}[] {
		const colours: {background: string, colour: string}[] = [];

		for(let index = 0; index < this.variantCount; index++) {
			const values = decorationValues(part, index);
			colours.push({background: String(values.background), colour: String(values.colour)});
		}

		return(colours);
	}

	private uniqueName(base: string): string {
		let name = base;
		let suffix = 2;
		while(this.usedNames.has(name)) {
			name = base + "-" + suffix;
			suffix++;
		}
		this.usedNames.add(name);
		return(name);
	}

	private createMaterial(material: string, colour: string): THREE.MeshStandardMaterial {
		const properties = materialProperties(material);
		return(new THREE.MeshStandardMaterial({
			color: new THREE.Color(colour),
			metalness: properties.metalness,
			roughness: properties.roughness,
			flatShading: false
		}));
	}

	/**
	 * Where a part actually ends along the axis.
	 *
	 * The layout in the data is measured along the axis, but a couple of the
	 * shapes do not fill their length - a dome has its rim at the start of the
	 * part and reaches only half of its control offset past that, and a
	 * `cylinder-rectangle` reaches past the corner of its slanted end.
	 */
	private partEnd(part: Part, startX: number): number {
		switch(part.shape) {
			case "cylinder-rectangle":
				return(startX + part.length + Math.max(part.xTopRightOffset, part.xBottomRightOffset));
			case "convex":
				return(startX + (part.offset[0] !== 0 ? part.offset[0] : part.length) / 2);
			case "concave":
				return(startX + part.length / 2);
		}
		return(startX + part.length);
	}

	/**
	 * Build the mesh for a single part of a component.
	 */
	private buildPart(part: Part, component: Component, partIndex: number, hole: HoleOption = null): THREE.Mesh | null {
		const geometry = this.geometryForPart(part, 0, hole);
		if(!geometry) {
			return(null);
		}

		const material = this.createMaterial(component.materials[0], toHexColour(part.getOpacityColour(0).colour));
		const mesh = new THREE.Mesh(geometry, material);

		const name = this.uniqueName(component.type + "-" + partIndex);
		mesh.name = name;
		mesh.userData = {
			componentType: component.type,
			shape: part.shape,
			material: component.materials[0],
			finish: part.finish
		};

		this.records.push({
			name,
			componentType: component.type,
			shape: part.shape,
			material: component.materials[0],
			finish: part.finish,
			colours: this.coloursFor(part),
			meshNames: [name]
		});

		return(mesh);
	}

	/**
	 * The shell that carries the finish of a part.
	 *
	 * A finish in the data is an SVG pattern that is painted on top of the
	 * colour of the part, which means the gaps in the pattern show the colour
	 * of the part underneath. To get the same result in 3D the part is drawn at
	 * full size and this shell is drawn just outside it, carrying the pattern
	 * with the gaps cut out of it.
	 *
	 * The pattern itself is applied by the viewer, which rasterises the SVG
	 * pattern into a texture.
	 */
	private buildFinishShell(part: Part, component: Component, partIndex: number): THREE.Mesh | null {
		const finishes = part.finish.split(",").map(finish => finish.trim()).filter(finish => finish.length > 0);
		if(finishes.length === 0) {
			return(null);
		}

		const geometry = this.geometryForPart(part, 0.12);
		if(!geometry) {
			return(null);
		}
		swapUV(geometry);

		// The marking that the finish draws on the part, worked out for this
		// part and handed over to the viewer as SVG.
		//
		// The colours are left in the markup - the colour of a part changes
		// with the colour variant, so the viewer fills them in and draws the
		// marking again when the variant changes. The colours that each
		// variant uses go with it.
		let decoration = "";
		for(const finishName of finishes) {
			const definition = this.findFinish(finishName);
			if(!definition || !definition.decoration || definition.decoration.length === 0) {
				continue;
			}
			decoration += decorationToSvg(definition.decoration, decorationValues(part, 0), COLOUR_PLACEHOLDERS);
		}

		const material = new THREE.MeshStandardMaterial({
			color: new THREE.Color("#ffffff"),
			metalness: 0.0,
			roughness: 0.85,
			alphaTest: 0.5,
			side: THREE.DoubleSide
		});

		const mesh = new THREE.Mesh(plainGeometry(geometry), material);
		const name = this.uniqueName(component.type + "-" + partIndex + "-finish");
		mesh.name = name;
		mesh.userData = {
			componentType: component.type,
			shape: "finish-shell",
			material: component.materials[0],
			finish: finishes.join(","),
			decoration,
			decorationColours: this.decorationColoursFor(part),
			finishPart: {
				length: part.length,
				height: Math.max(part.startHeight, part.endHeight)
			}
		};

		this.records.push({
			name,
			componentType: component.type,
			shape: "finish-shell",
			material: component.materials[0],
			finish: finishes.join(","),
			colours: this.coloursFor(part),
			meshNames: [name]
		});

		return(mesh);
	}

	/**
	 * The geometry for a part, in the coordinate space where the part starts at
	 * the origin and runs along the X axis.
	 *
	 * The `radiusOffset` grows every radius by the given amount - this is used
	 * for the shell that carries the finish, which sits just proud of the
	 * surface of the part itself.
	 */
	private geometryForPart(part: Part, radiusOffset: number = 0, hole: HoleOption = null): THREE.BufferGeometry | null {
		const length = part.length;
		const startRadius = part.startHeight / 2 + radiusOffset;
		const endRadius = part.endHeight / 2 + radiusOffset;

		switch(part.shape) {
			case "cylinder":
			case "cone":
			case "cylindrical": {
				if(hole) {
					const local = hole.end === "start" ? startRadius : endRadius;
					if(hole.radius > 0 && hole.radius < local) {
						return(this.boredCylinder(part, hole));
					}
				}

				const geometry = new THREE.CylinderGeometry(endRadius, startRadius, length, RADIAL_SEGMENTS, 1, false);
				geometry.rotateZ(-Math.PI / 2);
				geometry.translate(length / 2, 0, 0);
				return(plainGeometry(geometry));
			}

			case "hexagonal": {
				// the hexagon in the data is drawn flat to flat, so the half
				// of the flat to flat distance is the apothem, and the
				// circumradius follows from that
				const startRadius = part.startHeight / 2 + radiusOffset;
				const endRadius = part.endHeight / 2 + radiusOffset;
				const geometry = new THREE.CylinderGeometry(
					endRadius / Math.cos(30 * Math.PI / 180),
					startRadius / Math.cos(30 * Math.PI / 180),
					length, 6, 1, false);
				geometry.rotateZ(-Math.PI / 2);
				geometry.translate(length / 2, 0, 0);
				return(plainGeometry(flatShade(geometry)));
			}

			case "octagonal": {
				const startRadius = part.startHeight / 2 + radiusOffset;
				const endRadius = part.endHeight / 2 + radiusOffset;
				const geometry = new THREE.CylinderGeometry(
					endRadius / Math.cos(22.5 * Math.PI / 180),
					startRadius / Math.cos(22.5 * Math.PI / 180),
					length, 8, 1, false);
				// with eight sides a cylinder puts a vertex on each of its
				// axes, so it is turned by half a segment to get a flat on top
				// the way the 2D drawing has it
				geometry.rotateY(-Math.PI / 8);
				geometry.rotateZ(-Math.PI / 2);
				geometry.translate(length / 2, 0, 0);
				return(plainGeometry(flatShade(geometry)));
			}

			case "cylinder-rectangle": {
				// seen end on this shape is a circle with the bottom half
				// squared off - a tombstone. It is not a solid of revolution,
				// so it is extruded rather than revolved
				const radius = startRadius;
				const profile: ProfilePoint[] = [];

				const arcSegments = 32;
				for(let i = 0; i <= arcSegments; i++) {
					const angle = Math.PI - (i / arcSegments) * Math.PI;
					profile.push({
						x: Math.cos(angle) * radius,
						y: Math.sin(angle) * radius
					});
				}
				profile.push({x: radius, y: -radius});
				profile.push({x: -radius, y: -radius});

				const topRight = part.xTopRightOffset;
				const bottomRight = part.xBottomRightOffset;

				return(plainGeometry(extrudeProfile(profile, length, (y: number) => {
					return(length + topRight + (bottomRight - topRight) * ((radius - y) / (2 * radius)));
				})));
			}

			case "convex":
			case "concave": {
				return(this.domeGeometry(part, hole));
			}
		}

		return(null);
	}


	/**
	 * A cylinder or cone with a blind hole in one of its ends.
	 *
	 * The side of the part is built without its ends and the faces are put
	 * back as a disc at the far end and a ring at the end that has the hole in
	 * it, so that the hole opens through the face.
	 */
	private boredCylinder(part: Part, hole: HoleOption): THREE.BufferGeometry {
		const length = part.length;
		const startRadius = part.startHeight / 2;
		const endRadius = part.endHeight / 2;

		const side = new THREE.CylinderGeometry(endRadius, startRadius, length, RADIAL_SEGMENTS, 1, true);
		side.rotateZ(-Math.PI / 2);
		side.translate(length / 2, 0, 0);

		const pieces: THREE.BufferGeometry[] = [side];

		if(hole.end === "start") {
			// the face at the start of the part has the hole in it
			const face = annulusGeometry(startRadius, hole.radius, RADIAL_SEGMENTS, -1);
			pieces.push(face);

			const far = discGeometry(endRadius, RADIAL_SEGMENTS, 1);
			far.translate(length, 0, 0);
			pieces.push(far);

			const bore = boreGeometry(hole.radius, BORE_DEPTH, BORE_SEGMENTS);
			pieces.push(bore);
		} else {
			const face = annulusGeometry(endRadius, hole.radius, RADIAL_SEGMENTS, 1);
			face.translate(length, 0, 0);
			pieces.push(face);

			const near = discGeometry(startRadius, RADIAL_SEGMENTS, -1);
			pieces.push(near);

			const bore = boreGeometry(hole.radius, BORE_DEPTH, BORE_SEGMENTS);
			bore.rotateY(Math.PI);
			bore.translate(length, 0, 0);
			pieces.push(bore);
		}

		return(plainGeometry(mergeGeometries(pieces) as THREE.BufferGeometry));
	}

	/**
	 * The rounded end of a part - the `convex` and `concave` shapes.
	 *
	 * In the data these are a quadratic bezier that is revolved about the
	 * axis, which gives a dome that starts on the axis and opens out to the
	 * full radius of the part.
	 */
	private domeGeometry(part: Part, hole: HoleOption = null): THREE.BufferGeometry {
		const radius = part.startHeight / 2;

		let controlX = part.length;
		let controlY = 0;

		if(part.shape === "convex") {
			controlX = part.offset[0] !== 0 ? part.offset[0] : part.length;
			controlY = part.offset[1] !== 0 ? (part.startHeight / 2 - part.offset[1]) : part.startHeight / 2;
		}

		// the rim of the dome sits at the start of the part, on the axis
		const rim: ProfilePoint = {x: 0, y: radius};
		const tip: ProfilePoint = {x: 0, y: -radius};
		const control: ProfilePoint = {x: controlX, y: controlY};

		// find where the curve crosses the axis
		const cross = this.axisCrossing(rim, tip, control);

		// a hole in the end of the dome means the point of it is cut off and
		// the hole goes back into it
		const bored = hole !== null && hole.end === "end" && hole.radius > 0 && hole.radius < radius;
		const start = bored ? this.radiusCrossing(rim, tip, control, cross, hole.radius) : cross;

		const profile: {axial: number, radius: number}[] = [];
		const segments = 32;
		for(let i = 0; i <= segments; i++) {
			const t = start + (1 - start) * (i / segments);
			const point = quadraticBezier(rim, tip, control, t);
			profile.push({
				axial: point.x,
				radius: Math.abs(point.y)
			});
		}

		const pieces: THREE.BufferGeometry[] = [revolveProfile(profile, RADIAL_SEGMENTS)];

		if(bored) {
			const bore = boreGeometry(hole.radius, BORE_DEPTH, BORE_SEGMENTS);
			bore.rotateY(Math.PI);
			bore.translate(profile[0].axial, 0, 0);
			pieces.push(bore);
		}

		return(plainGeometry(mergeGeometries(pieces) as THREE.BufferGeometry));
	}

	/**
	 * The point along a quadratic bezier where it is a given distance from
	 * the axis.
	 *
	 * The curve starts on the axis and opens out, so the distance from the
	 * axis grows along it and the point can be found by bisection.
	 */
	private radiusCrossing(p0: ProfilePoint, p1: ProfilePoint, control: ProfilePoint, from: number, radius: number): number {
		let low = from;
		let high = 1;

		for(let i = 0; i < 40; i++) {
			const middle = (low + high) / 2;
			const point = quadraticBezier(p0, p1, control, middle);
			if(Math.abs(point.y) < radius) {
				low = middle;
			} else {
				high = middle;
			}
		}

		return((low + high) / 2);
	}

	/**
	 * The point along a quadratic bezier where it crosses the axis.
	 */
	private axisCrossing(p0: ProfilePoint, p1: ProfilePoint, control: ProfilePoint): number {
		const steps = 200;
		let previousT = 0;
		let previousY = quadraticBezier(p0, p1, control, 0).y;

		for(let i = 1; i <= steps; i++) {
			const t = i / steps;
			const y = quadraticBezier(p0, p1, control, t).y;

			if(previousY === 0) {
				return(previousT);
			}

			if((previousY > 0) !== (y > 0)) {
				// bisect between the two samples
				let low = previousT;
				let high = t;
				for(let j = 0; j < 40; j++) {
					const middle = (low + high) / 2;
					const middleY = quadraticBezier(p0, p1, control, middle).y;
					if((middleY > 0) === (previousY > 0)) {
						low = middle;
					} else {
						high = middle;
					}
				}
				return((low + high) / 2);
			}

			previousT = t;
			previousY = y;
		}

		return(0.5);
	}

	/**
	 * Build the mesh for a clip or any other "extra" that hangs off a
	 * component.
	 *
	 * An extra is a flat shape that is described in the plane that contains the
	 * axis of the pencil. It is extruded sideways to give it its depth.
	 */
	private buildExtra(extra: Extra, component: Component, extraIndex: number): THREE.Mesh | null {
		const shapes: THREE.Shape[] = [];

		for(const extraPart of extra.extraParts) {
			const shape = this.shapeForExtraPart(extraPart, extra);
			if(shape) {
				shapes.push(shape);
			}
		}

		if(shapes.length === 0) {
			return(null);
		}

		const material = this.createMaterial(component.materials[0], toHexColour(extra.getOpacityColour(0).colour));

		const group = new THREE.Group();
		const name = this.uniqueName(component.type + "-extra-" + extraIndex);
		const meshNames: string[] = [];

		for(const [shapeIndex, shape] of shapes.entries()) {
			const geometry = new THREE.ExtrudeGeometry(shape, {
				depth: extra.depth,
				bevelEnabled: false,
				curveSegments: 32
			});
			geometry.translate(0, 0, -extra.depth / 2);

			const mesh = new THREE.Mesh(plainGeometry(geometry), material);
			mesh.name = name + "-part-" + shapeIndex;
			meshNames.push(mesh.name);
			group.add(mesh);
		}

		this.records.push({
			name,
			componentType: component.type,
			shape: "extra",
			material: component.materials[0],
			finish: "",
			colours: this.coloursFor(extra),
			meshNames
		});

		group.userData = {
			componentType: component.type,
			shape: "extra",
			material: component.materials[0],
			finish: ""
		};

		return(group as unknown as THREE.Mesh);
	}

	/**
	 * The width of a stroke on one of the parts of an extra.
	 *
	 * The width in the data is the width of an SVG stroke rather than a
	 * measurement in millimetres - the SVG renderer draws it straight onto the
	 * path, and the drawing works at five units to the millimetre. A width of
	 * five is therefore a blade of one millimetre, which is the thickness of
	 * the sheet metal that a clip is made of. It also has to be that way -
	 * the clip is only four millimetres tall, so a five millimetre blade
	 * would not fit inside it.
	 */
	private strokeWidth(extraPart: ExtraPart): number {
		return(extraPart.width / SVG_SCALE);
	}

	/**
	 * Turn one of the parts of an extra into a shape that can be extruded.
	 *
	 * The points of the extra are given in the plane of the clip - the first
	 * value is the distance along the pencil and the second is the distance
	 * above the origin of the extra. The origin of the extra sits at
	 * `yOffset` above the axis of the pencil.
	 */
	private shapeForExtraPart(extraPart: ExtraPart, extra: Extra): THREE.Shape | null {
		const points = extraPart.points;
		const toAbsolute = (point: ProfilePoint): ProfilePoint => {
			return({x: point.x + extra.xOffset, y: extra.yOffset - point.y});
		};

		switch(extraPart.shape) {
			case "curve": {
				const p0 = toAbsolute({x: points[0], y: points[1]});
				const p1 = toAbsolute({x: points[2], y: points[3]});
				const control = toAbsolute({x: points[4], y: points[5]});

				const sampled = sampleQuadratic(p0, p1, control, 48);
				const outline = strokeOutline(sampled, this.strokeWidth(extraPart));
				return(shapeFromProfile(outline));
			}

			case "curve-fill": {
				const p0 = toAbsolute({x: points[0], y: points[1]});
				const p1 = toAbsolute({x: points[2], y: points[3]});
				const control = toAbsolute({x: points[4], y: points[5]});

				const sampled = sampleQuadratic(p0, p1, control, 48);
				const outline: ProfilePoint[] = sampled.slice();
				outline.push({x: p0.x, y: p0.y});
				return(shapeFromProfile(outline));
			}

			case "rectangle-fill":
			case "rectangle": {
				const left = points[0];
				const top = points[1];
				const width = points[2];
				const height = points[3];

				const outline: ProfilePoint[] = [
					toAbsolute({x: left, y: top}),
					toAbsolute({x: left + width, y: top}),
					toAbsolute({x: left + width, y: top + height}),
					toAbsolute({x: left, y: top + height})
				];
				return(shapeFromProfile(outline));
			}

			case "line": {
				const p0 = toAbsolute({x: points[0], y: points[1]});
				const p1 = toAbsolute({x: points[2], y: points[3]});

				const outline = strokeOutline([p0, p1], this.strokeWidth(extraPart));
				return(shapeFromProfile(outline));
			}
		}

		return(null);
	}
}
