import {Pencil} from "../../../model/Pencil.ts";
import {SVGRenderer} from "../SVGRenderer.ts";
import {
	arrowLeft, lineHorizontal,
	lineVertical,
} from "../../../utils/svg-helper.ts";
import {Part} from "../../../model/Part.ts";
import {Component} from "../../../model/Component.ts";

class ComponentMarker {
	xLeft: number = null;
	yLeft: number = null;
	lengthLeft: number = 0;

	xRight: number = null;
	yRight: number = null;
	lengthRight: number = 0;

	/**
	 * <p>The left hand side of a connection - the point where a connection
	 * arrives at a component.</p>
	 *
	 * @param x the x co-ordinate of the connection point
	 * @param y the y co-ordinate (row) of the connection point
	 * @param length the length of the internal parts which the connection runs
	 * 					past - this is negative when the connection arrives at a
	 * 					component which has internal parts at the start
	 */
	public addLeftMarker(x: number, y: number, length: number): void {
		this.xLeft = x;
		this.yLeft = y;

		if(length === -Infinity) {
			this.lengthLeft = 0;
		} else {
			this.lengthLeft = length;
		}
	}

	/**
	 * <p>The right hand side of a connection - the point where a connection
	 * departs from a component.</p>
	 *
	 * @param x the x co-ordinate of the connection point
	 * @param y the y co-ordinate (row) of the connection point
	 * @param length the length of the internal parts which the connection runs
	 * 					past - this is the length of the internal parts of the
	 * 					component which were drawn out to the right
	 */
	public addRightMarker(x: number, y: number, length: number): void {
		this.xRight = x;
		this.yRight = y;

		if(length === Infinity) {
			this.lengthRight = 0;
		} else {
			this.lengthRight = length;
		}
	}

	/**
	 * <p>A connection is only drawable when it has both a left and a right
	 * hand side to it.</p>
	 */
	public isComplete(): boolean {
		return(this.xLeft !== null && this.xRight !== null);
	}

	toString(): string {
		return(`Left ${this.xLeft},${this.yLeft} [${this.lengthLeft}] => ${this.xRight},${this.yRight} [${this.lengthRight}] Right`);
	}
}

export class SVGTechnicalExplodedRenderer extends SVGRenderer {
	SVG_WIDTH: number = 1200;
	SVG_HEIGHT: number = 120;

	// this switch is to debug the component markers - which will draw lines
	// where needed in various colours
	debug: boolean = true;

	private markerMap: Map<number, ComponentMarker> = new Map<number, ComponentMarker>();

	constructor(pencil: Pencil, pencilDir: string) {
		super(pencil, 1200, 200, "SVGTechnicalExplodedRenderer", pencilDir);
	}

	/**
	 * <p>Generate the SVG as a string with the colour</p>
	 *
	 * @param colourIndex the pencil colour index
	 *
	 * @returns {string} The SVG data as a String
	 */
	render(colourIndex: number):string {
		// each render starts with a clean set of markers
		this.markerMap.clear();

		// the row that each of the components is drawn on - this also determines
		// the height of the drawing
		const componentRows: number[] = this.calculateComponentRows();

		this.SVG_HEIGHT = this.calculateHeight(componentRows);

		super.resize(1200, this.SVG_HEIGHT);

		let svgString:string = this.getSvgStart();

		// overview text
		svgString += this.renderOverviewText(false);

		// now it is time to render the details of the pencil

		svgString += this.renderExplodedSideComponents(colourIndex, componentRows);

		// end the end of the SVG
		svgString += this.getSvgEnd();

		return(svgString);
	}

	/**
	 * <p>Determine the row that each of the components is drawn on.</p>
	 *
	 * <p>A component is either drawn on the same row as the component before
	 * it, or on a row of its own.  A component needs a row of its own when:</p>
	 *
	 * <ul>
	 * <li>it is hidden - it has no visible outer body, only internal parts,
	 * 		which have to be drawn clear of everything else</li>
	 * <li>it has internal parts at the start - these extend backwards over the
	 * 		component before it</li>
	 * <li>the component before it has internal parts at the end - these are
	 * 		drawn out to the right, so the next component has to start on a new
	 * 		row</li>
	 * </ul>
	 *
	 * <p>Importantly a single boundary only ever consumes a single row.  If the
	 * component before it has already moved the drawing on to a new row, then
	 * that new row is the row that this component is drawn on - there is no
	 * second row (and therefore no empty gap in the drawing).</p>
	 */
	private calculateComponentRows(): number[] {
		const rows: number[] = [];

		let y: number = 120;
		let previousComponent: Component = null;

		for(const [index, component] of this.pencil.components.entries()) {
			if(index !== 0) {
				if(this.boundaryMovesRow(previousComponent, component)) {
					y += 120;
				}
			}

			rows.push(y);
			previousComponent = component;
		}

		return(rows);
	}

