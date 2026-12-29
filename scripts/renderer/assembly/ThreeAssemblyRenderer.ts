import * as THREE from "three";

import {Pencil} from "../../model/Pencil.ts";
import {Component} from "../../model/Component.ts";
import {Part} from "../../model/Part.ts";
import {FrontBack} from "../../model/FrontBack.ts";
import {OpaqueColour} from "../../model/meta/OpaqueColour.ts";

import {ThreeMeshRecord, ThreePencilRenderer, ThreeRenderResult, toHexColour} from "../three/ThreePencilRenderer.ts";
import {flatShade, plainGeometry} from "../three/three-geometry.ts";

/**
 * A piece of the pencil - one of the things that are put together, one at a
 * time.
 *
 * A piece is a component of the pencil along with the parts that are inside
 * it, or a run of components that have nothing on the outside at all, or the
 * lead, or the plug.
 */
export interface ThreeAssemblyPiece {
	/** The order in which the pieces are put together - the first one is already in place */
	order: number;
	/** What the piece is - "jaws", "shaft + eraser clip + eraser", "lead" or "plug" */
	name: string;
	/** The kind of piece - "component", "internal", "lead" or "plug" */
	kind: string;
	/** How far along the axis the piece sits from where it belongs when the pencil is pulled apart */
	offset: number;
}

/**
 * How the pencil comes apart.
 *
 * This is written into the scene itself, on the group that holds the pencil,
 * so that anything that loads the scene can pull it apart and put it back
 * together again.
 */
export interface ThreeAssembly {
	pieces: ThreeAssemblyPiece[];
	/** The space that is left between two pieces when the pencil is pulled apart */
	gap: number;
	/** The length of the pencil when it is pulled apart */
	explodedLength: number;
}

export interface ThreeAssemblyResult extends ThreeRenderResult {
	assembly: ThreeAssembly;
}

/**
 * A piece while it is being put together - the objects that move with it and
 * the stretch of the axis that it covers.
 */
interface AssemblyUnit {
	kind: string;
	name: string;
	/** Where the outside of the piece starts */
	start: number;
	/** Where the outside of the piece ends */
	end: number;
	objects: THREE.Object3D[];
	box: THREE.Box3;
	offset: number;
}

/**
 * The number of segments around a round part.
 *
 * The parts inside the pencil are small and are only seen while it is pulled
 * apart, so they are built with half as many segments as the outside of it,
 * which keeps the size of the scene down.
 */
const INNER_RADIAL_SEGMENTS = 32;

/**
 * The space that is left between two pieces when the pencil is pulled apart.
 *
 * It is measured from the furthest point of one piece to the nearest point of
 * the next, so the parts that stick out of a piece - the mechanism that hangs
 * out of the back of the jaws, the tube that runs forward out of the cap -
 * are clear of the piece next to it.
 */
const EXPLODED_GAP = 12;

/**
 * How deep the hole goes into the end of the pencil.
 *
 * The lead and the plug sit at the bottom of the hole that the outside
 * renderer cuts into the end of the pencil, so this has to be the depth that
 * it cuts them to.
 */
const BORE_DEPTH = 1.5;

/**
 * How far in front of the floor of the hole the end of the lead or of the plug
 * sits.
 *
 * The floor of the hole and the end of the lead are both flat faces at the
 * same place, and two faces in the same place fight with each other - one of
 * them has to be in front of the other.
 */
const BORE_CLEARANCE = 0.05;

/**
 * The shapes that the outside renderer builds a mesh for.
 *
 * The assembly renderer does not rebuild the outside of the pencil, it uses
 * the one that the outside renderer has already made, so it has to know how
 * many objects each component added to it. A part with a shape that is not in
 * this list is not drawn.
 */
const OUTSIDE_SHAPES = new Set(["cylinder", "cone", "cylindrical", "hexagonal", "octagonal", "cylinder-rectangle", "convex", "concave"]);

/**
 * The shapes of the parts of an extra - a clip - that the outside renderer
 * builds a mesh for.
 */
const EXTRA_SHAPES = new Set(["curve", "curve-fill", "rectangle-fill", "rectangle", "line"]);

