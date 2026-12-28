/**
 * The decoration format.
 *
 * A finish can either be a pattern that repeats over the surface of a part, or
 * a decoration - a marking that is placed on a part in a particular place, such
 * as the grade of the lead printed on the barrel.
 *
 * A decoration is a list of primitives. Each primitive is an object with a
 * `type` and the attributes for that type. The attributes are strings that may
 * contain placeholders in braces and arithmetic, which are worked out for the
 * part that the finish is applied to:
 *
 *   {length}         the length of the part, in SVG units
 *   {startHeight}    the height of the start of the part, in SVG units
 *   {endHeight}      the height of the end of the part, in SVG units
 *   {minHeight}      the smaller of the start and the end height
 *   {internalOffset} the offset of the part from the component, in SVG units
 *   {background}     the background colour of the part
 *   {colour}         the fill colour of the part
 *   {index}          the index of the repetition, inside a repeat
 *
 * An attribute that resolves to a number is worked out as an expression, so
 * `y` can be written as `-{startHeight}/4`. An attribute that resolves to a
 * colour is used as it is.
 *
 * The coordinates are relative to the part: zero is the start of the part along
 * its length, and zero is the axis of the pencil, with the positive direction
 * being downwards as the drawing is.
 */

/**
 * The number of SVG units to the millimetre. The SVG renderer draws at five
 * units to the millimetre.
 */
export const SVG_UNITS_PER_MM = 5;

/**
 * The attributes of the `<pattern>` element of a finish.
 */
export interface PatternAttributes {
	patternUnits: string;
	width: number;
	height: number;
}

/**
 * Work out the attributes of the `<pattern>` element of a finish.
 *
 * These are not part of the Finish model - the model only keeps the raw SVG
 * that defines the pattern - so they have to be pulled back out of the markup.
 */
