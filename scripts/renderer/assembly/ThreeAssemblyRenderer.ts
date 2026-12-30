import * as THREE from "three";

import {Pencil} from "../../model/Pencil.ts";
import {Component} from "../../model/Component.ts";
import {Part} from "../../model/Part.ts";
import {FrontBack} from "../../model/FrontBack.ts";
import {OpaqueColour} from "../../model/meta/OpaqueColour.ts";

import {HoleOption, ThreeMeshRecord, ThreePencilRenderer, ThreeRenderResult, toHexColour} from "../three/ThreePencilRenderer.ts";
import {annulusGeometry, discGeometry, flatShade, plainGeometry, swapUV} from "../three/three-geometry.ts";
import {mergeGeometries} from "../three/BufferGeometryUtils.ts";

/**
 * A piece of the pencil - one of the things that are put together, one at a
 * time.
 *
 * A piece is a component of the pencil along with the parts that are inside
 * it, or a run of components that have nothing on the outside at all, or the
 * lead.
 */
export interface ThreeAssemblyPiece {
	/** The order in which the pieces are put together - the first one is already in place */
	order: number;
	/** What the piece is - "jaws", "shaft + eraser clip + eraser" or "lead" */
	name: string;
	/** The kind of piece - "component", "internal" or "lead" */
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
 * This is the depth that the outside renderer cuts the holes at the two ends
 * of the pencil to, so that a tube that keeps one of those holes looks the
 * same from its end once the pencil is put together.
 */
const BORE_DEPTH = 1.5;

/**
 * How far the lead sticks out of the front of the pencil when it is in, in
 * millimetres.
 */
const LEAD_STICK_OUT = 3;

/**
 * The number of segments around a part that is on the outside of the pencil.
 *
 * The outside renderer draws the outside of the pencil with this many
 * segments, and the tubes that take the place of its parts have to be just as
 * round.
 */
const OUTER_RADIAL_SEGMENTS = 64;

/**
 * The shapes of the parts that are drawn as tubes - hollow, with a wall -
 * rather than as the solid bars that the outside renderer builds.
 *
 * The cones are left solid because they are all tapered, and the two
 * octagonal caps are as well.  A part in the data can say which it is, with
 * a `solidity` of "hollow" or "solid", and that is what decides it.
 */
const HOLLOW_SHAPES = new Set(["cylinder", "hexagonal"]);

/**
 * The components that are drawn solid whatever shape their parts are.
 *
 * The cap of a pencil is a closed end, so it is not hollowed out. The cap
 * that sits on the shaft inside the Mr Pen is one as well.  A part of one of
 * these components can still be hollow, if the data says that it is.
 */
const SOLID_COMPONENTS = new Set(["cap", "shaft cap"]);

/**
 * How thick the wall of a tube is, as a share of the radius of the part.
 *
 * A share rather than a measurement keeps the bore of the thinnest parts -
 * the pipe that the lead comes out of is little more than a millimetre
 * across - open enough to be seen into.
 */
const HOLLOW_WALL = 0.25;

/**
 * How far the shell that carries the finish of a part sits proud of the
 * surface of the part.
 *
 * This is the value that the outside renderer uses, so that the shells that
 * are built again for the tubes sit exactly where the others do.
 */
const SHELL_OFFSET = 0.12;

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
 * The wall of a cylinder or of a hexagonal bar, running along the X axis from
 * the origin, without its ends.
 *
 * The hexagon in the data is drawn flat to flat, so half of the flat to flat
 * distance is the apothem, and the circumradius follows from that.
 */
function wallGeometry(length: number, startRadius: number, endRadius: number, segments: number, hexagonal: boolean): THREE.BufferGeometry {
	const cos30 = Math.cos(30 * Math.PI / 180);
	const geometry = hexagonal
		? new THREE.CylinderGeometry(endRadius / cos30, startRadius / cos30, length, 6, 1, true)
		: new THREE.CylinderGeometry(endRadius, startRadius, length, segments, 1, true);
	geometry.rotateZ(-Math.PI / 2);
	geometry.translate(length / 2, 0, 0);
	return(hexagonal ? flatShade(geometry) : geometry);
}

/**
 * The face at the end of a tube - the ring between the outside of the part
 * and the opening in it.
 *
 * `facing` is 1 for a face that looks along the axis towards the back of the
 * pencil and -1 for one that looks towards the front.
 */
function endFaceGeometry(outerRadius: number, innerRadius: number, segments: number, hexagonal: boolean, facing: number): THREE.BufferGeometry {
	if(!hexagonal) {
		return(annulusGeometry(outerRadius, innerRadius, segments, facing));
	}

	// A hexagonal bar has a round bore, so its end is a hexagon with a circle
	// cut out of it. The hexagon is laid out with its corners on the Z axis,
	// which is where the corners of the wall of the bar are.
	const corners: THREE.Vector2[] = [];
	for(let i = 0; i < 6; i++) {
		const angle = (i / 6) * Math.PI * 2;
		corners.push(new THREE.Vector2(
			(outerRadius / Math.cos(30 * Math.PI / 180)) * Math.cos(angle),
			(outerRadius / Math.cos(30 * Math.PI / 180)) * Math.sin(angle)));
	}

	const opening: THREE.Vector2[] = [];
	for(let i = 0; i < segments; i++) {
		const angle = (i / segments) * Math.PI * 2;
		opening.push(new THREE.Vector2(innerRadius * Math.cos(angle), innerRadius * Math.sin(angle)));
	}

	const shape = new THREE.Shape(corners);
	shape.holes.push(new THREE.Path(opening));

	const geometry = new THREE.ShapeGeometry(shape);
	geometry.rotateY(facing * Math.PI / 2);
	return(geometry);
}

/**
 * Turn a geometry inside out.
 *
 * The inside of a tube is seen from the inside, and a surface is only drawn
 * from the side that it faces, so the winding of the triangles and the
 * normals of the wall both have to be turned around.
 */
function turnInsideOut(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
	const index = geometry.getIndex();
	if(index) {
		const array = index.array;
		for(let i = 0; i < array.length; i += 3) {
			const swap = array[i];
			array[i] = array[i + 2];
			array[i + 2] = swap;
		}
		index.needsUpdate = true;
	} else {
		// the geometry has no index, so the winding is in the vertex order
		// itself - the first and the last vertex of each triangle are swapped
		for(const name of Object.keys(geometry.attributes)) {
			const attribute = geometry.getAttribute(name);
			const array = attribute.array;
			for(let i = 0; i < attribute.count; i += 3) {
				for(let k = 0; k < attribute.itemSize; k++) {
					const first = i * attribute.itemSize + k;
					const last = (i + 2) * attribute.itemSize + k;
					const swap = array[first];
					array[first] = array[last];
					array[last] = swap;
				}
			}
			attribute.needsUpdate = true;
		}
	}

	const normals = geometry.getAttribute("normal");
	for(let i = 0; i < normals.count; i++) {
		normals.setXYZ(i, -normals.getX(i), -normals.getY(i), -normals.getZ(i));
	}
	normals.needsUpdate = true;

	return(geometry);
}

/**
 * Put the pieces that a geometry is made of together into one.
 *
 * The pieces have to be all indexed or all not indexed to be put together,
 * and the flat shaded ones - the walls of a hexagonal bar - are not.
 */
function mergePieces(pieces: THREE.BufferGeometry[]): THREE.BufferGeometry {
	const indexed = pieces.every(piece => piece.index !== null);
	const merged = mergeGeometries(indexed ? pieces : pieces.map(piece => piece.index ? piece.toNonIndexed() : piece));
	return(plainGeometry(merged as THREE.BufferGeometry));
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
 *  - the lead, which sits in the hole at the front
 *
 * The parts that are cylinders or hexagonal bars are drawn as tubes with a
 * wall rather than as the solid bars that the outside renderer builds, so
 * that the pieces look hollow when the pencil is pulled apart. The lead and
 * the cap are left solid.  A part can say which it is in the data, with a
 * `solidity` of "hollow" or "solid", and that is what decides it.
 *
 * The `back` piece of the data is the hole that the plug of the pencil comes
 * through. The hole is left empty: nothing is drawn for the piece, so that
 * no lead appears to come out of the back of the pencil.
 *
 * The scene is then described as a list of pieces - each one a component with
 * its inner parts, or a run of components that are entirely internal, or the
 * lead - along with how far along the axis each piece sits when the pencil is
 * pulled apart. The viewer moves the pieces between the two positions.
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

		// The outside renderer cuts the hole that the lead comes through into
		// the first part on the outside of the pencil and the hole that the
		// plug comes through into the last one. Which parts those are has to
		// be worked out again here, because the outside renderer keeps that
		// to itself.
		let firstPart: Part = null;
		let lastPart: Part = null;
		for(const component of this.assemblyPencil.components) {
			if(component.isHidden || component.parts.length === 0) {
				continue;
			}
			if(firstPart === null) {
				firstPart = component.parts[0];
			}
			lastPart = component.parts[component.parts.length - 1];
		}
		const frontHole = this.endHole(this.assemblyPencil.front, "start");
		const backHole = this.endHole(this.assemblyPencil.back, "end");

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
				const outside = outsideObjects.slice(outsideIndex, outsideIndex + count);
				for(const object of outside) {
					if(object.userData.componentType !== component.type) {
						throw new Error(`The outside view of '${component.type}' is not what the assembly renderer expected - has the outside renderer changed?`);
					}
					objects.push(object);
				}
				outsideIndex += count;

				this.markJoins(component, outside);
				this.hollowOutside(component, outside, firstPart, lastPart, frontHole, backHole);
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

		// the lead comes out of the front of the pencil
		const lead = this.buildLead(this.assemblyPencil.front, units, usedNames, group, records);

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

		// The lead sits clear of the front of the first piece, where that
		// piece is once the pieces are pulled apart, so that it is not in the
		// way of a piece that is on its way in.
		if(lead) {
			lead.offset = units[0].box.min.x + units[0].offset - EXPLODED_GAP - lead.box.max.x;
		}

		// the lead goes into the front last of all
		const ordered: AssemblyUnit[] = [...units];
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
	 * The hole that the lead or the plug comes through.
	 *
	 * This is the hole that the outside renderer cuts into the end of the
	 * pencil: the `front` and `back` pieces describe the lead and the plug
	 * that come out of the ends of it, and their width is the diameter of the
	 * opening that they come through.
	 */
	private endHole(pieces: FrontBack[], end: "start" | "end"): HoleOption {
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
	 * Whether a part is drawn as a tube rather than as a solid bar.
	 *
	 * The data can say which it is, with a `solidity` of "hollow" or "solid" -
	 * which is the way to say that a part that would be a tube by the rule
	 * below is solid after all, or that a part of a component that is solid
	 * by that rule is hollow.  A part that says "hollow" but that cannot be
	 * drawn as a tube is left solid, because there is no way to put a bore in
	 * a cone or in an octagonal part.
	 */
	private isHollow(part: Part, component: Component): boolean {
		if(part.solidity === "solid") {
			return(false);
		}
		if(part.solidity === "hollow") {
			return(HOLLOW_SHAPES.has(part.shape));
		}
		return(HOLLOW_SHAPES.has(part.shape) && !SOLID_COMPONENTS.has(component.type));
	}

	/**
	 * The finishes that are applied to a part.
	 */
	private finishNames(part: Part): string[] {
		return(part.finish.split(",").map(finish => finish.trim()).filter(finish => finish.length > 0));
	}

	/**
	 * Draw the parts of a component that are on the outside of the pencil as
	 * tubes rather than as the solid bars that the outside renderer builds.
	 *
	 * The objects of the outside view come in the order that the parts come
	 * in, each one followed by the shell that carries its finish, so the
	 * parts that are to be drawn as tubes are picked out by walking them
	 * again in the same order.
	 */
	private hollowOutside(component: Component, objects: THREE.Object3D[], firstPart: Part, lastPart: Part,
												frontHole: HoleOption, backHole: HoleOption): void {
		let index = 0;

		for(const part of component.parts) {
			if(!OUTSIDE_SHAPES.has(part.shape)) {
				// nothing was drawn for a shape that is not known
				continue;
			}

			const mesh = objects[index] as THREE.Mesh;
			index++;

			const shell = this.finishNames(part).length > 0 ? objects[index++] as THREE.Mesh : null;

			if(!this.isHollow(part, component)) {
				continue;
			}

			let hole: HoleOption = null;
			if(part === firstPart) {
				hole = frontHole;
			} else if(part === lastPart) {
				hole = backHole;
			}

			const hexagonal = part.shape === "hexagonal";
			mesh.geometry = this.tubeGeometry(part.length, part.startHeight / 2, part.endHeight / 2, OUTER_RADIAL_SEGMENTS, hexagonal, hole);

			if(shell) {
				// the shell that the outside renderer builds has the ends of
				// the part closed, which would cover the ends of the tube
				shell.geometry = this.shellGeometry(part, hexagonal);
			}
		}
	}

	/**
	 * The geometry for a part that is drawn as a tube, in the coordinate space
	 * where the part starts at the origin and runs along the X axis.
	 *
	 * The wall of the tube is a share of the radius of the part, so that even
	 * the thinnest parts have a bore that can be seen into.
	 *
	 * A tube is open at both ends, apart from an end that the lead or the plug
	 * comes through. The outside renderer cuts a blind hole into the end of
	 * the pencil for those, and the tube keeps it: the hole goes through a
	 * wall as deep as the hole and opens into the bore behind it, so that the
	 * ends of the pencil look the same whether it is pulled apart or put
	 * together. A part that is not long enough for that wall has no bore
	 * behind it - the hole opens straight into the tube.
	 *
	 * `hole` is the hole that is cut into the part, when there is one.
	 */
	private tubeGeometry(length: number, startRadius: number, endRadius: number, segments: number,
												hexagonal: boolean, hole: HoleOption = null): THREE.BufferGeometry {
		const radiusAt = (x: number) => startRadius + (endRadius - startRadius) * (x / length);
		const boreAt = (x: number) => radiusAt(x) * (1 - HOLLOW_WALL);

		// the hole is only cut into the end of the part when there is room for it
		const bored = hole !== null && hole.radius > 0 && hole.radius < (hole.end === "start" ? startRadius : endRadius);
		const holeRadius = bored ? hole.radius : 0;
		const holeAtStart = bored && hole.end === "start";
		const holeAtEnd = bored && hole.end === "end";

		// The bore runs from one end of the part to the other, except that it
		// stops short of the wall that a hole goes through. It is never
		// narrower than the hole, so that a hole that is wider than the bore
		// is simply the end of it.
		const wall = length > BORE_DEPTH ? BORE_DEPTH : 0;
		const from = holeAtStart ? wall : 0;
		const to = holeAtEnd ? length - wall : length;
		const boreFrom = Math.max(boreAt(from), holeAtStart ? holeRadius : 0);
		const boreTo = Math.max(boreAt(to), holeAtEnd ? holeRadius : 0);

		const pieces: THREE.BufferGeometry[] = [];

		// the outside of the tube
		pieces.push(wallGeometry(length, startRadius, endRadius, segments, hexagonal));

		// the inside of it, which is seen from the inside
		if(to > from) {
			const inside = new THREE.CylinderGeometry(boreTo, boreFrom, to - from, segments, 1, true);
			inside.rotateZ(-Math.PI / 2);
			inside.translate((from + to) / 2, 0, 0);
			pieces.push(turnInsideOut(inside));
		}

		// the two ends of the tube
		pieces.push(endFaceGeometry(startRadius, holeAtStart ? holeRadius : boreFrom, segments, hexagonal, -1));

		const end = endFaceGeometry(endRadius, holeAtEnd ? holeRadius : boreTo, segments, hexagonal, 1);
		end.translate(length, 0, 0);
		pieces.push(end);

		// the hole at the start of the part, through the wall there
		if(holeAtStart && from > 0) {
			const holeWall = new THREE.CylinderGeometry(holeRadius, holeRadius, from, segments, 1, true);
			holeWall.rotateZ(-Math.PI / 2);
			holeWall.translate(from / 2, 0, 0);
			pieces.push(turnInsideOut(holeWall));

			const floor = discGeometry(holeRadius, segments, -1);
			floor.translate(from, 0, 0);
			pieces.push(floor);

			if(boreFrom > holeRadius) {
				const behind = annulusGeometry(boreFrom, holeRadius, segments, 1);
				behind.translate(from, 0, 0);
				pieces.push(behind);
			}
		}

		// the hole at the end of the part, through the wall there
		if(holeAtEnd && to < length) {
			const holeWall = new THREE.CylinderGeometry(holeRadius, holeRadius, length - to, segments, 1, true);
			holeWall.rotateZ(-Math.PI / 2);
			holeWall.translate((to + length) / 2, 0, 0);
			pieces.push(turnInsideOut(holeWall));

			const floor = discGeometry(holeRadius, segments, 1);
			floor.translate(to, 0, 0);
			pieces.push(floor);

			if(boreTo > holeRadius) {
				const behind = annulusGeometry(boreTo, holeRadius, segments, -1);
				behind.translate(to, 0, 0);
				pieces.push(behind);
			}
		}

		return(mergePieces(pieces));
	}

	/**
	 * The shell that carries the finish of a part that is drawn as a tube.
	 *
	 * It is the wall of the part, without its ends, sitting just proud of the
	 * surface of the part the way the shell that the outside renderer builds
	 * does.
	 */
	private shellGeometry(part: Part, hexagonal: boolean): THREE.BufferGeometry {
		const geometry = wallGeometry(part.length, part.startHeight / 2 + SHELL_OFFSET, part.endHeight / 2 + SHELL_OFFSET, OUTER_RADIAL_SEGMENTS, hexagonal);
		swapUV(geometry);
		return(plainGeometry(geometry));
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

		const geometry = this.internalGeometry(part, this.isHollow(part, component));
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
			joined: part.joined,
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
	 * A part that is hollow is drawn as a tube rather than as a solid bar.
	 *
	 * NOTE: a `shape_offset` on an inner part is not used. It slants the end
	 * of a part in the 2D drawing, which is not something that a cylinder can
	 * do, and only one inner part in the data has one.
	 */
	private internalGeometry(part: Part, hollow: boolean): THREE.BufferGeometry | null {
		const length = part.length;
		const startRadius = part.startHeight / 2;
		const endRadius = part.endHeight / 2;

		switch(part.shape) {
			case "cylinder":
			case "cone":
			case "cylindrical": {
				if(hollow) {
					return(this.tubeGeometry(length, startRadius, endRadius, INNER_RADIAL_SEGMENTS, false));
				}

				const geometry = new THREE.CylinderGeometry(endRadius, startRadius, length, INNER_RADIAL_SEGMENTS, 1, false);
				geometry.rotateZ(-Math.PI / 2);
				geometry.translate(length / 2, 0, 0);
				return(plainGeometry(geometry));
			}

			case "hexagonal": {
				if(hollow) {
					return(this.tubeGeometry(length, startRadius, endRadius, INNER_RADIAL_SEGMENTS, true));
				}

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
	 * Build the lead that goes into the front of the pencil.
	 *
	 * The width of the lead in the data is the real measurement - it is the
	 * size of the hole that the outside renderer cuts into the front of the
	 * pencil. The length is a placeholder that the data does not measure, so
	 * the lead is drawn as a solid rod half as long as the pencil, pushed in
	 * so that a little of it sticks out of the front.
	 *
	 * When the pencil is pulled apart the lead sits clear of the piece that
	 * it came out of.
	 */
	private buildLead(pieces: FrontBack[], units: AssemblyUnit[], usedNames: Set<string>,
											group: THREE.Group, records: ThreeMeshRecord[]): AssemblyUnit | null {
		const piece = pieces.length > 0 ? pieces[0] : null;
		if(!piece || !(piece.width > 0) || !(piece.length > 0) || units.length === 0) {
			return(null);
		}

		// the end of the pencil that the lead goes into - the furthest point
		// of the outside of the pencil at that end
		let opening: number = null;
		for(const unit of units) {
			for(const object of unit.objects) {
				if(object.userData.internal || object.userData.shape === "extra") {
					continue;
				}
				const box = new THREE.Box3().expandByObject(object);
				opening = opening === null ? box.min.x : Math.min(opening, box.min.x);
			}
			if(opening !== null) {
				break;
			}
		}

		if(opening === null) {
			return(null);
		}

		const radius = piece.width / 2;
		// the length of the lead is not measured in the data, so it is drawn
		// half as long as the pencil
		const length = this.assemblyPencil.totalLength / 2;

		// the lead is a solid rod, built along the axis from its own origin
		const rod = new THREE.CylinderGeometry(radius, radius, length, INNER_RADIAL_SEGMENTS, 1, false);
		rod.rotateZ(-Math.PI / 2);
		rod.translate(length / 2, 0, 0);

		const properties = materialProperties("lead");
		const colours = this.endPieceColours(piece);
		const material = new THREE.MeshStandardMaterial({
			color: new THREE.Color(colours[0] ?? "#ffffff"),
			metalness: properties.metalness,
			roughness: properties.roughness
		});

		const mesh = new THREE.Mesh(plainGeometry(rod), material);
		mesh.name = this.uniqueAssemblyName(usedNames, "lead");
		// the lead is placed with its outer end sticking out of the front of
		// the pencil and the rest of it running back into it
		mesh.position.x = opening - LEAD_STICK_OUT;
		mesh.userData = {
			componentType: "lead",
			shape: "cylinder",
			material: "lead",
			finish: "",
			// the lead sticks out of the front of the pencil, so it is drawn
			// when the pencil is put together as well as while it is being
			// put together
			internal: false
		};

		group.add(mesh);
		records.push({
			name: mesh.name,
			componentType: "lead",
			shape: "cylinder",
			material: "lead",
			finish: "",
			colours,
			meshNames: [mesh.name]
		});

		group.updateMatrixWorld(true);

		const box = new THREE.Box3().expandByObject(mesh);

		return({
			kind: "lead",
			name: "lead",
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
	 * Tell the outside objects of a component which side of them is joined.
	 *
	 * The data can say that a part is joined to the one before it or to the
	 * one after it, and the 2D drawing leaves the line at that join out.  The
	 * outside view is built by the outside renderer, so the join is marked on
	 * the objects that it built, in the same order as they were built.
	 */
	private markJoins(component: Component, outside: THREE.Object3D[]): void {
		let index = 0;

		for(const part of component.parts) {
			if(!OUTSIDE_SHAPES.has(part.shape)) {
				// nothing is drawn for a shape that is not known
				continue;
			}

			const object = outside[index++];
			if(part.joined) {
				object.userData.joined = part.joined;
			}

			if(this.finishNames(part).length > 0) {
				// the shell that carries the finish is a second object
				index++;
			}
		}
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

			if(this.finishNames(part).length > 0) {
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
	 * The colour that each variant of the pencil gives the lead.
	 *
	 * The fill of the front piece in the data is either a list of colours or
	 * a single colour written as a string. The model reads a string as though
	 * it were a list of one-character colours - "black" becomes the five
	 * colours b, l, a, c and k - so the fill is read here the way that it was
	 * written.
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
