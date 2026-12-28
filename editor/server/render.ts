import {ObjectMapper} from "json-object-mapper";

import {Pencil} from "../../scripts/model/Pencil.ts";
import {SVGPencilRenderer} from "../../scripts/renderer/svg/pencil/SVGPencilRenderer.ts";
import {SVGPencil45Renderer} from "../../scripts/renderer/svg/pencil/SVGPencil45Renderer.ts";
import {SVGPencilAllRenderer} from "../../scripts/renderer/svg/pencil/SVGPencilAllRenderer.ts";
import {SVGTechnicalRenderer} from "../../scripts/renderer/svg/technical/SVGTechnicalRenderer.ts";
import {SVGTechnicalGroupedRenderer} from "../../scripts/renderer/svg/technical/SVGTechnicalGroupedRenderer.ts";
import {SVGTechnicalComponentRenderer} from "../../scripts/renderer/svg/technical/SVGTechnicalComponentRenderer.ts";
import {SVGTechnicalExplodedRenderer} from "../../scripts/renderer/svg/technical/SVGTechnicalExplodedRenderer.ts";
import {ThreePencilRenderer} from "../../scripts/renderer/three/ThreePencilRenderer.ts";

/**
 * The renderers write their finish loading chatter to the console on every
 * render. This silences it for the duration of a render.
 */
function withSilencedConsole<T>(action: () => T): T {
	const originalLog = console.log;
	const originalError = console.error;
	console.log = () => {};
	console.error = () => {};
	try {
		return(action());
	} finally {
		console.log = originalLog;
		console.error = originalError;
	}
}

export interface RenderResult {
	svg: string;
	/** The colour variants that the pencil has - for the colour picker */
	colours: string[];
}

/**
 * Build the data model for a pencil document.
 *
 * Throws when the document does not satisfy the data model.
 */
export function buildPencil(json: any): Pencil {
	const pencil: Pencil = ObjectMapper.deserialize(Pencil, json);
	pencil.postConstruct(pencil.getColours(), pencil.colourMap);
	return(pencil);
}

/**
 * Render a pencil document with one of the project's own renderers.
 *
 * @param brand the brand folder - used to pick up the custom finishes
 * @param json the pencil document
 * @param rendererId the renderer to use
 * @param colourIndex the colour variant index, -1 for no colour variant
 */
export function renderPencil(brand: string, json: any, rendererId: string, colourIndex: number): RenderResult {
	const pencil: Pencil = buildPencil(json);

	const result: RenderResult = withSilencedConsole(() => {
		switch(rendererId) {
			case "pencil":
				return({
					svg: new SVGPencilRenderer(pencil, brand).render(colourIndex),
					colours: pencil.getColours()
				});
			case "pencil-45":
				return({
					svg: new SVGPencil45Renderer(pencil, brand).render(colourIndex),
					colours: pencil.getColours()
				});
			case "pencil-all":
				return({
					svg: new SVGPencilAllRenderer(pencil, brand).render(colourIndex),
					colours: pencil.getColours()
				});
			case "technical":
				return({
					svg: new SVGTechnicalRenderer(pencil, brand).render(colourIndex),
					colours: pencil.getColours()
				});
			case "technical-grouped":
				return({
					svg: new SVGTechnicalGroupedRenderer(pencil, brand).render(colourIndex),
					colours: pencil.getColours()
				});
			case "technical-components":
				return({
					svg: new SVGTechnicalComponentRenderer(pencil, brand).render(colourIndex),
					colours: pencil.getColours()
				});
			case "technical-exploded":
				return({
					svg: new SVGTechnicalExplodedRenderer(pencil, brand).render(colourIndex),
					colours: pencil.getColours()
				});
			case "3d": {
				const three = new ThreePencilRenderer(pencil, brand).render(colourIndex);
				return({
					svg: null,
					colours: pencil.getColours(),
					scene: {
						scene: three.scene,
						records: three.records,
						finishes: three.finishes
					}
				});
			}
			default:
				return({
					svg: new SVGPencilRenderer(pencil, brand).render(colourIndex),
					colours: pencil.getColours()
				});
		}
	});

	return(result);
}

/**
 * A short summary of a pencil document, used for the file tree.
 */
export function summarisePencil(json: any): {
	modelName: string;
	modelNumber: string;
	leadSize: number | null;
	colours: string[];
	componentCount: number;
} {
	return({
		modelName: typeof json?.model_name === "string" ? json.model_name : "",
		modelNumber: typeof json?.model_number === "string" ? json.model_number : "",
		leadSize: typeof json?.lead_size === "number" ? json.lead_size : null,
		colours: Array.isArray(json?.colours) ? json.colours.filter((c: any) => typeof c === "string") : [],
		componentCount: Array.isArray(json?.components) ? json.components.length : 0
	});
}
