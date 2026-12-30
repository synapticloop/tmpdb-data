/**
 * The browser side of the assembly renderer.
 *
 * The renderer itself - the part that turns the pencil data into a scene that
 * can be pulled apart - runs on the server, in `ThreeAssemblyRenderer.ts`.
 * This module takes the scene that it produces and puts it together on the
 * screen: the pieces of the pencil are spread out along the axis and are
 * slid back into place one after another, with the camera following them.
 *
 * The pieces can be laid out in a line along the pencil, or staggered to
 * either side of it - along the page, or standing up - so that they slide in
 * to the centre line and then come along the pencil to their places.
 *
 * It builds on the viewer of the outside renderer (`three-viewer.js`), which
 * sets up the camera, the lights and the finishes, and which is not changed
 * by any of this.
 */

import * as THREE from "three";
import {OrbitControls} from "../three/OrbitControls.js";
import {ThreeViewer, THREE_VIEWS} from "../three/three-viewer.js";

/**
 * How much of the travel of one piece overlaps the travel of the next one.
 *
 * At 0 the pieces go on one at a time, at 1 they all move at once.
 */
const OVERLAP = 0.35;

/**
 * How long the camera takes to settle on a new frame, in seconds.
 */
const GLIDE = 0.35;

/**
 * How much room is kept ahead of the piece that is being put on, in
 * millimetres, so that the next piece has somewhere to come in from.
 */
const LOOKAHEAD = 40;

/**
 * The closest that the camera follows the assembly, in millimetres.
 */
const MIN_WIDTH = 60;

/**
 * How long the pencil takes to be pulled apart before it is put back
 * together, in seconds.
 */
const REWIND = 1.2;

/**
 * The share of the assembly over which the camera moves from the whole
 * pencil, pulled apart, to the part that is being put together, when the
 * pieces are in a line along the pencil.
 */
const PUSH_IN = 0.25;

/**
 * How much room is left around the pencil when the camera frames it.
 */
const VIEW_MARGIN = 1.15;

/**
 * How far to the side of the pencil a piece sits when it is pulled apart, in
 * millimetres, when the pieces are staggered.
 */
const STAGGER = 30;

/**
 * How the travel of a piece is shared out when the pieces are staggered to
 * the side of the pencil: a piece slides in to the centre line over the
 * first part of its travel and then covers the distance along the pencil
 * over the rest. The two overlap a little, so that the path is a curve
 * rather than a corner.
 */
const ACROSS_SHARE = 0.55;
const ALONG_START = 0.45;

/**
 * How much room the outline leaves beyond the pencil at each end of it, in
 * millimetres.
 */
const OUTLINE_END = 5;

/**
 * How much room the outline leaves beyond the pieces to either side of the
 * axis of the pencil, in millimetres.
 */
const OUTLINE_SIDE = 5;

/**
 * The colour of the outline - a good deal darker than the background of the
 * picture, so that it reads as a line and not as a shadow.
 */
const OUTLINE_COLOUR = 0x6e695b;

/**
 * The ways that the pencil can be laid out.
 *
 * "inline" has the pieces in a line along the pencil, "horizontal" has them
 * staggered above and below it along the page, and "upright" has them
 * staggered to either side of it with the pencil standing on its tail.
 *
 * The pencil itself does not move between them - the camera is held the other
 * way up when the pencil stands up on the screen, so the light on it is the
 * same in all of them. `stagger` is how far to the side of the pencil the
 * pieces sit when it is pulled apart, and `acrossShare` and `alongStart`
 * share out the travel of a piece between the distance to the side of the
 * pencil and the distance along it.
 */
const LAYOUTS = {
	inline: {up: new THREE.Vector3(0, 1, 0), stagger: 0, acrossShare: 1, alongStart: 0},
	horizontal: {up: new THREE.Vector3(0, 1, 0), stagger: STAGGER, acrossShare: ACROSS_SHARE, alongStart: ALONG_START},
	upright: {up: new THREE.Vector3(-1, 0, 0), stagger: STAGGER, acrossShare: ACROSS_SHARE, alongStart: ALONG_START}
};

