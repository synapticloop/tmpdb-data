import * as THREE from "three";

/**
 * The browser side of the 3D renderer.
 *
 * The implementation is in `three-viewer.js`, which is plain JavaScript so
 * that it can also be used by the pages that the generator writes out.
 */
export interface ThreeFinishPayload {
	name: string;
	pattern: string[];
	patternUnits: string;
	width: number;
	height: number;
}

export interface ThreeMeshRecord {
	name: string;
	componentType: string;
	shape: string;
	material: string;
	finish: string;
	colours: string[];
	meshNames: string[];
}

export interface ThreePencilPayload {
	scene: unknown;
	records: ThreeMeshRecord[];
	colours: string[];
}

export interface ThreeViewerOptions {
	/** the finishes that the pencils use, by name */
	finishes: {[name: string]: ThreeFinishPayload};
	background?: string;
}

export declare const THREE_VIEWS: {
	side: string;
	"three-quarter": string;
	front: string;
	tail: string;
};

export declare class ThreeViewer {
	constructor(canvas: HTMLCanvasElement, options: ThreeViewerOptions);

	readonly canvas: HTMLCanvasElement;
	readonly scene: THREE.Scene;
	readonly camera: THREE.PerspectiveCamera;
	readonly renderer: THREE.WebGLRenderer;

	loadPencil(payload: ThreePencilPayload): Promise<void>;
	setColour(index: number): Promise<void>;
	setView(view: string): void;
	setEdges(on: boolean): void;
	setGrid(on: boolean): void;
	resize(): void;
	dispose(): void;
}
