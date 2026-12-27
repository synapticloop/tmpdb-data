import {ObjectMapper} from "json-object-mapper";

import {Pencil} from "../../scripts/model/Pencil.ts";
import {
	ACCURACY_LEVELS,
	SHAPE_DIMENSION_COUNTS
} from "./vocabulary.ts";

export interface ValidationIssue {
	path: string;
	message: string;
}

export interface ValidationResult {
	ok: boolean;
	errors: ValidationIssue[];
	warnings: ValidationIssue[];
}

const HEX_COLOUR = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

/**
 * The standard CSS colour names.
 *
 * A colour in the data does not have to be in the colour map - it can be any
 * colour name that the renderer can pass straight through to SVG.
 */
const CSS_COLOUR_NAMES = new Set<string>((
	"aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue " +
	"blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk " +
	"crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki " +
	"darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen " +
	"darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue " +
	"dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite " +
	"gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki " +
	"lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan " +
	"lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen " +
	"lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen " +
	"magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen " +
	"mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream " +
	"mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid " +
	"palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum " +
	"powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown " +
	"seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen " +
	"steelblue tan teal thistle tomato turquoise violet wheat whitesmoke white yellow yellowgreen " +
	"none transparent"
).split(" "));

function isObject(value: any): boolean {
	return(value !== null && typeof value === "object" && !Array.isArray(value));
}

function isNonEmptyString(value: any): boolean {
	return(typeof value === "string" && value.trim().length > 0);
}

function isNumber(value: any): boolean {
	return(typeof value === "number" && Number.isFinite(value));
}

class Validator {
	public errors: ValidationIssue[] = [];
	public warnings: ValidationIssue[] = [];

	private error(path: string, message: string): void {
		this.errors.push({path, message});
	}

	private warn(path: string, message: string): void {
		this.warnings.push({path, message});
	}

	/**
	 * The colour name, with any opacity suffix stripped - a colour can be
	 * written as `name%50` to give it an opacity.
	 */
	private colourName(colour: string): string {
		const splits = colour.split("%");
		return(splits[0]);
	}

	private checkColour(colour: any, path: string, colourMap: Record<string, string>): void {
		if(typeof colour !== "string" || colour.trim().length === 0) {
			this.error(path, "Colour must be a non empty string");
			return;
		}

		const name = this.colourName(colour);

		if(name.length === 0) {
			this.error(path, "Colour must have a name");
			return;
		}

		if(!colourMap[name] && !CSS_COLOUR_NAMES.has(name.toLowerCase()) && !HEX_COLOUR.test(name)) {
			this.warn(path, `Colour '${name}' is not in the colour map and is not a standard colour name`);
		}
	}

	private checkNumberArray(value: any, path: string, minimum: number, exact?: number): void {
		if(!Array.isArray(value)) {
			this.error(path, "Expected an array of numbers");
			return;
		}

		if(exact !== undefined && value.length !== exact) {
			this.error(path, `Expected ${exact} value(s), got ${value.length}`);
			return;
		}

		if(value.length < minimum) {
			this.error(path, `Expected at least ${minimum} value(s), got ${value.length}`);
			return;
		}

		value.forEach((entry, index) => {
			if(!isNumber(entry)) {
				this.error(`${path}[${index}]`, "Expected a number");
			}
		});
	}

	private checkStringArray(value: any, path: string): void {
		// an absent or null list is the same as an empty one
		if(value === undefined || value === null) {
			return;
		}
		if(!Array.isArray(value)) {
			this.error(path, "Expected an array of strings");
			return;
		}
		value.forEach((entry, index) => {
			if(typeof entry !== "string") {
				this.error(`${path}[${index}]`, "Expected a string");
			}
		});
	}

	/**
	 * Validate the whole pencil document.
	 */
	public validate(json: any): ValidationResult {
		this.errors = [];
		this.warnings = [];

		if(!isObject(json)) {
			this.error("", "The document must be a JSON object");
			return(this.result());
		}

		const colourMap: Record<string, string> = isObject(json.colour_map) ? json.colour_map : {};

		this.checkIdentity(json);
		this.checkColours(json, colourMap);
		this.checkFeatures(json);
		this.checkFrontBack(json, "front", colourMap);
		this.checkFrontBack(json, "back", colourMap);
		this.checkComponents(json, colourMap);
		this.checkSources(json);

		// the final gate - the same deserialiser that the renderer uses. If the
		// data model rejects it, the renderers will not accept it either.
		try {
			ObjectMapper.deserialize(Pencil, json);
		} catch (error) {
			this.error("", `The data model rejects this document: ${(error as Error).message}`);
		}

		return(this.result());
	}

