import * as THREE from "three";
import {mergeGeometries} from "./BufferGeometryUtils.ts";

/**
 * A point in a 2D profile plane.
 *
 * For revolves the `x` is the axial position (along the pencil) and the `y` is
 * the radial distance from the axis. For extrusions the `x` is the axial
 * position and the `y` is the vertical offset.
 */
export interface ProfilePoint {
	x: number;
	y: number;
}

/**
 * Evaluate a quadratic bezier at `t`.
 */
export function quadraticBezier(p0: ProfilePoint, p1: ProfilePoint, control: ProfilePoint, t: number): ProfilePoint {
	const mt = 1 - t;
	return({
		x: mt * mt * p0.x + 2 * mt * t * control.x + t * t * p1.x,
		y: mt * mt * p0.y + 2 * mt * t * control.y + t * t * p1.y
	});
}

/**
 * Sample a quadratic bezier into a list of points.
 */
export function sampleQuadratic(p0: ProfilePoint, p1: ProfilePoint, control: ProfilePoint, segments: number): ProfilePoint[] {
	const points: ProfilePoint[] = [];
	for(let i = 0; i <= segments; i++) {
		points.push(quadraticBezier(p0, p1, control, i / segments));
	}
	return(points);
}

/**
 * Build the outline of a stroked path - the region covered by a stroke of the
 * given width centred on the path, with round caps.
 *
 * This is the 3D equivalent of the SVG `stroke-width` + `stroke-linecap="round"`
 * that the SVG renderer uses for the clip.
 */
export function strokeOutline(points: ProfilePoint[], width: number, capSegments: number = 8): ProfilePoint[] {
	const half = width / 2;
	const upper: ProfilePoint[] = [];
	const lower: ProfilePoint[] = [];

	for(let i = 0; i < points.length; i++) {
		const previous = points[Math.max(0, i - 1)];
		const next = points[Math.min(points.length - 1, i + 1)];

		let dx = next.x - previous.x;
		let dy = next.y - previous.y;
		const length = Math.hypot(dx, dy) || 1;
		dx /= length;
		dy /= length;

		// the normal is the tangent turned a quarter turn - this keeps the
		// "upper" side of the band consistent along the whole path
		const nx = -dy;
		const ny = dx;

		upper.push({x: points[i].x + nx * half, y: points[i].y + ny * half});
		lower.push({x: points[i].x - nx * half, y: points[i].y - ny * half});
	}

	const outline: ProfilePoint[] = upper.slice();

	// the round cap at the end of the path
	const endPoint = points[points.length - 1];
	const endUpper = upper[upper.length - 1];
	const endLower = lower[lower.length - 1];
	for(let i = 1; i < capSegments; i++) {
		const angle = (i / capSegments) * Math.PI;
		const cx = endUpper.x - (endUpper.x - endLower.x) / 2;
		const cy = endUpper.y - (endUpper.y - endLower.y) / 2;
		outline.push({
			x: cx + Math.cos(angle) * (endUpper.x - cx),
			y: cy + Math.sin(angle) * (endUpper.y - cy)
		});
	}
	outline.push(endLower);

	// the lower side, walked back towards the start
	for(let i = lower.length - 1; i >= 0; i--) {
		outline.push(lower[i]);
	}

	// the round cap at the start of the path
	const startPoint = points[0];
	const startUpper = upper[0];
	const startLower = lower[0];
	for(let i = 1; i < capSegments; i++) {
		const angle = Math.PI + (i / capSegments) * Math.PI;
		const cx = startUpper.x - (startUpper.x - startLower.x) / 2;
		const cy = startUpper.y - (startUpper.y - startLower.y) / 2;
		outline.push({
			x: cx + Math.cos(angle) * (startUpper.x - cx),
			y: cy + Math.sin(angle) * (startUpper.y - cy)
		});
	}

	return(outline);
}

/**
 * Copy a geometry into a plain buffer geometry.
 *
 * The geometries that three.js provides - `CylinderGeometry` and friends -
 * remember the parameters that they were built with and are saved out as
 * those parameters. Any transform that was applied to the vertices after the
 * geometry was made is then lost when the scene is written out and read back
 * in. Copying the vertices into a plain `BufferGeometry` keeps the geometry
 * exactly as it is.
 */
export function plainGeometry(source: THREE.BufferGeometry): THREE.BufferGeometry {
	const geometry = new THREE.BufferGeometry();

	for(const name of Object.keys(source.attributes)) {
		geometry.setAttribute(name, source.getAttribute(name));
	}

	if(source.index !== null) {
		geometry.setIndex(source.index);
	}

	geometry.groups = source.groups;
	return(geometry);
}

/**
 * A flat disc in the plane perpendicular to the axis of the pencil.
 *
 * `facing` is 1 for a disc that looks along the axis towards the back of the
 * pencil and -1 for one that looks towards the front.
 */