export function parsePatternAttributes(pattern: string): PatternAttributes {
	const element = pattern.match(/<pattern\b([^>]*)>/);
	if(!element) {
		return({patternUnits: "userSpaceOnUse", width: 8, height: 8});
	}

	const attributes = element[1];
	const patternUnits = (attributes.match(/patternUnits="([^"]*)"/) || [])[1] || "userSpaceOnUse";
	const width = parseFloat((attributes.match(/\bwidth="([^"]*)"/) || [])[1] || "8");
	const height = parseFloat((attributes.match(/\bheight="([^"]*)"/) || [])[1] || "8");

	return({patternUnits, width, height});
}

export interface DecorationPrimitive {
	type: string;
	[index: string]: unknown;
}

export interface DecorationValues {
	[index: string]: number | string;
}

/**
 * Work out an expression such as `-{startHeight}/4 + 10`.
 *
 * Only numbers and the four arithmetic operators are allowed, so the result
 * can never be anything but a number.
 */
export function evaluateExpression(expression: string, values: DecorationValues): number {
	const source = expression.replace(/\{([a-zA-Z]+)\}/g, (match, name) => {
		const value = values[name];
		if(value === undefined) {
			throw(new Error(`Unknown placeholder '${name}' in '${expression}'`));
		}
		if(typeof value !== "number") {
			throw(new Error(`The placeholder '${name}' is not a number`));
		}
		return(String(value));
	});

	let index = 0;

	const skipSpace = () => {
		while(index < source.length && /\s/.test(source[index])) {
			index++;
		}
	};

	const parseFactor = (): number => {
		skipSpace();
		if(source[index] === "-") {
			index++;
			return(-parseFactor());
		}
		if(source[index] === "+") {
			index++;
			return(parseFactor());
		}
		if(source[index] === "(") {
			index++;
			const value = parseExpression();
			skipSpace();
			if(source[index] === ")") {
				index++;
			}
			return(value);
		}
		const start = index;
		while(index < source.length && /[0-9.]/.test(source[index])) {
			index++;
		}
		const number = parseFloat(source.slice(start, index));
		if(isNaN(number)) {
			throw(new Error(`Could not read a number from '${expression}'`));
		}
		return(number);
	};

	const parseTerm = (): number => {
		let value = parseFactor();
		skipSpace();
		while(index < source.length && (source[index] === "*" || source[index] === "/")) {
			const operator = source[index++];
			const right = parseFactor();
			value = operator === "*" ? value * right : value / right;
			skipSpace();
		}
		return(value);
	};

	const parseExpression = (): number => {
		let value = parseTerm();
		skipSpace();
		while(index < source.length && (source[index] === "+" || source[index] === "-")) {
			const operator = source[index++];
			const right = parseTerm();
			value = operator === "+" ? value + right : value - right;
			skipSpace();
		}
		return(value);
	};

	const result = parseExpression();
	skipSpace();
	if(index !== source.length) {
		throw(new Error(`Could not read the whole of '${expression}'`));
	}
	return(result);
}

/**
 * Resolve one attribute of a primitive.
 *
 * A value that holds a placeholder for a colour or for the data of a path is
 * used as it is once the placeholders are filled in, and anything else is
 * treated as an expression.
 *
 * A placeholder that is listed in `keep` is left in the text as it is, which
 * is how a colour is left for the 3D renderer to fill in when the colour
 * variant changes.
 */
function resolveAttribute(raw: unknown, values: DecorationValues, keep?: string[]): string {
	if(raw === undefined || raw === null) {
		return(null);
	}

	const text = String(raw);
	if(!text.includes("{")) {
		return(text);
	}

	const substituted = text.replace(/\{([a-zA-Z]+)\}/g, (match, name) => {
		if(keep && keep.includes(name)) {
			return(match);
		}

		const value = values[name];
		if(value === undefined) {
			throw(new Error(`Unknown placeholder '${name}' in '${text}'`));
		}
		return(String(value));
	});

	// only something that is made up of numbers and arithmetic is worked out
	if(!/^[-+*/(). 0-9]+$/.test(substituted)) {
		return(substituted);
	}

	return(String(evaluateExpression(substituted, {})));
}

/**
 * The attributes that each type of primitive understands, in the order that
 * they are written out.
 */
const ATTRIBUTES: {[type: string]: string[]} = {
	rect: ["x", "y", "width", "height", "rx", "ry", "fill", "fill-opacity", "stroke", "stroke-width", "stroke-opacity", "stroke-linejoin"],
	circle: ["cx", "cy", "r", "fill", "fill-opacity", "stroke", "stroke-width", "stroke-opacity"],
	line: ["x1", "y1", "x2", "y2", "stroke", "stroke-width", "stroke-linecap", "stroke-opacity", "fill"],
	path: ["d", "fill", "fill-opacity", "stroke", "stroke-width", "stroke-opacity", "stroke-linejoin"],
	polygon: ["points", "fill", "fill-opacity", "stroke", "stroke-width", "stroke-opacity", "stroke-linejoin"],
	text: ["x", "y", "fill", "font-size", "font-family", "text-anchor", "dominant-baseline", "stroke", "stroke-width", "rotate"]
};

/**
 * Resolve the points of a polygon.
 *
 * Each point is a pair of coordinates separated by a comma, and each of them
 * can be an expression.
 */
function resolvePoints(raw: unknown, values: DecorationValues, keep?: string[]): string {
	const points: string[] = [];

	for(const point of String(raw).split(",")) {
		const trimmed = point.trim();
		if(!trimmed) {
			continue;
		}

		const separator = trimmed.indexOf(",") >= 0 ? trimmed.indexOf(",") : -1;
		if(separator < 0) {
			points.push(resolveAttribute(trimmed, values, keep));
			continue;
		}

		const x = resolveAttribute(trimmed.slice(0, separator), values, keep);
		const y = resolveAttribute(trimmed.slice(separator + 1), values, keep);
		points.push(`${x},${y}`);
	}

	return(points.join(" "));
}

/**
 * Write out the attributes of a primitive.
 */
function writeAttributes(primitive: DecorationPrimitive, values: DecorationValues, keep?: string[]): string {
	let attributes = "";

	for(const name of ATTRIBUTES[primitive.type] ?? []) {
		const value = resolveAttribute(primitive[name], values, keep);
		if(value === null) {
			continue;
		}
		attributes += ` ${name}="${value}"`;
	}

	return(attributes);
}

/**
 * The placeholders that hold a colour rather than a number.
 *
 * These are left in the markup when the decoration is written out for the 3D
 * renderer, because the colour of a part changes with the colour variant and
 * the marking has to be drawn again for the variant that is being shown.
 */
export const COLOUR_PLACEHOLDERS = ["background", "colour"];

/**
 * Turn a decoration into SVG.
 *
 * The coordinates are relative to the part - zero is the start of the part
 * along its length and zero is the axis of the pencil.
 *
 * @param primitives the decoration to write out
 * @param values the values that the placeholders are worked out with
 * @param keep the placeholders that are left in the markup rather than being
 *               worked out - the colours, for the 3D renderer
 */
export function decorationToSvg(primitives: DecorationPrimitive[], values: DecorationValues, keep?: string[]): string {
	let svg = "";

	for(const primitive of primitives ?? []) {
		if(!primitive || !primitive.type) {
			continue;
		}

		if(primitive.type === "repeat") {
			const count = Math.round(Number(resolveAttribute(primitive.count, values, keep)));
			const skip = (primitive.skip as number[]) ?? [];
			const each = (primitive.each as DecorationPrimitive[]) ?? [];

			for(let index = 0; index < count; index++) {
				if(skip.includes(index)) {
					continue;
				}
				svg += decorationToSvg(each, {...values, index}, keep);
			}
			continue;
		}

		if(primitive.type === "text") {
			const content = primitive.text ?? "";
			svg += `<text${writeAttributes(primitive, values, keep)}>${content}</text>\n`;
			continue;
		}

		if(primitive.type === "polygon") {
			let attributes = "";
			for(const name of ATTRIBUTES.polygon) {
				const value = name === "points"
					? resolvePoints(primitive.points, values, keep)
					: resolveAttribute(primitive[name], values, keep);
				if(value === null) {
					continue;
				}
				attributes += ` ${name}="${value}"`;
			}
			svg += `<polygon${attributes}/>\n`;
			continue;
		}

		svg += `<${primitive.type}${writeAttributes(primitive, values, keep)}/>\n`;
	}

	return(svg);
}