	private result(): ValidationResult {
		return({
			ok: this.errors.length === 0,
			errors: this.errors,
			warnings: this.warnings
		});
	}

	private checkIdentity(json: any): void {
		if(!isNonEmptyString(json.brand)) {
			this.error("brand", "Brand is required");
		}
		if(!isNonEmptyString(json.model_name)) {
			this.error("model_name", "Model name is required");
		}
		if(!isNonEmptyString(json.mechanism)) {
			this.error("mechanism", "Mechanism is required - e.g. click or clutch");
		}
		if(!isNumber(json.lead_size)) {
			this.error("lead_size", "Lead size must be a number - e.g. 0.5 or 2.0");
		} else if(json.lead_size <= 0) {
			this.error("lead_size", "Lead size must be greater than zero");
		}
		if(!isNonEmptyString(json.colour_component)) {
			this.error("colour_component", "Colour component is required - the component type that the colour variants apply to");
		}
		if(json.model_number !== undefined && typeof json.model_number !== "string") {
			this.error("model_number", "Model number must be a string");
		}
		if(json.text !== undefined && typeof json.text !== "string") {
			this.error("text", "Text must be a string");
		}
		if(json.weight !== undefined && !isNumber(json.weight)) {
			this.error("weight", "Weight must be a number");
		}
		if(json.accuracy !== undefined && json.accuracy !== "") {
			if(!ACCURACY_LEVELS.includes(json.accuracy)) {
				this.warn("accuracy", `Accuracy '${json.accuracy}' is not one of ${ACCURACY_LEVELS.join(", ")}`);
			}
		}
		if(json.manufactured_in !== undefined && typeof json.manufactured_in !== "string") {
			this.error("manufactured_in", "Manufactured in must be a string");
		}
		this.checkStringArray(json.skus, "skus");
		this.checkStringArray(json.manufactured_from, "manufactured_from");
		this.checkStringArray(json.manufactured_to, "manufactured_to");
	}

	private checkColours(json: any, colourMap: Record<string, string>): void {
		if(!Array.isArray(json.colours)) {
			this.error("colours", "Colours must be an array");
		} else if(json.colours.length === 0) {
			this.warn("colours", "There are no colour variants defined");
		} else {
			json.colours.forEach((colour: any, index: number) => {
				if(typeof colour !== "string") {
					this.error(`colours[${index}]`, "Expected a string");
					return;
				}
				if(!colourMap[this.colourName(colour)] && !CSS_COLOUR_NAMES.has(this.colourName(colour).toLowerCase())) {
					this.warn(`colours[${index}]`, `Colour '${colour}' is not in the colour map`);
				}
			});
		}

		if(json.colour_map !== undefined && json.colour_map !== null && !isObject(json.colour_map)) {
			this.error("colour_map", "Colour map must be an object of name to hex colour");
		} else {
			Object.entries(colourMap).forEach(([name, hex]) => {
				if(typeof hex !== "string") {
					this.error(`colour_map.${name}`, "Expected a hex colour string");
				} else if(!HEX_COLOUR.test(hex)) {
					this.warn(`colour_map.${name}`, `'${hex}' is not a hex colour`);
				}
			});
		}
	}

	private checkFeatures(json: any): void {
		if(json.features === undefined || json.features === null) {
			return;
		}
		if(!Array.isArray(json.features)) {
			this.error("features", "Features must be an array");
			return;
		}
		json.features.forEach((feature: any, index: number) => {
			if(!isObject(feature)) {
				this.error(`features[${index}]`, "Expected an object");
				return;
			}
			if(!isNonEmptyString(feature.type)) {
				this.error(`features[${index}].type`, "Feature type is required");
			}
			if(feature.location !== undefined && typeof feature.location !== "string") {
				this.error(`features[${index}].location`, "Expected a string");
			}
		});
	}