export function discGeometry(radius: number, segments: number, facing: number): THREE.BufferGeometry {
	const geometry = new THREE.CircleGeometry(radius, segments);
	geometry.rotateY(facing * Math.PI / 2);
	return(geometry);
}

/**
 * A flat ring in the plane perpendicular to the axis of the pencil - the face
 * of a part that has a hole in the middle of it.
 */
export function annulusGeometry(outerRadius: number, innerRadius: number, segments: number, facing: number): THREE.BufferGeometry {
	const geometry = new THREE.RingGeometry(innerRadius, outerRadius, segments);
	geometry.rotateY(facing * Math.PI / 2);
	return(geometry);
}

/**
 * The inside of a blind hole.
 *
 * The hole opens at zero and goes back into the part. The wall of the hole is
 * turned inwards so that it can be seen when looking into the hole, and there
 * is a floor at the far end of it.
 */
export function boreGeometry(radius: number, depth: number, segments: number): THREE.BufferGeometry {
	const wall = new THREE.CylinderGeometry(radius, radius, depth, segments, 1, true);
	wall.rotateZ(-Math.PI / 2);
	wall.translate(depth / 2, 0, 0);

	const normals = wall.getAttribute("normal");
	for(let i = 0; i < normals.count; i++) {
		normals.setXYZ(i, -normals.getX(i), -normals.getY(i), -normals.getZ(i));
	}
	normals.needsUpdate = true;

	const floor = discGeometry(radius, segments, -1);
	floor.translate(depth, 0, 0);

	return(mergeGeometries([wall, floor]) as THREE.BufferGeometry);
}

/**
 * Give every face of a geometry its own normal.
 *
 * A hexagonal or octagonal barrel has to be flat shaded. Three spreads the
 * normals of a cylinder around its circumference, which averages the ridges
 * between the faces away and leaves a hexagonal barrel looking like a round
 * one with six bumps in it.
 */
export function flatShade(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
	const flat = geometry.toNonIndexed();
	flat.computeVertexNormals();
	return(flat);
}

/**
 * Swap the U and V of the texture coordinates.
 *
 * A cylinder from three.js has the U running around the circumference and the
 * V running along its length. The finishes in the data are drawn the other way
 * around - along the length and then around the circumference - so the
 * coordinates are swapped to match.
 */
export function swapUV(geometry: THREE.BufferGeometry): void {
	const uv = geometry.getAttribute("uv");
	if(!uv) {
		return;
	}
	for(let i = 0; i < uv.count; i++) {
		const u = uv.getX(i);
		const v = uv.getY(i);
		uv.setXY(i, v, u);
	}
	uv.needsUpdate = true;
}

/**
 * Make sure the faces of a geometry point away from its own centre.
 *
 * The winding of the generated profiles depends on the order the points were
 * supplied in, and a profile that is wound the wrong way produces a solid
 * that renders inside out. This checks the result and flips the index buffer
 * when it is needed so that callers do not have to care about the winding.
 */
export function ensureOutwardNormals(geometry: THREE.BufferGeometry): void {
	const positions = geometry.getAttribute("position");
	if(!positions) {
		return;
	}

	geometry.computeVertexNormals();
	const normals = geometry.getAttribute("normal");

	let centreX = 0;
	let centreY = 0;
	let centreZ = 0;
	for(let i = 0; i < positions.count; i++) {
		centreX += positions.getX(i);
		centreY += positions.getY(i);
		centreZ += positions.getZ(i);
	}
	centreX /= positions.count;
	centreY /= positions.count;
	centreZ /= positions.count;

	let alignment = 0;
	for(let i = 0; i < positions.count; i++) {
		alignment += normals.getX(i) * (positions.getX(i) - centreX)
			+ normals.getY(i) * (positions.getY(i) - centreY)
			+ normals.getZ(i) * (positions.getZ(i) - centreZ);
	}

	if(alignment >= 0) {
		return;
	}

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
		const array = positions.array;
		for(let i = 0; i < positions.count; i += 3) {
			for(let axis = 0; axis < 3; axis++) {
				const first = (i * 3) + axis;
				const last = ((i + 2) * 3) + axis;
				const swap = array[first];
				array[first] = array[last];
				array[last] = swap;
			}
		}
		positions.needsUpdate = true;
	}

	geometry.computeVertexNormals();
}

/**
 * Revolve a profile around the pencil axis (the X axis).
 *
 * The profile is a list of points where `axial` is the distance along the
 * pencil and `radius` is the distance from the axis. A point with a radius of
 * zero sits on the axis and is collapsed into a single vertex.
 */
