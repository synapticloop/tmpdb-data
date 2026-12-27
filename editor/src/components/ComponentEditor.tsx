import type {Meta} from "../types.ts";
import {
	Checkbox,
	ComboInput,
	Field,
	NumberInput,
	NumberList,
	Section,
	TagsInput,
	TextInput
} from "./fields.tsx";

export type Update = (mutate: (draft: any) => void) => void;

/**
 * The labels for the dimensions of a part, which depend on its shape.
 */
function dimensionLabels(shape: string): string[] {
	switch(shape) {
		case "cone":
			return(["length", "start Ø", "end Ø"]);
		case "convex":
		case "concave":
			return(["length", "height"]);
		default:
			return(["length", "Ø"]);
	}
}

function TaperEditor({label, taper, update, colourSuggestions}: {
	label: string;
	taper: any;
	update: Update;
	colourSuggestions: string[];
}) {
	const enabled = taper !== undefined && taper !== null;

	return(
		<div className="taper">
			<Checkbox
				label={label}
				checked={enabled}
				onChange={checked => update(draft => {
					if(checked) {
						draft.taper = draft.taper ?? {};
						draft.taper.offset = draft.taper.offset ?? [0, 1];
					} else {
						delete draft.taper;
					}
				})}
			/>
			{enabled ? (
				<div className="taper-body">
					<Field
						label="offset"
						hint="x offset, x scale - or x offset, y offset, x scale"
					>
						<NumberList
							values={Array.isArray(taper.offset) ? taper.offset : []}
							min={2}
							max={3}
							onChange={values => update(draft => {
								draft.taper.offset = values;
							})}
						/>
					</Field>
					<Field label="background colours">
						<TagsInput
							values={Array.isArray(taper.background_colours) ? taper.background_colours : []}
							suggestions={colourSuggestions}
							onChange={values => update(draft => {
								draft.taper.background_colours = values;
							})}
						/>
					</Field>
				</div>
			) : null}
		</div>
	);
}

export function PartEditor({part, index, label, update, meta, colourSuggestions, finishSuggestions, onRemove}: {
	part: any;
	index: number;
	label: string;
	update: Update;
	meta: Meta;
	colourSuggestions: string[];
	finishSuggestions: string[];
	onRemove: () => void;
}) {
	const shape = typeof part.shape === "string" ? part.shape : "";
	const dimensions = Array.isArray(part.dimensions) ? part.dimensions : [];

	return(
		<Section
			title={label}
			count={dimensions.length > 0 ? `${dimensions[0]}mm` : undefined}
			actions={
				<button type="button" className="btn btn-icon" title="Remove part" onClick={onRemove}>×</button>
			}
		>
			<div className="grid">
				<Field label="shape">
					<ComboInput
						value={shape}
						options={meta.partShapes}
						placeholder="cylinder"
						onChange={value => update(draft => {
							draft.shape = value;
						})}
					/>
				</Field>

				<Field label="joined">
					<ComboInput
						value={part.joined ?? ""}
						options={meta.joinedValues}
						placeholder="left / right / both"
						onChange={value => update(draft => {
							draft.joined = value;
						})}
					/>
				</Field>

				<Field label="finish">
					<ComboInput
						value={part.finish ?? ""}
						options={finishSuggestions}
						placeholder="knurled"
						onChange={value => update(draft => {
							draft.finish = value;
						})}
					/>
				</Field>

				<Field label="internal offset">
					<NumberInput
						value={part.internal_offset}
						onChange={value => update(draft => {
							draft.internal_offset = value ?? 0;
						})}
					/>
				</Field>
			</div>

			<div className="grid grid-2">
				<Field label="dimensions" hint="millimetres">
					<NumberList
						values={dimensions}
						labels={dimensionLabels(shape)}
						onChange={values => update(draft => {
							draft.dimensions = values;
						})}
					/>
				</Field>

				<Field label="offset" hint="x, y">
					<NumberList
						values={Array.isArray(part.offset) ? part.offset : []}
						onChange={values => update(draft => {
							draft.offset = values;
						})}
					/>
				</Field>

				<Field label="shape offset" hint="0, 4 or 6 values">
					<NumberList
						values={Array.isArray(part.shape_offset) ? part.shape_offset : []}
						onChange={values => update(draft => {
							draft.shape_offset = values;
						})}
					/>
				</Field>

				<Field label="colours">
					<TagsInput
						values={Array.isArray(part.colours) ? part.colours : []}
						suggestions={colourSuggestions}
						onChange={values => update(draft => {
							draft.colours = values;
						})}
					/>
				</Field>

				<Field label="background colours">
					<TagsInput
						values={Array.isArray(part.background_colours) ? part.background_colours : []}
						suggestions={colourSuggestions}
						onChange={values => update(draft => {
							draft.background_colours = values;
						})}
					/>
				</Field>
			</div>

			<TaperEditor
				label="taper start"
				taper={part.taper_start}
				update={update}
				colourSuggestions={colourSuggestions}
			/>
			<TaperEditor
				label="taper end"
				taper={part.taper_end}
				update={update}
				colourSuggestions={colourSuggestions}
			/>
		</Section>
	);
}