	private checkFrontBack(json: any, key: string, colourMap: Record<string, string>): void {
		const value = json[key];
		if(value === undefined || value === null) {
			return;
		}
		if(!Array.isArray(value)) {
			this.error(key, "Expected an array");
			return;
		}
		value.forEach((entry: any, index: number) => {
			const path = `${key}[${index}]`;
			if(!isObject(entry)) {
				this.error(path, "Expected an object");
				return;
			}
			if(!isNonEmptyString(entry.shape)) {
				this.error(`${path}.shape`, "Shape is required");
			}
			this.checkNumberArray(entry.dimensions, `${path}.dimensions`, 2);
			if(entry.fill !== undefined) {
				// the data model expects an array of colours, but a good number of
				// the files in the repository use a single colour name
				if(typeof entry.fill === "string") {
					this.checkColour(entry.fill, `${path}.fill`, colourMap);
					this.warn(`${path}.fill`, "Fill should be an array of colours - e.g. [ \"black\" ]");
				} else if(!Array.isArray(entry.fill)) {
					this.error(`${path}.fill`, "Expected an array of colours");
				} else {
					entry.fill.forEach((colour: any, fillIndex: number) => {
						this.checkColour(colour, `${path}.fill[${fillIndex}]`, colourMap);
					});
				}
			}
		});
	}

	private checkComponents(json: any, colourMap: Record<string, string>): void {
		if(!Array.isArray(json.components)) {
			this.error("components", "Components must be an array");
			return;
		}
		if(json.components.length === 0) {
			this.error("components", "A pencil needs at least one component");
			return;
		}

		const componentTypes: string[] = [];

		json.components.forEach((component: any, index: number) => {
			const path = `components[${index}]`;

			if(!isObject(component)) {
				this.error(path, "Expected an object");
				return;
			}

			if(!isNonEmptyString(component.type)) {
				this.error(`${path}.type`, "Component type is required");
			} else {
				componentTypes.push(component.type);
			}

			if(component.material !== undefined && typeof component.material !== "string") {
				this.error(`${path}.material`, "Expected a string");
			}

			if(component.colours !== undefined && component.colours !== null) {
				if(!Array.isArray(component.colours)) {
					this.error(`${path}.colours`, "Expected an array of colours");
				} else {
					component.colours.forEach((colour: any, colourIndex: number) => {
						this.checkColour(colour, `${path}.colours[${colourIndex}]`, colourMap);
					});
				}
			}

			this.checkParts(component.parts, `${path}.parts`, colourMap);
			this.checkParts(component.internal_start, `${path}.internal_start`, colourMap);
			this.checkParts(component.internal_end, `${path}.internal_end`, colourMap);
			this.checkExtras(component.extras, `${path}.extras`, colourMap);
		});

		if(isNonEmptyString(json.colour_component) && !componentTypes.includes(json.colour_component)) {
			this.warn("colour_component", `Colour component '${json.colour_component}' does not match any component type - expected one of ${[...new Set(componentTypes)].join(", ")}`);
		}
	}

	private checkParts(parts: any, path: string, colourMap: Record<string, string>): void {
		if(parts === undefined || parts === null) {
			return;
		}
		if(!Array.isArray(parts)) {
			this.error(path, "Expected an array of parts");
			return;
		}

		parts.forEach((part: any, index: number) => {
			const partPath = `${path}[${index}]`;

			if(!isObject(part)) {
				this.error(partPath, "Expected an object");
				return;
			}

			if(!isNonEmptyString(part.shape)) {
				this.error(`${partPath}.shape`, "Shape is required");
			} else {
				const required = SHAPE_DIMENSION_COUNTS[part.shape];
				if(required !== undefined) {
					this.checkNumberArray(part.dimensions, `${partPath}.dimensions`, required);
				} else {
					this.checkNumberArray(part.dimensions, `${partPath}.dimensions`, 1);
				}
			}

			if(part.dimensions !== undefined && !Array.isArray(part.dimensions)) {
				this.error(`${partPath}.dimensions`, "Expected an array of numbers");
			}

			if(part.offset !== undefined) {
				this.checkNumberArray(part.offset, `${partPath}.offset`, 1);
			}

			if(part.shape_offset !== undefined) {
				if(!Array.isArray(part.shape_offset)) {
					this.error(`${partPath}.shape_offset`, "Expected an array of numbers");
				} else if(![0, 4, 6].includes(part.shape_offset.length)) {
					this.error(`${partPath}.shape_offset`, "Expected 0, 4 or 6 values");
				} else {
					this.checkNumberArray(part.shape_offset, `${partPath}.shape_offset`, part.shape_offset.length);
				}
			}

			if(part.internal_offset !== undefined && !isNumber(part.internal_offset)) {
				this.error(`${partPath}.internal_offset`, "Expected a number");
			}

			if(part.colours !== undefined && part.colours !== null) {
				if(!Array.isArray(part.colours)) {
					this.error(`${partPath}.colours`, "Expected an array of colours");
				} else {
					part.colours.forEach((colour: any, colourIndex: number) => {
						this.checkColour(colour, `${partPath}.colours[${colourIndex}]`, colourMap);
					});
				}
			}

			if(part.background_colours !== undefined && part.background_colours !== null) {
				if(!Array.isArray(part.background_colours)) {
					this.error(`${partPath}.background_colours`, "Expected an array of colours");
				} else {
					part.background_colours.forEach((colour: any, colourIndex: number) => {
						this.checkColour(colour, `${partPath}.background_colours[${colourIndex}]`, colourMap);
					});
				}
			}

			this.checkTaper(part.taper_start, `${partPath}.taper_start`, colourMap);
			this.checkTaper(part.taper_end, `${partPath}.taper_end`, colourMap);
		});
	}

