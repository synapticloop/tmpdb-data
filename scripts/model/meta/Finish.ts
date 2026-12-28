import {JsonProperty} from "json-object-mapper";
import "reflect-metadata";

import {Part} from "../Part.ts";
import {DecorationPrimitive, DecorationValues, SVG_UNITS_PER_MM} from "../../utils/finish-decoration.ts";

export class Finish {
	@JsonProperty({ name: "name", required: true })
	name: string; // The display name of the pattern
	@JsonProperty({ name: "description", required: true })
	description: string; // The display description for the pattern
	@JsonProperty({ name: "pattern", required: false })
	pattern: string[] = []; // The SVG pattern definition
	@JsonProperty({ name: "decoration", required: false })
	decoration: DecorationPrimitive[] = []; // The marking that is drawn on the part
	@JsonProperty({ name: "in_built", required: false })
	inBuilt: boolean = false;
	@JsonProperty({ name: "ignored", required: false })
	ignored: boolean = false;
}

/**
 * The values that the placeholders in a decoration are resolved with.
 *
 * The lengths are in SVG units, the same as the drawing that the SVG renderer
 * produces, and the coordinates are relative to the part - zero is the start
 * of the part along its length and zero is the axis of the pencil.
 */
export function decorationValues(part: Part, colourIndex: number): DecorationValues {
	const startHeight = part.startHeight * SVG_UNITS_PER_MM;
	const endHeight = part.endHeight * SVG_UNITS_PER_MM;

	return({
		length: part.length * SVG_UNITS_PER_MM,
		startHeight,
		endHeight,
		minHeight: Math.min(startHeight, endHeight),
		internalOffset: part.internalOffset * SVG_UNITS_PER_MM,
		background: part.getBackgroundOpacityColour(colourIndex).colour,
		colour: part.getOpacityColour(colourIndex).colour
	});
}