	/**
	 * <p>Does the boundary between the two components move the drawing on to a
	 * new row?</p>
	 */
	private boundaryMovesRow(previousComponent: Component, component: Component): boolean {
		// the component before has already moved the drawing on to a new row
		// (either because it drew internal parts out to the right, or because it
		// is a hidden component) - so this boundary has already used up its row
		if(this.componentEndsRow(previousComponent)) {
			return(true);
		}

		// otherwise this component needs a row of its own
		return((component.hasInternalStart || component.isHidden) && !previousComponent.isHidden);
	}

	/**
	 * <p>Does the component move the drawing on to a new row once it has been
	 * drawn?  This is the case when the component has internal parts which are
	 * drawn out to the right, or when the component is hidden.</p>
	 */
	private componentEndsRow(component: Component): boolean {
		return((component.hasInternalEnd && !component.isHidden) || component.isHidden);
	}

	private calculateHeight(rows: number[]): number {
		const lastRow: number = (rows.length > 0 ? rows[rows.length - 1] : 120);

		// the last row of components, plus the space for the footer
		return(lastRow + 120);
	}

	private renderExplodedSideComponents(colourIndex:number, componentRows: number[]): string {
		let svgString: string = `\n\n<!-- renderExplodedSideComponents -->\n`;
		let x: number = this.SVG_WIDTH/2 - (this.pencil.totalLength*5/2);

		// draw the components
		let previousComponent: Component = null;

		let startNonInternal: boolean = false;

		// the internal offset of the internal start parts of the component which
		// was drawn last - for a hidden component this has to be taken into
		// account when the drawing moves on to the next component
		let previousInternalStartOffset: number = 0;

		for (let [index, component] of this.pencil.components.entries()) {
			const y: number = componentRows[index];

			// the boundary between the previous component and this one is where
			// the connection between the two rows is made - but only when the
			// boundary actually moves the drawing on to a new row
			const boundaryMovedRow: boolean = (index !== 0 && this.boundaryMovesRow(previousComponent, component));

			if(boundaryMovedRow) {
				// the connection departs from the point where the previous
				// component finished - when the previous component has drawn
				// internal parts out to the right, the connection has to run
				// past them
				const departureX: number = x + previousInternalStartOffset;
				const departureLength: number = (this.componentEndsRow(previousComponent) ? previousComponent.internalEndLength : 0);

				this.markComponent(y - 60, departureX, componentRows[index - 1], departureLength, "right");

				if(this.debug) {
					if(this.componentEndsRow(previousComponent)) {
						svgString += lineHorizontal(departureX, componentRows[index - 1], departureLength * 5 + 40, "2", "blue");
						svgString += lineVertical(departureX + departureLength * 5 + 40, componentRows[index - 1], 60, "2", "blue");
					} else {
						svgString += lineHorizontal(departureX, componentRows[index - 1], 40, "5", "orange");
						svgString += lineVertical(departureX + 40, componentRows[index - 1], 60, "5", "orange");
					}
				}
			}

			if(index !== 0) {
				if(!component.hasInternal && !startNonInternal) {
					startNonInternal = true;
				}
			}

			if(component.hasInternal) {
				startNonInternal = false;
			}

			// first thing is to render the internal start parts (which is offset)
			x -= component.internalStartLength * 5;

			let internalStartOffset: number = 0;
			for(const [ index, internalStart ] of component.internalStart.entries()) {
				svgString += super.renderPart(x, y, internalStart, colourIndex);
				x += internalStart.length * 5;
				if(component.isHidden) {
					internalStartOffset += internalStart.internalOffset * 5
				}
				x += internalStart.internalOffset * 5;
			}

			if(boundaryMovedRow) {
				// the connection arrives at this component - when the component has
				// internal parts at the start, then the connection arrives at the
				// start of those internal parts
				const arrivalX: number = x;
				const arrivalLength: number = (component.hasInternalStart ? -component.internalStartLength : 0);

				this.markComponent(y - 60, arrivalX, y, arrivalLength, "left");

				if(this.debug) {
					if(component.hasInternalStart) {
						svgString += lineHorizontal(arrivalX, y, arrivalLength * 5 - 40, "2", "green");
						svgString += lineVertical(arrivalX + arrivalLength * 5 - 40, y, -60, "2", "green");
					} else {
						svgString += lineHorizontal(arrivalX - 40, y, 40, "2", "red");
						svgString += lineVertical(arrivalX - 40, y, -60, "2", "red");
					}
				}
			}

			svgString += this.renderSideComponent(x, y, component, colourIndex);
			for(let part of component.parts) {
				svgString += this.renderTaper(x, y, part, colourIndex);
				x += part.length * 5;
			}

			let previousPart: Part = null;
			for(const [ index, internalEnd ] of component.internalEnd.entries()) {
				svgString += super.renderPart(x, y, internalEnd, colourIndex);

				if(previousPart !== null && internalEnd.internalOffset < 0) {
					// only draw the part if this part is not opaque and the previous one is

					const isPreviousOpaque: boolean = previousPart.getOpacityColour(colourIndex).opacity !== 1;
					const isInternalOpaque: boolean = internalEnd.getOpacityColour(colourIndex).opacity !== 1;

					if(!isInternalOpaque && isPreviousOpaque) {
						// redraw the part
						x -= previousPart.length * 5;
						svgString += super.renderPart(x, y, previousPart, colourIndex);
						x += previousPart.length * 5;
					}

					if(colourIndex === -1) {
						x -= previousPart.length * 5;
						x -= previousPart.internalOffset * 5;
						svgString += "\n\n<!-- Previous part white -->\n";
						svgString += super.renderPart(x, y, previousPart, colourIndex);
						x += previousPart.length * 5;
						x += previousPart.internalOffset * 5;
					}
				}

				x += internalEnd.length * 5;
				x += internalEnd.internalOffset * 5;
				previousPart = internalEnd;
			}

			// the component has moved the drawing on to a new row - so the next
			// component starts back at the point where the internal parts of
			// this component started
			if(this.componentEndsRow(component)) {
				x -= component.internalEndLength * 5;

				if(component.isHidden) {
					// the internal parts at the start of a hidden component are
					// drawn out to the right, so the drawing has to be moved back
					// to where the component started
					x -= internalStartOffset;
				}
			}

			previousComponent = component;
			previousInternalStartOffset = (component.isHidden ? internalStartOffset : 0);
		}

		for (const key of this.markerMap.keys()) {
			const componentMarker:ComponentMarker = this.markerMap.get(key);
			svgString += this.drawExplodedConnectionDetails(componentMarker);
		}

		return(svgString);
	}

