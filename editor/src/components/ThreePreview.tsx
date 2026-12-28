import {useEffect, useRef, useState} from "react";

import {ThreeViewer} from "../../../scripts/renderer/three/three-viewer.js";

/**
 * The 3D preview.
 *
 * The viewer is set up once and the scene is loaded into it whenever it
 * changes, so that the camera keeps its position while the pencil is being
 * edited.
 */
export function ThreePreview({scene}: {scene: {scene: unknown, records: unknown[], finishes: unknown}}) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const viewerRef = useRef<ThreeViewer | null>(null);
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
		if(ready && viewerRef.current) {
			viewerRef.current.loadPencil(scene as never);
			viewerRef.current.setView("three-quarter");
		}
	}, [ready, scene]);

	return(<canvas ref={canvasRef} className="preview-canvas-3d" />);
}
