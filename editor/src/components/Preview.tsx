import {useMemo} from "react";

import type {Meta, RenderResult} from "../types.ts";
import {ThreePreview} from "./ThreePreview.tsx";

export function Preview({render, meta, renderer, onRendererChange, colours, colourIndex, onColourChange, error}: {
	render: RenderResult | null;
	meta: Meta | null;
	renderer: string;
	onRendererChange: (renderer: string) => void;
	colours: string[];
	colourIndex: number;
	onColourChange: (index: number) => void;
	error: string | null;
}) {
	// the SVG is loaded through an image so that nothing in it can ever run -
	// an image is a safe, inert context for SVG
	const source = useMemo(() => {
		if(!render?.svg) {
			return(null);
		}
		return(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(render.svg)}`);
	}, [render]);

	return(
		<div className="preview">
			<div className="preview-controls">
				<label className="preview-control">
					<span>view</span>
					<select
						className="input"
						value={renderer}
						onChange={event => onRendererChange(event.target.value)}
					>
						{(meta?.renderers ?? []).map(renderer => (
							<option key={renderer.id} value={renderer.id}>{renderer.label}</option>
						))}
					</select>
				</label>

				<label className="preview-control">
					<span>colour</span>
					<select
						className="input"
						value={colourIndex}
						onChange={event => onColourChange(Number(event.target.value))}
					>
						<option value={-1}>No variant</option>
						{colours.map((colour, index) => (
							<option key={colour} value={index}>{colour}</option>
						))}
					</select>
				</label>
			</div>

			<div className="preview-canvas">
				{error ? (
					<div className="preview-error">
						<strong>Preview unavailable</strong>
						<pre>{error}</pre>
					</div>
				) : render?.scene ? (
					<ThreePreview scene={render.scene} colourIndex={colourIndex} />
				) : source ? (
					<img className="preview-image" src={source} alt="pencil preview" />
				) : (
					<div className="preview-empty">No preview</div>
				)}
			</div>
		</div>
	);
}