function ExtraEditor({extra, update, meta, colourSuggestions, onRemove}: {
	extra: any;
	update: Update;
	meta: Meta;
	colourSuggestions: string[];
	onRemove: () => void;
}) {
	const extraParts = Array.isArray(extra.parts) ? extra.parts : [];

	return(
		<Section
			title="extra"
			actions={<button type="button" className="btn btn-icon" title="Remove extra" onClick={onRemove}>×</button>}
		>
			<div className="grid grid-2">
				<Field label="dimensions" hint="length, height, depth">
					<NumberList
						values={Array.isArray(extra.dimensions) ? extra.dimensions : []}
						labels={["length", "height", "depth"]}
						onChange={values => update(draft => {
							draft.dimensions = values;
						})}
					/>
				</Field>
				<Field label="offset" hint="x, y">
					<NumberList
						values={Array.isArray(extra.offset) ? extra.offset : []}
						labels={["x", "y"]}
						onChange={values => update(draft => {
							draft.offset = values;
						})}
					/>
				</Field>
			</div>

			<Field label="colours">
				<TagsInput
					values={Array.isArray(extra.colours) ? extra.colours : []}
					suggestions={colourSuggestions}
					onChange={values => update(draft => {
						draft.colours = values;
					})}
				/>
			</Field>

			<div className="subsection">
				<h4>extra parts</h4>
				{extraParts.map((extraPart: any, partIndex: number) => (
					<div className="card" key={partIndex}>
						<div className="grid">
							<Field label="shape">
								<ComboInput
									value={extraPart.shape ?? ""}
									options={meta.extraPartShapes}
									placeholder="curve"
									onChange={value => update(draft => {
										draft.parts[partIndex].shape = value;
									})}
								/>
							</Field>
							<Field label="width">
								<NumberInput
									value={extraPart.width}
									onChange={value => update(draft => {
										draft.parts[partIndex].width = value ?? 3;
									})}
								/>
							</Field>
						</div>
						<Field label="points">
							<NumberList
								values={Array.isArray(extraPart.points) ? extraPart.points : []}
								onChange={values => update(draft => {
									draft.parts[partIndex].points = values;
								})}
							/>
						</Field>
						<Field label="colours">
							<TagsInput
								values={Array.isArray(extraPart.colours) ? extraPart.colours : []}
								suggestions={colourSuggestions}
								onChange={values => update(draft => {
									draft.parts[partIndex].colours = values;
								})}
							/>
						</Field>
						<button
							type="button"
							className="btn btn-small btn-danger"
							onClick={() => update(draft => {
								draft.parts.splice(partIndex, 1);
							})}
						>Remove extra part</button>
					</div>
				))}
				<button
					type="button"
					className="btn btn-small"
					onClick={() => update(draft => {
						draft.parts.push({shape: "curve", points: [0, 0, 10, 10], width: 3});
					})}
				>+ Add extra part</button>
			</div>
		</Section>
	);
}

