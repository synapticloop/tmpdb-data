import {useEffect, useRef, useState} from "react";

import {ThreeViewer} from "../../../scripts/renderer/three/three-viewer.js";

/**
 * The 3D preview.
 *
 * The viewer is set up once and the scene is loaded into it whenever it
 * changes, so that the camera keeps its position while the pencil is being
 * edited.
 */
export function ThreePreview({scene, colourIndex}: {
	scene: {scene: unknown, records: unknown[], finishes: unknown};
	colourIndex: number;
}) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const viewerRef = useRef<ThreeViewer | null>(null);
	const loadRef = useRef<Promise<unknown>>(Promise.resolve());
	const [ready, setReady] = useState(false);

	useEffect(() => {
		const canvas = canvasRef.current;
		if(!canvas) {
			return;
		}

		const viewer = new ThreeViewer(canvas, {finishes: scene.finishes as never});
		viewerRef.current = viewer;
		setReady(true);

		return(() => {
			viewer.dispose();
			viewerRef.current = null;
		});
	}, []);

	useEffect(() => {
		const viewer = viewerRef.current;
		if(!ready || !viewer) {
			return;
		}

		loadRef.current = viewer.loadPencil(scene as never).then(() => {
			viewer.setView("three-quarter");
		});
	}, [ready, scene]);

	useEffect(() => {
		const viewer = viewerRef.current;
		if(!ready || !viewer) {
			return;
		}

		// the colour is applied once the pencil has been loaded, so that the
		// two do not draw over each other
		loadRef.current.then(() => viewer.setColour(colourIndex));
	}, [ready, colourIndex]);

	return(<canvas ref={canvasRef} className="preview-canvas-3d" />);
}
