/**
 * The browser side of the 3D renderer.
 *
 * The renderer itself - the part that turns the pencil data into a three.js
 * scene - runs on the server, in `ThreePencilRenderer.ts`. This module takes
 * the scene that it produces and puts it on the screen: it sets up the camera,
 * the lights and the grid, works out the colour of every part for a colour
 * variant, and draws the finishes.
 *
 * It is plain JavaScript rather than TypeScript so that the same code can be
 * used by the editor, where it is bundled, and by the pages that the
 * generator writes out, where it is not.
 */

import * as THREE from "three";
import {OrbitControls} from "./OrbitControls.js";
import {RoomEnvironment} from "./RoomEnvironment.js";

/**
 * How many pixels to the millimetre the finishes are drawn at.
 */
const PX_PER_MM = 8;

/**
 * The views that the camera can be put into.
 */
export const THREE_VIEWS = {
	side: "side",
	"three-quarter": "three-quarter",
	front: "front",
	tail: "tail"
};

export class ThreeViewer {
	/**
	 * @param {HTMLCanvasElement} canvas the canvas to draw on
	 * @param {{finishes: Object, background?: string}} options the finishes that the pencils use, by name
	 */
	constructor(canvas, options) {
		this.canvas = canvas;
		this.options = options;
		this.finishes = options.finishes ?? {};

		this.renderer = new THREE.WebGLRenderer({canvas, antialias: true});
		this.renderer.setPixelRatio(window.devicePixelRatio);
		this.renderer.outputColorSpace = THREE.SRGBColorSpace;
		this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
		this.renderer.toneMappingExposure = 1.0;

		this.scene = new THREE.Scene();
		this.scene.background = new THREE.Color(options.background ?? "#12141a");

		// a metal surface has no diffuse colour - without an environment to
		// reflect it renders as flat black, so the scene needs one
		const pmrem = new THREE.PMREMGenerator(this.renderer);
		this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
		this.scene.environmentIntensity = 0.7;

		this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 5000);
		this.camera.position.set(40, 40, 160);

		this.controls = new OrbitControls(this.camera, this.renderer.domElement);
		this.controls.enableDamping = true;
		this.controls.dampingFactor = 0.08;

		this.addLights();
		this.addGrid();
		this.addEdges();

		this.pencilGroup = null;
		this.records = [];
		this.colours = [];
		this.variant = -1;

		this.animate = this.animate.bind(this);
		this.frame = requestAnimationFrame(this.animate);