	private drawExplodedConnectionDetails(componentMarker: ComponentMarker): string {
		// a connection which is missing either end cannot be drawn
		if(!componentMarker.isComplete()) {
			return("");
		}

		let svgString: string = "\n\n<!-- DASHED JOIN -->\n";
		svgString += `<path d="M ${componentMarker.xRight} ${componentMarker.yRight} ` +
				`L ${componentMarker.xRight + 40 + componentMarker.lengthRight * 5} ${componentMarker.yRight} ` + // top horizontal
				`L ${componentMarker.xRight + 40 + componentMarker.lengthRight * 5} ${componentMarker.yRight + 60} ` + // right vertical
				`L ${componentMarker.xLeft + componentMarker.lengthLeft * 5 - 40} ${componentMarker.yRight + 60} ` + // middle horizontal
				`L ${componentMarker.xLeft + componentMarker.lengthLeft * 5 - 40} ${componentMarker.yLeft} ` + // left vertical
				`L ${componentMarker.xLeft} ${componentMarker.yLeft} ` + // bottom horizontal
				`" ` +
				`fill="none" ` +
				`stroke="white" ` +
				`stroke-width="1" ` +
				`stroke-linecap="round" ` +
				` />\n`;
		svgString += `<path d="M ${componentMarker.xRight} ${componentMarker.yRight} ` +
				`L ${componentMarker.xRight + 40 + componentMarker.lengthRight * 5} ${componentMarker.yRight} ` + // top horizontal
				`L ${componentMarker.xRight + 40 + componentMarker.lengthRight * 5} ${componentMarker.yRight + 60} ` + // right vertical
				`L ${componentMarker.xLeft + componentMarker.lengthLeft * 5 - 40} ${componentMarker.yRight + 60} ` + // middle horizontal
				`L ${componentMarker.xLeft + componentMarker.lengthLeft * 5 - 40} ${componentMarker.yLeft} ` + // left vertical
				`L ${componentMarker.xLeft} ${componentMarker.yLeft} ` + // bottom horizontal
				`" ` +
				`fill="none" ` +
				`stroke="black" ` +
				`stroke-width="1" ` +
				`stroke-dasharray="8,4" ` +
				`stroke-linecap="round" ` +
				` />\n`;

		// add the arrows
		svgString += arrowLeft(componentMarker.xRight + 5, componentMarker.yRight);
		svgString += arrowLeft(componentMarker.xLeft - 20 + componentMarker.lengthLeft * 5, componentMarker.yLeft);

		if(componentMarker.lengthLeft < 0) {
			svgString += this.drawDashedJoin(componentMarker);
		}

		return(svgString);
	}

	private markComponent(yMarker: number, x: number, y: number, length: number, side: string) {
		if(!this.markerMap.has(yMarker)) {
			this.markerMap.set(yMarker, new ComponentMarker());
		}

		const componentMarker: ComponentMarker = this.markerMap.get(yMarker);

		if(side === "left") {
			componentMarker.addLeftMarker(x, y, length);
		} else {
			componentMarker.addRightMarker(x, y, length);
		}
	}

	private drawDashedJoin(componentMarker: ComponentMarker): string {
		let svgString: string = "";
		svgString += lineVertical(componentMarker.xLeft, componentMarker.yLeft - 40, 80, "1", "white");
		svgString += lineVertical(componentMarker.xLeft, componentMarker.yLeft - 40, 80, "1", "dimgray", "3,3");

		return(svgString);
	}
}