	private checkTaper(taper: any, path: string, colourMap: Record<string, string>): void {
		if(taper === undefined || taper === null) {
			return;
		}
		if(!isObject(taper)) {
			this.error(path, "Expected an object");
			return;
		}
		this.checkNumberArray(taper.offset, `${path}.offset`, 2);
		if(Array.isArray(taper.offset) && ![2, 3].includes(taper.offset.length)) {
			this.error(`${path}.offset`, "Expected 2 values (x offset, x scale) or 3 values (x offset, y offset, x scale)");
		}
		if(taper.background_colours !== undefined && taper.background_colours !== null) {
			if(!Array.isArray(taper.background_colours)) {
				this.error(`${path}.background_colours`, "Expected an array of colours");
			} else {
				taper.background_colours.forEach((colour: any, colourIndex: number) => {
					this.checkColour(colour, `${path}.background_colours[${colourIndex}]`, colourMap);
				});
			}
		}
	}

	private checkExtras(extras: any, path: string, colourMap: Record<string, string>): void {
		if(extras === undefined || extras === null) {
			return;
		}
		if(!Array.isArray(extras)) {
			this.error(path, "Expected an array of extras");
			return;
		}

		extras.forEach((extra: any, index: number) => {
			const extraPath = `${path}[${index}]`;

			if(!isObject(extra)) {
				this.error(extraPath, "Expected an object");
				return;
			}

			this.checkNumberArray(extra.dimensions, `${extraPath}.dimensions`, 3);
			this.checkNumberArray(extra.offset, `${extraPath}.offset`, 2);

			if(extra.colours !== undefined && extra.colours !== null) {
				if(!Array.isArray(extra.colours)) {
					this.error(`${extraPath}.colours`, "Expected an array of colours");
				} else {
					extra.colours.forEach((colour: any, colourIndex: number) => {
						this.checkColour(colour, `${extraPath}.colours[${colourIndex}]`, colourMap);
					});
				}
			}

			if(!Array.isArray(extra.parts)) {
				this.error(`${extraPath}.parts`, "Extra parts must be an array");
				return;
			}

			extra.parts.forEach((extraPart: any, partIndex: number) => {
				const partPath = `${extraPath}.parts[${partIndex}]`;
				if(!isObject(extraPart)) {
					this.error(partPath, "Expected an object");
					return;
				}
				if(!isNonEmptyString(extraPart.shape)) {
					this.error(`${partPath}.shape`, "Shape is required");
				}
				if(!Array.isArray(extraPart.points) || extraPart.points.length === 0) {
					this.error(`${partPath}.points`, "Points are required");
				}
			});
		});
	}

	private checkSources(json: any): void {
		if(json.sources === undefined || json.sources === null) {
			return;
		}
		if(!Array.isArray(json.sources)) {
			this.error("sources", "Sources must be an array");
			return;
		}
		json.sources.forEach((source: any, index: number) => {
			if(!isObject(source)) {
				this.error(`sources[${index}]`, "Expected an object");
				return;
			}
			if(!isNonEmptyString(source.name)) {
				this.error(`sources[${index}].name`, "Source name is required");
			}
			if(source.href !== undefined && typeof source.href !== "string") {
				this.error(`sources[${index}].href`, "Expected a string");
			}
		});
	}
}

/**
 * Validate a pencil document against the data model and the extra rules that
 * the data model does not cover.
 */
export function validatePencil(json: any): ValidationResult {
	return(new Validator().validate(json));
}