export function revolveProfile(profile: {axial: number, radius: number}[], radialSegments: number): THREE.BufferGeometry {
	const positions: number[] = [];
	const normals: number[] = [];
	const uvs: number[] = [];
	const indices: number[] = [];

	const ringStarts: number[] = [];
	const ringIsPole: boolean[] = [];

	for(const point of profile) {
		if(point.radius <= 1e-6) {
			// a point on the axis - a single shared vertex. The index of the
			// vertex is still needed, the ring is just made up of that one
			// vertex rather than a full circle of them.
			ringStarts.push(positions.length / 3);
			positions.push(point.axial, 0, 0);
			normals.push(0, 0, 0);
			uvs.push(0.5, 0);
			ringIsPole.push(true);
		} else {
			const start = positions.length / 3;
			for(let segment = 0; segment < radialSegments; segment++) {
				const theta = (segment / radialSegments) * Math.PI * 2;
				positions.push(point.axial, point.radius * Math.cos(theta), point.radius * Math.sin(theta));
				normals.push(0, 0, 0);
				uvs.push(segment / radialSegments, 0);
			}
			ringStarts.push(start);
			ringIsPole.push(false);
		}
	}

	for(let i = 0; i < profile.length - 1; i++) {
		const a = ringStarts[i];
		const b = ringStarts[i + 1];
		const aIsPole = ringIsPole[i];
		const bIsPole = ringIsPole[i + 1];

		if(aIsPole && bIsPole) {
			continue;
		}

		if(aIsPole) {
			// a triangle fan out from the point on the axis
			for(let segment = 0; segment < radialSegments; segment++) {
				const next = (segment + 1) % radialSegments;
				indices.push(a, b + segment, b + next);
			}
			continue;
		}

		if(bIsPole) {
			for(let segment = 0; segment < radialSegments; segment++) {
				const next = (segment + 1) % radialSegments;
				indices.push(a + segment, b, a + next);
			}
			continue;
		}

		for(let segment = 0; segment < radialSegments; segment++) {
			const next = (segment + 1) % radialSegments;
			indices.push(a + segment, b + next, a + next);
			indices.push(a + segment, b + segment, b + next);
		}
	}

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
	geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
	geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
	geometry.setIndex(indices);

	ensureOutwardNormals(geometry);
	return(geometry);
}

/**
 * Extrude a closed 2D profile along the pencil axis.
 *
 * The profile is given in the plane that contains the axis (x) and the vertical
 * axis (y). The `endOffset` callback returns how far the end of the extrusion
 * reaches for a given height - a constant gives a flat end, a height dependent
 * value gives the slanted end that the `cylinder-rectangle` shape describes.
 */
export function extrudeProfile(profile: ProfilePoint[], length: number, endOffset: (y: number) => number): THREE.BufferGeometry {
	const positions: number[] = [];
	const normals: number[] = [];
	const uvs: number[] = [];

	const count = profile.length;

	// the geometry is built without an index so that every face has its own
	// vertices - a shared vertex between the side of the solid and the end
	// face would average the two normals together and leave a mess of
	// shading artefacts across the end
	const pushVertex = (axial: number, y: number, z: number, u: number, v: number) => {
		positions.push(axial, y, z);
		normals.push(0, 0, 0);
		uvs.push(u, v);
	};

	const pushTriangle = (a: number[], b: number[], c: number[]) => {
		for(const vertex of [a, b, c]) {
			pushVertex(vertex[0], vertex[1], vertex[2], vertex[3], vertex[4]);
		}
	};

	// the side walls
	for(let i = 0; i < count; i++) {
		const next = (i + 1) % count;

		const a: number[] = [0, profile[i].y, profile[i].x, i / count, 0];
		const b: number[] = [0, profile[next].y, profile[next].x, (i + 1) / count, 0];
		const c: number[] = [endOffset(profile[next].y), profile[next].y, profile[next].x, (i + 1) / count, 1];
		const d: number[] = [endOffset(profile[i].y), profile[i].y, profile[i].x, i / count, 1];

		pushTriangle(a, b, c);
		pushTriangle(a, c, d);
	}

	// the centre of each of the end faces
	let centreY = 0;
	let centreX = 0;
	for(const point of profile) {
		centreY += point.y;
		centreX += point.x;
	}
	centreY /= count;
	centreX /= count;

	for(let i = 0; i < count; i++) {
		const next = (i + 1) % count;

		// the start face
		pushTriangle(
			[0, centreY, centreX, 0.5, 0.5],
			[0, profile[next].y, profile[next].x, 0, 0],
			[0, profile[i].y, profile[i].x, 1, 0]
		);

		// the end face
		pushTriangle(
			[endOffset(centreY), centreY, centreX, 0.5, 0.5],
			[endOffset(profile[i].y), profile[i].y, profile[i].x, 0, 1],
			[endOffset(profile[next].y), profile[next].y, profile[next].x, 1, 1]
		);
	}

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
	geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
	geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));

	ensureOutwardNormals(geometry);
	return(geometry);
}

/**
 * Turn a closed profile into a THREE shape that can be extruded.
 */
export function shapeFromProfile(profile: ProfilePoint[]): THREE.Shape {
	const shape = new THREE.Shape();
	shape.moveTo(profile[0].x, profile[0].y);
	for(let i = 1; i < profile.length; i++) {
		shape.lineTo(profile[i].x, profile[i].y);
	}
	shape.closePath();
	return(shape);
}