/**
 * The physical properties that go with each of the materials in the data.
 *
 * These are the values that the outside renderer uses, kept here for the
 * parts that have no outside to copy a material from.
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
 * Render a pencil as a three.js scene that can be pulled apart and put back
 * together.
 *
 * This is a renderer of its own, and it does not change the outside renderer
 * or what it writes out. It takes the outside view that the outside renderer
 * builds and adds to it everything that cannot be seen from the outside:
 *
 *  - the parts inside each component - the `internal_start` and `internal_end`
 *    parts, which reach back over the component before and forward over the
 *    component after
 *  - the components that have nothing on the outside at all
 *  - the lead and the plug, which sit in the holes at the two ends
 *
 * The scene is then described as a list of pieces - each one a component with
 * its inner parts, or a run of components that are entirely internal, or the
 * lead, or the plug - along with how far along the axis each piece sits when
 * the pencil is pulled apart. The viewer moves the pieces between the two
 * positions.
 */
export class ThreeAssemblyRenderer extends ThreePencilRenderer {
	private readonly assemblyPencil: Pencil;

	constructor(pencil: Pencil, pencilDir: string) {
		super(pencil, pencilDir);
		this.assemblyPencil = pencil;
	}

	/**
	 * Render the pencil.
	 *
	 * The result is the outside view that the outside renderer makes, with the
	 * inner parts added to the scene and the way the pencil comes apart
	 * written into it.
	 */
	render(colourIndex: number): ThreeAssemblyResult {
		// The outside view. Going through the outside renderer is the only way
		// to get at the finishes that it works out for the parts, so this is
		// the scene, the records and the finishes of the outside of the pencil.
		const outside = super.render(colourIndex);

		// ... and the same outside view again, as a scene that can be added to.
		// Building it takes a few milliseconds, and the two builds are kept
		// apart so that the outside renderer stays exactly as it is.
		const built = this.build(colourIndex);

		const assembly = this.assemble(built.group, built.records);

		return({
			...outside,
			scene: built.group.toJSON(),
			records: built.records,
			assembly
		});
	}

	/**
	 * Add the inner parts of the pencil to the scene and work out how it comes
	 * apart.
	 */
	private assemble(group: THREE.Group, records: ThreeMeshRecord[]): ThreeAssembly {
		// the objects that the outside renderer put into the scene, before
		// anything is added to it
		const outsideObjects = group.children.slice();

		const usedNames = new Set<string>();
		group.traverse(object => {
			if(object.name) {
				usedNames.add(object.name);
			}
		});

		const units: AssemblyUnit[] = [];

		// how far along the axis the pencil has been built up to - the
		// components follow each other along it without a gap
		let cursor = 0;

		// how many of the objects of the outside view have been accounted for
		let outsideIndex = 0;

		for(const component of this.assemblyPencil.components) {
			const start = cursor;
			const end = cursor + component.length;
			cursor = end;

			const hasOutside = !component.isHidden && component.parts.length > 0;
			const objects: THREE.Object3D[] = [];

			// the outside of the component, which the outside renderer has
			// already built
			if(hasOutside) {
				const count = this.outsideObjectCount(component);
				for(const object of outsideObjects.slice(outsideIndex, outsideIndex + count)) {
					if(object.userData.componentType !== component.type) {
						throw new Error(`The outside view of '${component.type}' is not what the assembly renderer expected - has the outside renderer changed?`);
					}
					objects.push(object);
				}
				outsideIndex += count;
			}

			// the parts inside it
			for(const placed of this.internalParts(component, start, end)) {
				const name = this.uniqueAssemblyName(usedNames, component.type + "-internal-" + placed.index);
				const mesh = this.buildInternalPart(placed.part, component, name, placed.x);
				if(!mesh) {
					continue;
				}

				group.add(mesh);
				objects.push(mesh);
				records.push({
					name,
					componentType: component.type,
					shape: placed.part.shape,
					material: component.materials[0],
					finish: placed.part.finish ?? "",
					colours: this.variantColours(placed.part),
					meshNames: [name]
				});
			}

			if(objects.length === 0) {
				// there is nothing to show for this component
				continue;
			}

			// A component that has nothing on the outside sits inside the
			// components either side of it, and two of them in a row are
			// drawn in the same place - the eraser in its clip at the end of
			// the shaft, for instance. They stay together as one piece, in the
			// positions that they have in the pencil.
			const previous = units.length > 0 ? units[units.length - 1] : null;
			if(!hasOutside && previous !== null && previous.kind === "internal") {
				previous.name += " + " + component.type;
				previous.objects.push(...objects);
			} else {
				units.push({
					kind: hasOutside ? "component" : "internal",
					name: component.type,
					start,
					end,
					objects,
					box: new THREE.Box3(),
					offset: 0
				});
			}
		}

		if(outsideIndex !== outsideObjects.length) {
			throw new Error(`The outside view has ${outsideObjects.length} objects in it and the assembly renderer accounted for ${outsideIndex} of them - has the outside renderer changed?`);
		}

		group.updateMatrixWorld(true);

		for(const unit of units) {
			for(const object of unit.objects) {
				unit.box.expandByObject(object);
			}
		}

		// the lead comes out of the front of the pencil and the plug comes out
		// of the back
		const lead = this.buildEndPiece(this.assemblyPencil.front, "lead", true, units, usedNames, group, records);
		const plug = this.buildEndPiece(this.assemblyPencil.back, "plug", false, units, usedNames, group, records);

		// Pull the pieces apart along the axis. Each one is moved far enough
		// that the parts which stick out of the piece before it and the parts
		// which stick out of the piece after it are clear of each other.
		let offset = 0;
		for(const [index, unit] of units.entries()) {
			if(index > 0) {
				const previous = units[index - 1];
				const reachesForward = Math.max(0, previous.box.max.x - previous.end);
				const reachesBack = Math.max(0, unit.start - unit.box.min.x);
				offset += reachesForward + reachesBack + EXPLODED_GAP;
			}
			unit.offset = offset;
		}

		// The lead sits clear of the front of the first piece and the plug
		// clear of the back of the last one, where those pieces are once they
		// are pulled apart, so that neither of them is in the way of a piece
		// that is on its way in.
		if(lead) {
			lead.offset = units[0].box.min.x + units[0].offset - EXPLODED_GAP - lead.box.max.x;
		}
		if(plug) {
			const last = units[units.length - 1];
			plug.offset = last.box.max.x + last.offset + EXPLODED_GAP - plug.box.min.x;
		}

		// The plug is pushed in from the back once the last component is on,
		// and the lead goes into the front last of all.
		const ordered: AssemblyUnit[] = [...units];
		if(plug) {
			ordered.push(plug);
		}
		if(lead) {
			ordered.push(lead);
		}

		const pieces: ThreeAssemblyPiece[] = [];
		let explodedMin = Infinity;
		let explodedMax = -Infinity;

		for(const [order, unit] of ordered.entries()) {
			for(const object of unit.objects) {
				object.userData.piece = order;
			}

			pieces.push({
				order,
				name: unit.name,
				kind: unit.kind,
				offset: Math.round(unit.offset * 1000) / 1000
			});

			explodedMin = Math.min(explodedMin, unit.box.min.x + unit.offset);
			explodedMax = Math.max(explodedMax, unit.box.max.x + unit.offset);
		}

		const assembly: ThreeAssembly = {
			pieces,
			gap: EXPLODED_GAP,
			explodedLength: pieces.length > 0 ? Math.round((explodedMax - explodedMin) * 1000) / 1000 : 0
		};

		group.userData.assembly = assembly;

		return(assembly);
	}