		this.resize();
		this.resizeObserver = new ResizeObserver(() => this.resize());
		this.resizeObserver.observe(canvas);
	}

	/**
	 * The lights.
	 *
	 * The key light comes straight down over the pencil. It has no component
	 * along the length of the pencil, so it is perpendicular to the ridge that
	 * runs along the top of a hexagonal barrel. That puts the two upper faces
	 * of the barrel in the light and the faces either side of them in the
	 * shade, so the ridge reads as a hard edge rather than a soft one.
	 *
	 * The fill comes from the side the camera is usually on, so that the faces
	 * that the key light misses are not black, and the rim comes from behind to
	 * pick out the silhouette.
	 */
	addLights() {
		this.scene.add(new THREE.HemisphereLight(0xdfe7f3, 0x2a2f3a, 1.1));

		const key = new THREE.DirectionalLight(0xffffff, 2.4);
		key.position.set(0, 170, 0);
		this.scene.add(key);

		const fill = new THREE.DirectionalLight(0xa8c4ff, 0.55);
		fill.position.set(40, -50, 150);
		this.scene.add(fill);

		const rim = new THREE.DirectionalLight(0xffffff, 1.1);
		rim.position.set(0, 50, -170);
		this.scene.add(rim);
	}

	/**
	 * The reference grid.
	 *
	 * A grid helper is built in the XZ plane, so it is turned a quarter turn to
	 * stand it up in the XY plane at z = 0. That puts it in the same plane as
	 * the 2D technical cross section - it is face on in the side view, where
	 * the pencil covers it, and edge on in the top view. The cells are 10mm,
	 * which makes the dimensions of the pencil readable straight off the grid.
	 */
	addGrid() {
		this.grid = new THREE.GridHelper(400, 40, 0x39404f, 0x232833);
		this.grid.rotation.x = -Math.PI / 2;
		this.scene.add(this.grid);
	}

	/**
	 * The outlines of the parts.
	 *
	 * The lines are generated from the same geometry as the mesh, so they sit
	 * exactly on the surface - without drawing them over the top they fight
	 * with the faces and vanish.
	 */
	addEdges() {
		this.edgeMaterial = new THREE.LineBasicMaterial({color: 0xff2d6f});
		this.edgeMaterial.depthTest = false;

		this.edgeGroup = new THREE.Group();
		this.edgeGroup.visible = false;
		this.scene.add(this.edgeGroup);
	}

	/**
	 * Put the ground grid under the pencil.
	 *
	 * The pencil does not start at the origin - it runs along the X axis from
	 * wherever its first component starts - so the grid has to be moved to
	 * match whenever a different pencil is loaded.
	 *
	 * Horizontally the grid is centred on the pencil, and vertically it sits at
	 * zero - the height of the axis of the pencil. That puts the grid through
	 * the middle of the barrel, which lines it up with the centre line of the
	 * pencil and makes it a useful reference for checking that the two sides of
	 * a part are the same.
	 */
	centreGrid() {
		if(!this.pencilGroup) {
			return;
		}

		const box = new THREE.Box3().setFromObject(this.pencilGroup);
		const centre = box.getCenter(new THREE.Vector3());
		this.grid.position.x = centre.x;
		this.grid.position.z = centre.z;
		this.grid.position.y = 0;
	}

	/**
	 * Load a pencil.
	 *
	 * @param {{scene: Object, records: Array, colours: Array}} payload the scene from the renderer
	 */
	async loadPencil(payload) {
		const loader = new THREE.ObjectLoader();
		const group = loader.parse(payload.scene);

		if(this.pencilGroup) {
			this.scene.remove(this.pencilGroup);
		}
		this.edgeGroup.clear();

		this.pencilGroup = group;
		this.records = payload.records ?? [];
		this.colours = payload.colours ?? [];
		this.scene.add(group);

		// the finishes - the pattern is rasterised into a canvas, so this has to
		// be waited for before the pencil is drawn
		await this.applyFinishes(false);

		// the edges of the parts
		group.traverse(object => {
			if(!object.isMesh) {
				return;
			}
			if(object.userData.shape === "finish-shell") {
				return;
			}

			// a mesh can be inside a group - the clip is, in a group that
			// carries the offset of the component that it belongs to - and
			// that offset is not in the position of the mesh itself. The edges
			// are added to the scene rather than to the pencil, so the world
			// position is the one that has to be used.
			const edges = new THREE.LineSegments(new THREE.EdgesGeometry(object.geometry, 25), this.edgeMaterial);
			edges.position.copy(object.getWorldPosition(new THREE.Vector3()));
			edges.quaternion.copy(object.getWorldQuaternion(new THREE.Quaternion()));
			edges.renderOrder = 20;
			this.edgeGroup.add(edges);
		});

		this.centreGrid();
		this.recolourMeshes(this.variant);
	}

	/**
	 * The finish shells of the pencil, with the pattern and the marking of
	 * each of them.
	 */
	finishShells() {
		const shells = [];

		this.pencilGroup.traverse(object => {
			if(!object.isMesh) {
				return;
			}
			if(object.userData.shape !== "finish-shell") {
				return;
			}

			const finishName = object.userData.finish;

			// A part can have more than one finish - "knurled,indicator" for
			// instance. The finishes are held on their own, so the list has to
			// be split and the first one that has a pattern is the one that
			// covers the surface.
			const pattern = finishName
				.split(",")
				.map(name => name.trim())
				.map(name => this.finishes[name])
				.find(candidate => candidate);

			const decoration = object.userData.decoration;

			if(!pattern && !decoration) {
				// there is nothing to draw on the part
				object.visible = false;
				return;
			}

			shells.push({object, pattern, decoration});
		});

		return(shells);
	}

	/**
	 * Draw the finishes of the pencil.
	 *
	 * @param {boolean} onlyColoured only draw the finishes whose marking uses
	 *                          the colour of the part - the others do not
	 *                          change with the colour variant
	 */
	async applyFinishes(onlyColoured) {
		const work = [];

		for(const shell of this.finishShells()) {
			if(onlyColoured && !this.hasColouredMarking(shell.decoration)) {
				continue;
			}

			work.push(this.applyFinish(shell.object, shell.pattern, shell.object.userData.finishPart, shell.decoration));
		}

		await Promise.all(work);
	}

	/**
	 * Does the marking use the colour of the part?
	 *
	 * The marking is written out with the placeholders for the colours left in
	 * it, so it has to be drawn again when the colour variant changes.
	 */
	hasColouredMarking(decoration) {
		if(!decoration) {
			return(false);
		}

		return(decoration.includes("{background}") || decoration.includes("{colour}"));
	}

	/**
	 * The colours that the marking of a finish uses, for the colour variant
	 * that is being shown.
	 *
	 * @param {Object} userData the user data of the finish shell
	 * @param {number} index the variant, or -1 for no variant
	 * @returns {{background: string, colour: string}|null} null when the
	 *          marking does not use the colour of the part at all
	 */
	decorationColours(userData, index) {
		const colours = userData.decorationColours ?? [];
		if(colours.length === 0) {
			return(null);
		}

		if(index < 0 || index >= colours.length) {
			// no variant, or one that is not there - the parts are white
			return({background: "#ffffff", colour: "#ffffff"});
		}

		return(colours[index]);
	}

	/**
	 * Put the colours of the marking into the markup.
	 */
	fillInColours(decoration, colours) {
		if(!colours) {
			return(decoration);
		}

		return(decoration
			.replace(/\{background\}/g, colours.background)
			.replace(/\{colour\}/g, colours.colour));
	}

	/**
	 * The colour of every part for a colour variant.
	 *
	 * @param {number} index the variant, or -1 for no variant
	 */
	recolourMeshes(index) {
		const byMesh = new Map();
		for(const record of this.records) {
			for(const meshName of record.meshNames ?? []) {
				byMesh.set(meshName, record);
			}
		}

		this.pencilGroup.traverse(object => {
			if(!object.isMesh) {
				return;
			}
			if(object.userData.shape === "finish-shell") {
				return;
			}

			const record = byMesh.get(object.name);
			if(!record) {
				return;
			}

			if(index === -1) {
				object.material.color.set("#ffffff");
				return;
			}

			const colour = (record.colours ?? [])[index];
			if(colour) {
				object.material.color.set(colour);
			}
		});
	}

	/**
	 * Show a colour variant.
	 *
	 * The marking of a finish is drawn with the colour of the part, so it has
	 * to be drawn again for the variant that is being shown.
	 *
	 * @param {number} index the variant, or -1 for no variant
	 */
	async setColour(index) {
		this.variant = index;

		if(!this.pencilGroup) {
			return;
		}

		this.recolourMeshes(index);
		await this.applyFinishes(true);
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

		const box = new THREE.Box3().setFromObject(this.pencilGroup);
		const centre = box.getCenter(new THREE.Vector3());
		const size = box.getSize(new THREE.Vector3());
		const radius = box.getBoundingSphere(new THREE.Sphere()).radius;

		this.controls.target.copy(centre);

		// the bounding sphere has to fit in whichever direction is the tighter
		const verticalHalf = (this.camera.fov * Math.PI / 180) / 2;
		const horizontalHalf = Math.atan(Math.tan(verticalHalf) * this.camera.aspect);
		const limiting = Math.min(verticalHalf, horizontalHalf);
		const distance = (radius / Math.sin(limiting)) * 1.1;

		if(view === THREE_VIEWS.front) {
			this.camera.position.set(centre.x - distance, centre.y, centre.z);
		} else if(view === THREE_VIEWS.tail) {
			this.camera.position.set(centre.x + distance, centre.y, centre.z);
		} else if(view === THREE_VIEWS["three-quarter"]) {
			this.camera.position.set(centre.x - distance * 0.55, centre.y + distance * 0.42, centre.z + distance * 0.72);
		} else {
			this.camera.position.set(centre.x, centre.y, centre.z + distance);
		}

		this.camera.lookAt(centre);
		this.camera.updateMatrixWorld(true);
		this.controls.update();
	}

	setEdges(on) {
		this.edgeGroup.visible = on;
	}

	setGrid(on) {
		this.grid.visible = on;
	}

	resize() {
		const width = this.canvas.clientWidth || 1;
		const height = this.canvas.clientHeight || 1;

		this.renderer.setSize(width, height, false);
		this.camera.aspect = width / height;
		this.camera.updateProjectionMatrix();
	}

	animate() {
		this.frame = requestAnimationFrame(this.animate);
		this.controls.update();
		this.renderer.render(this.scene, this.camera);
	}

	dispose() {
		cancelAnimationFrame(this.frame);
		this.resizeObserver.disconnect();
		this.controls.dispose();
		this.renderer.dispose();
	}

	/**
	 * Rasterise some SVG into a canvas.
	 *
	 * The SVG is written in SVG units, five to the millimetre, and the canvas
	 * is a different size again, so the viewBox is used to scale it.
	 */
	async rasteriseSvg(content, unitWidth, unitHeight, pixelWidth, pixelHeight) {
		const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pixelWidth}" height="${pixelHeight}" viewBox="0 0 ${unitWidth} ${unitHeight}">${content}</svg>`;

		const image = new Image();
		image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
		await image.decode();

		const canvas = document.createElement("canvas");
		canvas.width = pixelWidth;
		canvas.height = pixelHeight;
		canvas.getContext("2d").drawImage(image, 0, 0, pixelWidth, pixelHeight);
		return(canvas);
	}

	/**
	 * Rasterise an SVG pattern into a canvas of one tile.
	 */
	async rasterisePattern(pattern, unitWidth, unitHeight, pixelSize) {
		const definitions = pattern.pattern.join("");
		const content = `<defs>${definitions}</defs><rect x="0" y="0" width="${unitWidth}" height="${unitHeight}" fill="url(#${pattern.name})"/>`;
		return(this.rasteriseSvg(content, unitWidth, unitHeight, pixelSize, pixelSize));
	}

	/**
	 * Work out the size of the tile for a pattern.
	 *
	 * A pattern that uses `userSpaceOnUse` is a fixed size tile that repeats.
	 * A pattern that uses `objectBoundingBox` is drawn once across the whole
	 * of the part that it is applied to.
	 */
	patternTile(pattern, part) {
		const units = pattern.patternUnits || "userSpaceOnUse";
		if(units === "objectBoundingBox") {
			return({
				width: Math.round(part.length * 5),
				height: Math.round(part.height * 5)
			});
		}
		return({
			width: Math.round(pattern.width),
			height: Math.round(pattern.height)
		});
	}

	/**
	 * Draw the marking of a finish onto the surface of a part.
	 *
	 * The marking is written in the cross section of the part - zero is the
	 * start of the part along its length and zero is the axis of the pencil.
	 * It is rasterised in that space and then wrapped around the barrel, so
	 * that a label ends up sitting on the top of the barrel the way a printed
	 * one does.
	 */
	async drawDecoration(context, decoration, part, lengthPx, circumferencePx) {
		const heightPx = Math.max(4, Math.round(part.height * PX_PER_MM));

		const unitWidth = Math.round(part.length * 5);
		const unitHeight = Math.round(part.height * 5);

		const decorationCanvas = await this.rasteriseSvg(
			`<g transform="translate(0, ${unitHeight / 2})">${decoration}</g>`,
			unitWidth, unitHeight, lengthPx, heightPx);

		// The cross section is wrapped onto the front half of the barrel - the
		// top of the barrel is three quarters of the way around the texture
		// and the axis of the pencil is the front of it. The bottom half of
		// the cross section wraps round to the bottom of the barrel, so it is
		// drawn twice.
		const quarter = Math.round(circumferencePx * 0.25);
		const half = Math.round(heightPx / 2);

		context.drawImage(decorationCanvas, 0, 0, lengthPx, half, 0, Math.round(circumferencePx * 0.75), lengthPx, quarter);
		context.drawImage(decorationCanvas, 0, half, lengthPx, heightPx - half, 0, 0, lengthPx, quarter);
	}

	/**
	 * Build the texture for the finish of a part.
	 *
	 * The texture is the size of the whole surface of the part, with the
	 * pattern that covers it repeated over it and the marking drawn on top.
	 */
	async applyFinish(mesh, pattern, part, decoration) {
		const lengthPx = Math.max(4, Math.round(part.length * PX_PER_MM));
		const circumferencePx = Math.max(4, Math.round(Math.PI * part.height * PX_PER_MM));

		const canvas = document.createElement("canvas");
		canvas.width = lengthPx;
		canvas.height = circumferencePx;
		const context = canvas.getContext("2d");

		if(pattern && pattern.pattern && pattern.pattern.length > 0) {
			const tile = this.patternTile(pattern, part);
			const tileSize = Math.max(2, Math.round(tile.width / 5 * PX_PER_MM));
			const tileCanvas = await this.rasterisePattern(pattern, tile.width, tile.height, tileSize);

			context.fillStyle = context.createPattern(tileCanvas, "repeat");
			context.fillRect(0, 0, lengthPx, circumferencePx);
		}

		if(decoration) {
			// the marking is drawn with the colour of the part, so the colours
			// have to be filled in for the variant that is being shown
			const colours = this.decorationColours(mesh.userData, this.variant);
			const markup = this.fillInColours(decoration, colours);
			await this.drawDecoration(context, markup, part, lengthPx, circumferencePx);
		}

		const texture = new THREE.CanvasTexture(canvas);
		texture.colorSpace = THREE.SRGBColorSpace;
		texture.wrapS = THREE.RepeatWrapping;
		texture.wrapT = THREE.RepeatWrapping;

		const normalCanvas = this.normalMapFromCanvas(canvas, 6);
		const normal = new THREE.CanvasTexture(normalCanvas);
		normal.colorSpace = THREE.NoColorSpace;
		normal.wrapS = texture.wrapS;
		normal.wrapT = texture.wrapT;

		// the texture that was there before is thrown away, or the textures of
		// the colour variants pile up
		if(mesh.material.map) {
			mesh.material.map.dispose();
		}
		if(mesh.material.normalMap) {
			mesh.material.normalMap.dispose();
		}

		// the texture carries the colours of the pattern and of the marking, so
		// the material itself is left white
		mesh.material.map = texture;
		mesh.material.normalMap = normal;
		mesh.material.normalScale = new THREE.Vector2(0.6, 0.6);
		mesh.material.color.set("#ffffff");
		mesh.material.alphaTest = 0.5;
		mesh.material.needsUpdate = true;
	}

	/**
	 * Turn the coverage of a finish into a normal map, so that the pattern
	 * has some relief rather than just being a flat sticker.
	 */
	normalMapFromCanvas(source, strength) {
		const width = source.width;
		const height = source.height;
		const input = source.getContext("2d").getImageData(0, 0, width, height);

		const output = document.createElement("canvas");
		output.width = width;
		output.height = height;
		const outputContext = output.getContext("2d");
		const outputData = outputContext.createImageData(width, height);

		const alphaAt = (x, y) => {
			const wrappedX = (x + width) % width;
			const wrappedY = (y + height) % height;
			return(input.data[(wrappedY * width + wrappedX) * 4 + 3] / 255);
		};

		for(let y = 0; y < height; y++) {
			for(let x = 0; x < width; x++) {
				const dx = (alphaAt(x - 1, y) - alphaAt(x + 1, y)) * strength;
				const dy = (alphaAt(x, y - 1) - alphaAt(x, y + 1)) * strength;
				const length = Math.sqrt(dx * dx + dy * dy + 1);

				const index = (y * width + x) * 4;
				outputData.data[index] = (dx / length * 0.5 + 0.5) * 255;
				outputData.data[index + 1] = (dy / length * 0.5 + 0.5) * 255;
				outputData.data[index + 2] = (1 / length * 0.5 + 0.5) * 255;
				outputData.data[index + 3] = 255;
			}
		}

		outputContext.putImageData(outputData, 0, 0);
		return(output);
	}
}