export function ComponentEditor({component, index, update, meta, colourSuggestions, finishSuggestions, onRemove, onMove}: {
	component: any;
	index: number;
	update: Update;
	meta: Meta;
	colourSuggestions: string[];
	finishSuggestions: string[];
	onRemove: () => void;
	onMove: (direction: number) => void;
}) {
	const parts = Array.isArray(component.parts) ? component.parts : [];
	const internalStart = Array.isArray(component.internal_start) ? component.internal_start : [];
	const internalEnd = Array.isArray(component.internal_end) ? component.internal_end : [];
	const extras = Array.isArray(component.extras) ? component.extras : [];

	return(
		<Section
			title={`${index + 1}. ${component.type || "component"}`}
			actions={
				<div className="button-row">
					<button type="button" className="btn btn-icon" title="Move up" onClick={() => onMove(-1)}>↑</button>
					<button type="button" className="btn btn-icon" title="Move down" onClick={() => onMove(1)}>↓</button>
					<button type="button" className="btn btn-icon" title="Remove component" onClick={onRemove}>×</button>
				</div>
			}
		>
			<div className="grid">
				<Field label="type">
					<ComboInput
						value={component.type ?? ""}
						options={meta.componentTypes}
						placeholder="body"
						onChange={value => update(draft => {
							draft.type = value;
						})}
					/>
				</Field>
				<Field label="material">
					<ComboInput
						value={component.material ?? ""}
						options={meta.materials}
						placeholder="metal"
						onChange={value => update(draft => {
							draft.material = value;
						})}
					/>
				</Field>
				<Field label="colours">
					<TagsInput
						values={Array.isArray(component.colours) ? component.colours : []}
						suggestions={colourSuggestions}
						onChange={values => update(draft => {
							draft.colours = values;
						})}
					/>
				</Field>
			</div>

			<div className="subsection">
				<h4>parts</h4>
				{parts.map((part: any, partIndex: number) => (
					<PartEditor
						key={partIndex}
						part={part}
						index={partIndex}
						label={`part ${partIndex + 1}`}
						update={mutate => update(draft => {
							mutate(draft.parts[partIndex]);
						})}
						meta={meta}
						colourSuggestions={colourSuggestions}
						finishSuggestions={finishSuggestions}
						onRemove={() => update(draft => {
							draft.parts.splice(partIndex, 1);
						})}
					/>
				))}
				<button
					type="button"
					className="btn btn-small"
					onClick={() => update(draft => {
						draft.parts.push({shape: "cylinder", dimensions: [10, 8]});
					})}
				>+ Add part</button>
			</div>

			<div className="subsection">
				<h4>internal start</h4>
				{internalStart.map((part: any, partIndex: number) => (
					<PartEditor
						key={partIndex}
						part={part}
						index={partIndex}
						label={`internal start ${partIndex + 1}`}
						update={mutate => update(draft => {
							mutate(draft.internal_start[partIndex]);
						})}
						meta={meta}
						colourSuggestions={colourSuggestions}
						finishSuggestions={finishSuggestions}
						onRemove={() => update(draft => {
							draft.internal_start.splice(partIndex, 1);
						})}
					/>
				))}
				<button
					type="button"
					className="btn btn-small"
					onClick={() => update(draft => {
						draft.internal_start.push({shape: "cylinder", dimensions: [10, 4]});
					})}
				>+ Add internal start part</button>
			</div>

			<div className="subsection">
				<h4>internal end</h4>
				{internalEnd.map((part: any, partIndex: number) => (
					<PartEditor
						key={partIndex}
						part={part}
						index={partIndex}
						label={`internal end ${partIndex + 1}`}
						update={mutate => update(draft => {
							mutate(draft.internal_end[partIndex]);
						})}
						meta={meta}
						colourSuggestions={colourSuggestions}
						finishSuggestions={finishSuggestions}
						onRemove={() => update(draft => {
							draft.internal_end.splice(partIndex, 1);
						})}
					/>
				))}
				<button
					type="button"
					className="btn btn-small"
					onClick={() => update(draft => {
						draft.internal_end.push({shape: "cylinder", dimensions: [10, 4]});
					})}
				>+ Add internal end part</button>
			</div>

			<div className="subsection">
				<h4>extras</h4>
				{extras.map((extra: any, extraIndex: number) => (
					<ExtraEditor
						key={extraIndex}
						extra={extra}
						update={mutate => update(draft => {
							mutate(draft.extras[extraIndex]);
						})}
						meta={meta}
						colourSuggestions={colourSuggestions}
						onRemove={() => update(draft => {
							draft.extras.splice(extraIndex, 1);
						})}
					/>
				))}
				<button
					type="button"
					className="btn btn-small"
					onClick={() => update(draft => {
						draft.extras.push({dimensions: [10, 4, 1], offset: [0, 0], parts: []});
					})}
				>+ Add extra</button>
			</div>
		</Section>
	);
}