/**
 * The way that the camera looks at the pencil in each view, in each layout -
 * from the point that it looks at towards the camera.
 *
 * The side and three-quarter views are the same in all of them, because the
 * pencil does not move between them. A camera cannot look straight along the
 * way that it is held up, so when the pencil is standing up the front and
 * tail views are a little off the axis of it instead.
 */
const ALONG_THE_PAGE = {
	side: new THREE.Vector3(0, 0, 1),
	"three-quarter": new THREE.Vector3(-0.55, 0.42, 0.72),
	front: new THREE.Vector3(-1, 0, 0),
	tail: new THREE.Vector3(1, 0, 0)
};

const VIEW_DIRECTIONS = {
	inline: ALONG_THE_PAGE,
	horizontal: ALONG_THE_PAGE,
	upright: {
		side: new THREE.Vector3(0, 0, 1),
		"three-quarter": new THREE.Vector3(-0.55, 0.42, 0.72),
		front: new THREE.Vector3(-0.96, 0.17, 0.22),
		tail: new THREE.Vector3(0.96, 0.17, 0.22)
	}
};

function easeInOutCubic(t) {
	return(t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
}

function smoothstep(from, to, value) {
	const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
	return(t * t * (3 - 2 * t));
}

/**
 * The edges of a mesh, without the line at a join.
 *
 * The data can say that a part is joined to the one before it or to the one
 * after it, and the 2D drawing leaves the line at that join out.  The edges
 * of the mesh are built as they usually are, and the segments that lie in
 * the plane of the join are dropped from them.
 *
 * The plane of a join is the start or the end of the part, which is where
 * the box of the geometry is at its smallest or at its largest.  A segment
 * is only dropped when both of its ends are in that plane, so the line that
 * runs along the part stays.
 *
 * @param {THREE.BufferGeometry} geometry the geometry of the part
 * @param {string} joined "left", "right" or "both" - the side of the part that is joined
 */
function joinedEdges(geometry, joined) {
	const edges = new THREE.EdgesGeometry(geometry, 25);
	if(!joined) {
		return(edges);
	}

	const joinsStart = joined === "left" || joined === "both";
	const joinsEnd = joined === "right" || joined === "both";
	if(!joinsStart && !joinsEnd) {
		return(edges);
	}

	geometry.computeBoundingBox();
	const box = geometry.boundingBox;

	const positions = edges.getAttribute("position").array;
	const kept = [];
	for(let at = 0; at < positions.length; at += 6) {
		const x1 = positions[at];
		const x2 = positions[at + 3];

		const inStart = joinsStart && Math.abs(x1 - box.min.x) < 1e-6 && Math.abs(x2 - box.min.x) < 1e-6;
		const inEnd = joinsEnd && Math.abs(x1 - box.max.x) < 1e-6 && Math.abs(x2 - box.max.x) < 1e-6;

		if(!inStart && !inEnd) {
			kept.push(positions[at], positions[at + 1], positions[at + 2], positions[at + 3], positions[at + 4], positions[at + 5]);
		}
	}

	const filtered = new THREE.BufferGeometry();
	filtered.setAttribute("position", new THREE.Float32BufferAttribute(kept, 3));
	return(filtered);
}

export class AssemblyViewer extends ThreeViewer {
	/**
	 * @param {HTMLCanvasElement} canvas the canvas to draw on
	 * @param {{finishes: Object, background?: string, insetLeft?: number}} options the finishes that the pencils use, by name, and how much of the left of the picture a panel covers, in pixels
	 */
	constructor(canvas, options) {
		super(canvas, options);

		/** How much of the left of the picture is covered by a panel, in pixels */
		this.inset = options.insetLeft ?? 0;

		/** The pieces of the pencil, in the order that they are put together */
		this.pieces = [];
		/** The meshes of the parts that are inside the pencil */
		this.innerMeshes = [];
		/** The outlines of the parts, which hang off the mesh that each one belongs to */
		this.edgeLines = [];

		/** How far along the assembly is - 0 is pulled apart, 1 is put together */
		this.progress = 1;
		this.playing = false;
		/** What is left to play - a list of {to, duration} */
		this.queue = [];
		/** What the camera frames - "action" is the part being put together, "all" is the whole pencil */
		this.frameMode = "action";

		/** Whether the camera follows the assembly when it is asked to */
		this.followEnabled = true;
		/** Whether the camera is following the assembly right now */
		this.follow = false;
		/** Whether the camera is still framing what it was last asked to frame */
		this.framed = false;

		/** Called with the progress and whether it is playing, whenever either of them changes */
		this.onAssembly = null;

		/** How the pencil is laid out - "horizontal", "upright" or "inline" */
		this.layout = "horizontal";
		/** The view that the camera was last put into */
		this.view = THREE_VIEWS["three-quarter"];

		/** The box around the pencil as it stands right now */
		this.currentBox = new THREE.Box3();
		/** The box that the camera is framing - it glides towards the pencil */
		this.viewFrame = new THREE.Box3();
		this.lastTime = performance.now();

		// the camera is held the way that the layout holds it, and the
		// controls are made again around that
		this.camera.up.copy(LAYOUTS[this.layout].up);
		this.setUpControls();

		// the picture is fitted to the canvas by the constructor of the viewer
		// that this builds on, before there is an inset to fit it to
		this.resize();
	}

	/**
	 * The reference that the assembly viewer draws.
	 *
	 * The outside viewer draws a grid. This one draws the outline of a
	 * rectangle on the x and z axes and of one on the x and y axes, both of
	 * them through the axis of the pencil - which is a quieter background
	 * than a grid and still gives the eye something to measure the pieces
	 * against. The outline is drawn in `setUpOutline`, which is called
	 * whenever the pencil moves, so that it grows and shrinks with it.
	 */
	addGrid() {
		// two rectangles of four edges each, each edge drawn from one corner
		// to the next; the corners are written afresh every time that the
		// outline is drawn
		const positions = new THREE.Float32BufferAttribute(new Float32Array(2 * 4 * 2 * 3), 3);
		this.outline = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({color: OUTLINE_COLOUR}));
		this.outline.geometry.setAttribute("position", positions);
		// the corners move all the time, so the outline is never left out of
		// the picture on the strength of where it was before
		this.outline.frustumCulled = false;
		this.scene.add(this.outline);
	}

	/**
	 * Make the controls for the camera.
	 *
	 * The controls are built around the way that the camera is held up, so
	 * they have to be made again whenever that changes.
	 */
	setUpControls() {
		this.controls.dispose();

		this.controls = new OrbitControls(this.camera, this.renderer.domElement);
		this.controls.enableDamping = true;
		this.controls.dampingFactor = 0.08;

		// the camera stops following as soon as it is taken hold of
		this.controls.addEventListener("start", () => {
			this.follow = false;
			this.framed = false;
		});
	}

	/**
	 * The number of pieces that the pencil is put together from.
	 */
	get pieceCount() {
		return(this.pieces.length);
	}

	/**
	 * How much of the left of the picture is covered by a panel, in pixels -
	 * never more than three quarters of the width of the picture, so that
	 * there is always some of it left to look at.
	 */
	viewInset() {
		return(Math.min(this.inset ?? 0, (this.canvas.clientWidth || 1) * 0.75));
	}

	/**
	 * Fit the picture to the canvas.
	 *
	 * The centre of the picture is moved to the middle of the part of it that
	 * the panel leaves free, so that the pencil is not drawn underneath it.
	 * A narrower picture sees less of the pencil from the same place, so the
	 * camera is moved as well, to keep what it was framing in the picture.
	 */
	resize() {
		super.resize();

		const width = this.canvas.clientWidth || 1;
		const height = this.canvas.clientHeight || 1;
		const inset = this.viewInset();

		if(inset > 0) {
			// the same picture, looked at through a window that is half the
			// inset to the left of where it would otherwise be - which puts
			// the middle of the picture half the inset to the right
			this.camera.setViewOffset(width, height, -inset / 2, 0, width, height);
		} else {
			this.camera.clearViewOffset();
		}

		if(this.framed) {
			this.placeCamera(this.viewFrame, this.viewDirection());
		}
	}

	/**
	 * Load a pencil.
	 *
	 * The pencil is put together when it is loaded, and the camera frames it.
	 *
	 * @param {{scene: Object, records: Array, colours: Array}} payload the scene from the renderer
	 */
	async loadPencil(payload) {
		await super.loadPencil(payload);

		this.stop();
		this.setUpEdges();
		this.applyLayout();

		this.setAssembly(1, false);
	}

	/**
	 * Lay the pencil out along the page or standing up, with the pieces
	 * staggered to either side of it or in a line along it.
	 *
	 * @param {string} name "horizontal", "upright" or "inline"
	 */
	setLayout(name) {
		if(!LAYOUTS[name] || name === this.layout) {
			return;
		}

		this.layout = name;
		if(this.pencilGroup) {
			this.applyLayout();
		}
	}

	/**
	 * Turn the pencil into the layout that is being used and work out where
	 * everything is in it.
	 */
	applyLayout() {
		const layout = LAYOUTS[this.layout];

		// every piece goes back to where it belongs before the pieces are
		// worked out again
		for(const piece of this.pieces) {
			for(const [index, object] of piece.objects.entries()) {
				object.position.copy(piece.home[index]);
			}
		}

		if(!this.camera.up.equals(layout.up)) {
			this.camera.up.copy(layout.up);
			this.setUpControls();
		}

		this.setUpPieces();
		this.setAssembly(this.progress, false);
		this.setView(this.view);
	}

	/**
	 * Put the pencil together, or pull it apart.
	 *
	 * @param {number} progress 0 is pulled apart, 1 is put together
	 * @param {boolean} follow whether the camera should follow - it does by default
	 */
	setAssembly(progress, follow = this.followEnabled) {
		this.progress = Math.min(1, Math.max(0, progress));

		const count = this.pieces.length;
		if(count > 0) {
			// each piece starts a little before the one before it has finished
			const duration = 1 / (1 + (count - 1) * (1 - OVERLAP));
			const step = duration * (1 - OVERLAP);
			const layout = LAYOUTS[this.layout];

			for(const piece of this.pieces) {
				piece.local = Math.min(1, Math.max(0, (this.progress - piece.order * step) / duration));

				// how much of the distance to the side of the pencil, and of
				// the distance along it, the piece has left to go
				piece.across = 1 - easeInOutCubic(Math.min(1, piece.local / layout.acrossShare));
				piece.along = 1 - easeInOutCubic(Math.min(1, Math.max(0, (piece.local - layout.alongStart) / (1 - layout.alongStart))));

				for(const [index, object] of piece.objects.entries()) {
					object.position.x = piece.home[index].x + piece.offset * piece.along;
					object.position.y = piece.home[index].y + piece.side * layout.stagger * piece.across;
				}
			}

			// The parts that are inside the pencil are only drawn while it is
			// being put together. Once it is, they are inside it, and the
			// pencil is the outside view.
			const inner = this.progress < 1;
			for(const mesh of this.innerMeshes) {
				mesh.visible = inner;
			}

			this.currentBox = this.wholeBox();
		}

		// the outline follows the pencil, so that it is only ever a little
		// larger than the pencil is at the moment
		this.setUpOutline();

		if(follow) {
			this.follow = true;
		}

		if(this.onAssembly) {
			this.onAssembly(this.progress, this.playing);
		}
	}

	/**
	 * Play the assembly.
	 *
	 * Putting a pencil together that is already together starts by pulling it
	 * apart, and the other way around.
	 *
	 * @param {number} to 1 to put the pencil together, 0 to pull it apart
	 */
	play(to) {
		if(this.pieces.length === 0) {
			return;
		}

		const queue = [];
		// where the last leg starts from, which is the far end when the
		// pencil has to be taken the other way first
		let from = this.progress;
		if(to === 1 && this.progress >= 1) {
			queue.push({to: 0, duration: REWIND});
			from = 0;
		}
		if(to === 0 && this.progress <= 0) {
			queue.push({to: 1, duration: REWIND});
			from = 1;
		}
		queue.push({to, duration: Math.max(0.05, this.duration() * Math.abs(to - from))});

		this.queue = queue;
		this.playing = true;
		this.frameMode = to === 1 ? "action" : "all";
		this.follow = this.followEnabled;

		if(this.onAssembly) {
			this.onAssembly(this.progress, this.playing);
		}
	}

	/**
	 * Stop wherever the assembly has got to.
	 */
	stop() {
		this.queue = [];
		if(this.playing) {
			this.playing = false;
			if(this.onAssembly) {
				this.onAssembly(this.progress, this.playing);
			}
		}
	}

	/**
	 * Whether the camera follows the assembly.
	 */
	setFollow(on) {
		this.followEnabled = on;
		if(!on) {
			this.follow = false;
		}
	}

	/**
	 * Show the outlines of the parts.
	 *
	 * The outlines hang off the mesh that each one belongs to, so that they
	 * move with it.
	 */
	setEdges(on) {
		super.setEdges(on);
		for(const line of this.edgeLines) {
			line.visible = on;
		}
	}

	/**
	 * Put the camera into one of the standard views.
	 *
	 * @param {string} view one of the keys of THREE_VIEWS
	 */
	setView(view) {
		if(!this.pencilGroup) {
			return;
		}

		this.view = view;
		const directions = VIEW_DIRECTIONS[this.layout];
		const direction = (directions[view] ?? directions[THREE_VIEWS.side]).clone().normalize();

		const box = this.targetFrame();
		this.viewFrame.copy(box);
		this.placeCamera(box, direction);
		this.framed = true;

		this.camera.updateMatrixWorld(true);
		this.controls.update();
	}

	/**
	 * The outline is drawn around the pencil as it stands, in
	 * `setUpOutline`, so there is nothing to centre when a pencil is loaded.
	 */
	centreGrid() {
	}

	/**
	 * The next frame of the animation.
	 */
	animate() {
		const now = performance.now();
		const elapsed = Math.min(0.1, (now - this.lastTime) / 1000);
		this.lastTime = now;

		this.step(elapsed);

		super.animate();
	}

	/**
	 * Move the assembly and the camera on by a slice of time.
	 */
	step(elapsed) {
		if(this.playing && this.queue.length > 0) {
			const segment = this.queue[0];
			const direction = Math.sign(segment.to - this.progress);
			const next = this.progress + direction * elapsed / segment.duration;

			if(direction === 0 || (direction > 0 && next >= segment.to) || (direction < 0 && next <= segment.to)) {
				this.queue.shift();
				if(this.queue.length === 0) {
					this.playing = false;
				}
				this.setAssembly(segment.to);
			} else {
				this.setAssembly(next);
			}
		}

		if(this.follow && this.pieces.length > 0) {
			this.glideCamera(elapsed);
		}
	}

	/**
	 * How long the whole assembly takes, in seconds.
	 */
	duration() {
		return(Math.min(14, Math.max(5, 2.5 + 0.75 * this.pieces.length)));
	}

	/**
	 * Which side of the pencil a piece is pulled out to when the pieces are
	 * staggered.
	 *
	 * The first piece stays where it is, and the lead stays in line with the
	 * pencil, so that it goes into the front of it rather than through the
	 * walls. The rest take it in turns to go to one side and to the other.
	 */
	sideOf(piece) {
		if(piece.order === 0 || piece.kind === "lead") {
			return(0);
		}
		return(piece.order % 2 === 1 ? 1 : -1);
	}

	/**
	 * Work out which objects belong to which piece of the pencil.
	 *
	 * The renderer tags every object with the piece that it moves with, and
	 * writes the list of the pieces into the scene.
	 */
	setUpPieces() {
		this.pieces = [];
		this.innerMeshes = [];

		const assembly = this.pencilGroup.userData.assembly;
		if(!assembly || !Array.isArray(assembly.pieces)) {
			return;
		}

		const byOrder = new Map();
		for(const object of this.pencilGroup.children) {
			const order = object.userData.piece;
			if(typeof order !== "number") {
				continue;
			}
			if(!byOrder.has(order)) {
				byOrder.set(order, []);
			}
			byOrder.get(order).push(object);
		}

		this.pencilGroup.updateMatrixWorld(true);

		for(const piece of assembly.pieces) {
			const objects = byOrder.get(piece.order) ?? [];
			if(objects.length === 0) {
				continue;
			}

			const box = new THREE.Box3();
			for(const object of objects) {
				box.expandByObject(object);
			}

			this.pieces.push({
				order: this.pieces.length,
				name: piece.name,
				kind: piece.kind,
				offset: piece.offset,
				side: this.sideOf(piece),
				objects,
				// where each object sits when the pencil is put together
				home: objects.map(object => object.position.clone()),
				box,
				// how much of the distance along the pencil, and of the
				// distance to the side of it, the piece has left to go
				along: 0,
				across: 0,
				// how far through its own travel the piece is
				local: 1
			});
		}

		this.pencilGroup.traverse(object => {
			if(object.isMesh && object.userData.internal) {
				this.innerMeshes.push(object);
			}
		});
	}

	/**
	 * Hang the outline of every part off the mesh that it belongs to.
	 *
	 * The viewer of the outside renderer puts the outlines into the scene at
	 * the place that the mesh is, which is right for a pencil that does not
	 * move. A piece that moves takes its outline with it.
	 *
	 * The line at a join is left out, the same way that the 2D drawing
	 * leaves it out.
	 */
	setUpEdges() {
		for(const line of this.edgeGroup.children.slice()) {
			line.geometry.dispose();
		}
		this.edgeGroup.clear();
		this.edgeLines = [];

		this.pencilGroup.traverse(object => {
			if(!object.isMesh || object.userData.shape === "finish-shell") {
				return;
			}

			const edges = new THREE.LineSegments(joinedEdges(object.geometry, object.userData.joined), this.edgeMaterial);
			edges.renderOrder = 20;
			edges.visible = this.edgeGroup.visible;
			object.add(edges);
			this.edgeLines.push(edges);
		});
	}

	/**
	 * Show the outline that the pencil is drawn against.
	 */
	setOutline(on) {
		this.outline.visible = on;
	}

	/**
	 * Draw the outline around the pencil as it stands right now, so that it
	 * is only a little larger than the pencil and grows as the pencil is
	 * pulled apart and shrinks as it is put together.
	 *
	 * The rectangle on the x and z axes and the one on the x and y axes are
	 * as long as the pencil is at the moment, with a little room at each end,
	 * and as wide as the pieces reach to either side of the axis, with a
	 * little room to spare.
	 */
	setUpOutline() {
		let box = this.currentBox;
		if(this.pieces.length === 0) {
			box = this.pencilGroup ? new THREE.Box3().setFromObject(this.pencilGroup) : new THREE.Box3();
		}

		const attribute = this.outline.geometry.getAttribute("position");
		const positions = attribute.array;
		positions.fill(0);

		if(!box.isEmpty()) {
			const from = box.min.x - OUTLINE_END;
			const to = box.max.x + OUTLINE_END;
			const below = box.min.y - OUTLINE_SIDE;
			const above = box.max.y + OUTLINE_SIDE;
			const near = box.min.z - OUTLINE_SIDE;
			const far = box.max.z + OUTLINE_SIDE;

			// every corner is named once and each edge is drawn from one
			// corner to the next
			const rectangles = [
				// the rectangle on the x and z axes
				[[from, 0, near], [to, 0, near], [to, 0, far], [from, 0, far]],
				// the rectangle on the x and y axes
				[[from, below, 0], [to, below, 0], [to, above, 0], [from, above, 0]]
			];

			let at = 0;
			for(const rectangle of rectangles) {
				for(let corner = 0; corner < rectangle.length; corner++) {
					for(const point of [rectangle[corner], rectangle[(corner + 1) % rectangle.length]]) {
						positions[at++] = point[0];
						positions[at++] = point[1];
						positions[at++] = point[2];
					}
				}
			}
		}

		attribute.needsUpdate = true;
	}

	/**
	 * The box around a piece that is part of the way through its travel.
	 *
	 * `along` and `across` are how much of the distance along the pencil and
	 * of the distance to the side of it the piece has left to go.
	 */
	shifted(piece, along = piece.along, across = piece.across) {
		const stagger = LAYOUTS[this.layout].stagger;

		return(piece.box.clone().translate(new THREE.Vector3(piece.offset * along, piece.side * stagger * across, 0)));
	}

	/**
	 * The box around the whole pencil as it stands right now.
	 */
	wholeBox() {
		const box = new THREE.Box3();
		for(const piece of this.pieces) {
			box.union(this.shifted(piece));
		}
		return(box);
	}

	/**
	 * The box around the part of the pencil that is being put together - the
	 * pieces that have started to move, wherever they are, and any piece that
	 * is waiting within reach of where it goes.
	 *
	 * In a line along the pencil, a piece that is on its way in is only
	 * framed as far as the room that is kept ahead of it. It arrives from
	 * outside the picture, and the camera moves steadily along the pencil,
	 * instead of out to where each piece started from and back again with
	 * every one of them.
	 *
	 * When the pieces are staggered, a piece slides in to the centre line
	 * before it comes along the pencil, and it has to be in the picture while
	 * it does that, so a piece that is on its way in is framed wherever it
	 * is. The pieces that have not set off are framed where they wait, as far
	 * as the one that goes on after the next - and that one only comes into
	 * the picture once the piece that is on its way in has reached the centre
	 * line and has started to come along. The camera is still while a piece
	 * slides in, then, and only moves while one is coming along.
	 */
	actionBox() {
		const box = new THREE.Box3();
		const staggered = LAYOUTS[this.layout].stagger > 0;

		// the pieces that have not set off, in the order that they go on, and
		// the piece that set off last
		const toCome = [];
		let coming = null;
		if(staggered) {
			for(const piece of this.pieces) {
				if(piece.order === 0) {
					continue;
				}
				if(piece.local <= 0) {
					toCome.push(piece);
				} else {
					coming = piece;
				}
			}
		}

		// nothing has set off yet, so the first two are framed; after that the
		// second one waits until the piece that is on its way in has started
		// to come along the pencil
		const framed = new Set(toCome.slice(0, coming === null || coming.local >= ALONG_START ? 2 : 1));

		for(const piece of this.pieces) {
			const current = this.shifted(piece);
			const home = piece.box;

			const waiting = piece.order !== 0 && piece.local <= 0;
			if(waiting && !framed.has(piece) && (current.min.x > home.min.x + LOOKAHEAD || current.max.x < home.max.x - LOOKAHEAD)) {
				continue;
			}

			if(staggered) {
				box.union(current);
				continue;
			}

			// a piece that is on its way in is only framed as far as the room
			// that is kept ahead of it along the pencil
			box.expandByPoint(new THREE.Vector3(Math.max(current.min.x, home.min.x - LOOKAHEAD), current.min.y, current.min.z));
			box.expandByPoint(new THREE.Vector3(Math.min(current.max.x, home.max.x + LOOKAHEAD), current.max.y, current.max.z));
		}

		box.max.x = Math.max(box.max.x, box.min.x + MIN_WIDTH);
		return(box);
	}

	/**
	 * The box that the camera should be framing.
	 *
	 * While the pencil is being put together the camera follows the pieces
	 * that are moving. In a line along the pencil it starts on the whole
	 * pencil pulled apart and moves in on the action over the first part of
	 * the assembly. When the pieces are staggered it goes straight to the
	 * action, so that it has come to rest before the first piece sets off.
	 * While the pencil is being pulled apart it frames all of it, so that
	 * nothing leaves the picture.
	 */
	targetFrame() {
		if(this.pieces.length === 0) {
			// a pencil with nothing to pull apart is framed as it stands
			return(this.pencilGroup ? new THREE.Box3().setFromObject(this.pencilGroup) : this.currentBox);
		}

		if(this.frameMode === "all") {
			return(this.currentBox);
		}

		const action = this.actionBox();
		if(LAYOUTS[this.layout].stagger > 0) {
			return(action);
		}

		const weight = smoothstep(0, PUSH_IN, this.progress);
		const box = this.currentBox.clone();
		box.min.lerp(action.min, weight);
		box.max.lerp(action.max, weight);
		return(box);
	}

	/**
	 * Move the camera towards the box that it should be framing.
	 */
	glideCamera(elapsed) {
		const target = this.targetFrame();

		if(this.viewFrame.isEmpty()) {
			this.viewFrame.copy(target);
		}

		const amount = 1 - Math.exp(-elapsed / GLIDE);
		this.viewFrame.min.lerp(target.min, amount);
		this.viewFrame.max.lerp(target.max, amount);

		this.placeCamera(this.viewFrame, this.viewDirection());
		this.framed = true;
	}

	/**
	 * The way that the camera is looking - from the point it is looking at
	 * towards the camera.
	 */
	viewDirection() {
		const direction = this.camera.position.clone().sub(this.controls.target);
		if(direction.lengthSq() < 1e-9) {
			direction.copy(VIEW_DIRECTIONS[this.layout][THREE_VIEWS["three-quarter"]]);
		}
		return(direction.normalize());
	}

	/**
	 * Put the camera where it can see the whole of a box.
	 */
	placeCamera(box, direction) {
		if(box.isEmpty()) {
			// there is nothing to look at
			return;
		}

		const centre = box.getCenter(new THREE.Vector3());
		const distance = this.frameDistance(box, direction);

		this.controls.target.copy(centre);
		this.camera.position.copy(centre).addScaledVector(direction, distance);
		this.camera.lookAt(centre);
	}

	/**
	 * How far from a box the camera has to be to see all of it.
	 *
	 * The box is measured across the view rather than as a ball around it, so
	 * that a pencil - which is long and thin - fills the picture instead of
	 * being lost in the middle of it.
	 */
	frameDistance(box, direction) {
		const size = box.getSize(new THREE.Vector3());

		const forward = direction.clone().negate();
		// the camera is held the way that the layout holds it, which is what
		// stands the pencil up
		const up = Math.abs(forward.dot(this.camera.up)) > 0.999 ? new THREE.Vector3(0, 0, -1) : this.camera.up;
		const right = new THREE.Vector3().crossVectors(forward, up).normalize();
		const above = new THREE.Vector3().crossVectors(right, forward).normalize();

		const halfWidth = (Math.abs(right.x) * size.x + Math.abs(right.y) * size.y + Math.abs(right.z) * size.z) / 2;
		const halfHeight = (Math.abs(above.x) * size.x + Math.abs(above.y) * size.y + Math.abs(above.z) * size.z) / 2;
		const halfDepth = (Math.abs(forward.x) * size.x + Math.abs(forward.y) * size.y + Math.abs(forward.z) * size.z) / 2;

		// the panel covers the left of the picture, so the pencil has to fit
		// into the part of it that is left
		const height = this.canvas.clientHeight || 1;
		const aspect = Math.max(0.1, ((this.canvas.clientWidth || 1) - this.viewInset()) / height);

		const verticalHalf = (this.camera.fov * Math.PI / 180) / 2;
		const horizontalHalf = Math.atan(Math.tan(verticalHalf) * aspect);

		return(Math.max(halfWidth / Math.tan(horizontalHalf), halfHeight / Math.tan(verticalHalf)) * VIEW_MARGIN + halfDepth);
	}
}