	/**
	 * Where the parts inside a component sit along the axis.
	 *
	 * This is the layout that the exploded SVG renderer draws: the parts at
	 * the start of a component reach back over the component before it, and
	 * the parts at the end reach forward over the component after it. The
	 * `internal_offset` of a part moves the part itself and everything that
	 * comes after it, so a part can sit on top of the one before it.
	 */
	private internalParts(component: Component, start: number, end: number): {part: Part, x: number, index: string}[] {
		const placed: {part: Part, x: number, index: string}[] = [];

		let x = start - component.internalStartLength;
		let offsets = 0;
		for(const [index, part] of component.internalStart.entries()) {
			placed.push({part, x: x + part.internalOffset, index: "start-" + index});
			x += part.length + part.internalOffset;
			offsets += part.internalOffset;
		}

		// A component that has an outside of its own has its inner parts at
		// the end hanging off the end of that. A component that has none has
		// nothing for them to hang off, so they carry on from where the parts
		// at the start finished.
		const hasOutside = !component.isHidden && component.parts.length > 0;
		x = hasOutside ? end : start + offsets;
		for(const [index, part] of component.internalEnd.entries()) {
			placed.push({part, x: x + part.internalOffset, index: "end-" + index});
			x += part.length + part.internalOffset;
		}

		return(placed);
	}

	/**
	 * Build the mesh for one of the parts inside a component.
	 *
	 * A part that the data says is see-through is drawn see-through, the way
	 * the SVG renderer draws it.
	 */
	private buildInternalPart(part: Part, component: Component, name: string, x: number): THREE.Mesh | null {
		if(!(part.length > 0) || !(Math.max(part.startHeight, part.endHeight) > 0)) {
			// a part with no size - there are a few of them in the data
			return(null);
		}

		const geometry = this.internalGeometry(part);
		if(!geometry) {
			return(null);
		}

		const colour = part.getOpacityColour(0);
		const properties = materialProperties(component.materials[0]);

		const material = new THREE.MeshStandardMaterial({
			color: new THREE.Color(toHexColour(colour.colour)),
			metalness: properties.metalness,
			roughness: properties.roughness,
			transparent: colour.opacity < 1,
			opacity: colour.opacity,
			// a see-through part must not hide what is behind it
			depthWrite: colour.opacity >= 1
		});

		const mesh = new THREE.Mesh(geometry, material);
		mesh.name = name;
		mesh.position.x = x;
		mesh.userData = {
			componentType: component.type,
			shape: part.shape,
			material: component.materials[0],
			finish: part.finish ?? "",
			internal: true
		};

		return(mesh);
	}

	/**
	 * The geometry for a part that is inside the pencil, in the coordinate
	 * space where the part starts at the origin and runs along the X axis.
	 *
	 * Every inner part in the data is a cylinder, a cone or a hexagonal bar.
	 * The shapes that are built here are the ones that the outside renderer
	 * builds for the same shapes, so that a part looks the same whether it is
	 * on the outside or the inside. A shape that is not here is not drawn.
	 *
	 * NOTE: a `shape_offset` on an inner part is not used. It slants the end
	 * of a part in the 2D drawing, which is not something that a cylinder can
	 * do, and only one inner part in the data has one.
	 */
	private internalGeometry(part: Part): THREE.BufferGeometry | null {
		const length = part.length;
		const startRadius = part.startHeight / 2;
		const endRadius = part.endHeight / 2;

		switch(part.shape) {
			case "cylinder":
			case "cone":
			case "cylindrical": {
				const geometry = new THREE.CylinderGeometry(endRadius, startRadius, length, INNER_RADIAL_SEGMENTS, 1, false);
				geometry.rotateZ(-Math.PI / 2);
				geometry.translate(length / 2, 0, 0);
				return(plainGeometry(geometry));
			}

			case "hexagonal": {
				// the hexagon in the data is drawn flat to flat, so the half
				// of the flat to flat distance is the apothem, and the
				// circumradius follows from that
				const geometry = new THREE.CylinderGeometry(
					endRadius / Math.cos(30 * Math.PI / 180),
					startRadius / Math.cos(30 * Math.PI / 180),
					length, 6, 1, false);
				geometry.rotateZ(-Math.PI / 2);
				geometry.translate(length / 2, 0, 0);
				return(plainGeometry(flatShade(geometry)));
			}

			case "octagonal": {
				const geometry = new THREE.CylinderGeometry(
					endRadius / Math.cos(22.5 * Math.PI / 180),
					startRadius / Math.cos(22.5 * Math.PI / 180),
					length, 8, 1, false);
				geometry.rotateY(-Math.PI / 8);
				geometry.rotateZ(-Math.PI / 2);
				geometry.translate(length / 2, 0, 0);
				return(plainGeometry(flatShade(geometry)));
			}
		}

		return(null);
	}

	/**
	 * Build the lead that comes out of the front of the pencil, or the plug
	 * that comes out of the back.
	 *
	 * The width of the piece in the data is the real measurement - it is the
	 * size of the hole that the outside renderer cuts into the end of the
	 * pencil. The length is a placeholder that the data does not measure, so
	 * the piece is drawn as a rod of that length and no longer.
	 *
	 * In the pencil the piece is pushed right in, so that its end sits at the
	 * bottom of the hole and nothing of it shows from the outside. When the
	 * pencil is pulled apart it sits clear of the piece that it came out of.
	 */
	private buildEndPiece(pieces: FrontBack[], name: string, atFront: boolean, units: AssemblyUnit[],
												usedNames: Set<string>, group: THREE.Group, records: ThreeMeshRecord[]): AssemblyUnit | null {
		const piece = pieces.length > 0 ? pieces[0] : null;
		if(!piece || !(piece.width > 0) || !(piece.length > 0) || units.length === 0) {
			return(null);
		}

		// the end of the pencil that the piece goes into - the furthest point
		// of the outside of the pencil at that end
		let opening: number = null;
		for(const unit of atFront ? units : units.slice().reverse()) {
			for(const object of unit.objects) {
				if(object.userData.internal || object.userData.shape === "extra") {
					continue;
				}
				const box = new THREE.Box3().expandByObject(object);
				if(opening === null) {
					opening = atFront ? box.min.x : box.max.x;
				} else {
					opening = atFront ? Math.min(opening, box.min.x) : Math.max(opening, box.max.x);
				}
			}
			if(opening !== null) {
				break;
			}
		}

		if(opening === null) {
			return(null);
		}

		const radius = piece.width / 2;
		const length = piece.length;

		const geometry = new THREE.CylinderGeometry(radius, radius, length, INNER_RADIAL_SEGMENTS, 1, false);
		geometry.rotateZ(-Math.PI / 2);
		geometry.translate(length / 2, 0, 0);

		const properties = materialProperties("lead");
		const colours = this.endPieceColours(piece);
		const material = new THREE.MeshStandardMaterial({
			color: new THREE.Color(colours[0] ?? "#ffffff"),
			metalness: properties.metalness,
			roughness: properties.roughness
		});

		const mesh = new THREE.Mesh(plainGeometry(geometry), material);
		mesh.name = this.uniqueAssemblyName(usedNames, name);
		// The rod is built along the axis from its own origin, so it is placed
		// with its outer end at the bottom of the hole and the rest of it
		// running back into the pencil.
		mesh.position.x = atFront
			? opening + BORE_DEPTH - BORE_CLEARANCE
			: opening - BORE_DEPTH + BORE_CLEARANCE - length;
		mesh.userData = {
			componentType: name,
			shape: "cylinder",
			material: "lead",
			finish: "",
			internal: true
		};

		group.add(mesh);
		records.push({
			name: mesh.name,
			componentType: name,
			shape: "cylinder",
			material: "lead",
			finish: "",
			colours,
			meshNames: [mesh.name]
		});

		group.updateMatrixWorld(true);

		const box = new THREE.Box3().expandByObject(mesh);

		return({
			kind: name,
			name,
			start: box.min.x,
			end: box.max.x,
			objects: [mesh],
			box,
			// how far along the axis the piece sits from where it belongs is
			// worked out once the pieces have been pulled apart
			offset: 0
		});
	}

	/**
	 * How many objects the outside renderer adds to the scene for a component.
	 *
	 * The outside renderer adds them in the order that the components come in,
	 * so this is what tells the assembly renderer which of the objects belong
	 * to which component.
	 */
	private outsideObjectCount(component: Component): number {
		let count = 0;

		for(const part of component.parts) {
			if(!OUTSIDE_SHAPES.has(part.shape)) {
				// nothing is drawn for a shape that is not known
				continue;
			}

			count += 1;

			const finishes = part.finish.split(",").map(finish => finish.trim()).filter(finish => finish.length > 0);
			if(finishes.length > 0) {
				// the shell that carries the finish
				count += 1;
			}
		}

		for(const extra of component.extras) {
			if(extra.extraParts.some(extraPart => EXTRA_SHAPES.has(extraPart.shape))) {
				count += 1;
			}
		}

		return(count);
	}

	/**
	 * The colour that each variant of the pencil gives a part.
	 */
	private variantColours(source: {getOpacityColour: (index: number) => {colour: string}}): string[] {
		const colours: string[] = [];
		for(let index = 0; index < this.assemblyPencil.getColours().length; index++) {
			const colour = source.getOpacityColour(index);
			colours.push(colour ? toHexColour(colour.colour) : "#ffffff");
		}
		return(colours);
	}

	/**
	 * The colour that each variant of the pencil gives the lead or the plug.
	 *
	 * The fill of a front or back piece in the data is either a list of
	 * colours or a single colour written as a string. The model reads a
	 * string as though it were a list of one-character colours - "black"
	 * becomes the five colours b, l, a, c and k - so the fill is read here the
	 * way that it was written.
	 */
	private endPieceColours(piece: FrontBack): string[] {
		const fill = (piece as unknown as {fill: string | string[]}).fill;
		const definitions = Array.isArray(fill) ? fill : (typeof fill === "string" ? [fill] : []);

		const colours: string[] = [];
		for(let index = 0; index < this.assemblyPencil.getColours().length; index++) {
			if(definitions.length > 0) {
				const definition = definitions[Math.min(index, definitions.length - 1)];
				colours.push(toHexColour(new OpaqueColour(this.assemblyPencil.colourMap, definition).colour));
			} else {
				// a piece with no fill of its own takes the colour of the pencil
				const colour = piece.getOpacityColour(index);
				colours.push(colour ? toHexColour(colour.colour) : "#ffffff");
			}
		}
		return(colours);
	}

	/**
	 * A name that is not already used by anything in the scene.
	 */
	private uniqueAssemblyName(used: Set<string>, base: string): string {
		let name = base;
		let suffix = 2;
		while(used.has(name)) {
			name = base + "-" + suffix;
			suffix++;
		}
		used.add(name);
		return(name);
	}
}
