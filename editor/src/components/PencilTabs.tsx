import type {Meta} from "../types.ts";
import {
	Checkbox,
	ComboInput,
	Field,
	NumberInput,
	NumberList,
	Section,
	StringList,
	TagsInput,
	TextArea,
	TextInput
} from "./fields.tsx";
import {ComponentEditor, type Update} from "./ComponentEditor.tsx";

export function DetailsTab({doc, update, meta}: {doc: any; update: Update; meta: Meta}) {
	return(
		<div className="tab-body">
			<Section title="identity">
				<div className="grid">
					<Field label="brand">
						<TextInput value={doc.brand ?? ""} onChange={value => update(draft => {
							draft.brand = value;
						})} />
					</Field>
					<Field label="model name">
						<TextInput value={doc.model_name ?? ""} onChange={value => update(draft => {
							draft.model_name = value;
						})} />
					</Field>
					<Field label="model number">
						<TextInput value={doc.model_number ?? ""} onChange={value => update(draft => {
							draft.model_number = value;
						})} />
					</Field>
					<Field label="accuracy">
						<ComboInput
							value={doc.accuracy ?? ""}
							options={meta.accuracyLevels}
							placeholder="high"
							onChange={value => update(draft => {
								draft.accuracy = value;
							})}
						/>
					</Field>
				</div>

				<Field label="skus" hint="stock keeping units">
					<StringList
						values={Array.isArray(doc.skus) ? doc.skus : []}
						placeholder="APS-280ES-NT"
						onChange={values => update(draft => {
							draft.skus = values;
						})}
					/>
				</Field>

				<Field label="text" hint="the text printed on the pencil">
					<TextArea
						value={doc.text ?? ""}
						rows={2}
						onChange={value => update(draft => {
							draft.text = value;
						})}
					/>
				</Field>
			</Section>

			<Section title="manufacturing">
				<div className="grid">
					<Field label="manufactured in">
						<TextInput value={doc.manufactured_in ?? ""} placeholder="Japan" onChange={value => update(draft => {
							draft.manufactured_in = value;
						})} />
					</Field>
					<Field label="weight" hint="grams">
						<NumberInput value={doc.weight} onChange={value => update(draft => {
							draft.weight = value;
						})} />
					</Field>
				</div>
				<div className="grid grid-2">
					<Field label="manufactured from" hint="years">
						<StringList
							values={Array.isArray(doc.manufactured_from) ? doc.manufactured_from : []}
							placeholder="1950"
							onChange={values => update(draft => {
								draft.manufactured_from = values;
							})}
						/>
					</Field>
					<Field label="manufactured to" hint="years">
						<StringList
							values={Array.isArray(doc.manufactured_to) ? doc.manufactured_to : []}
							placeholder="1960"
							onChange={values => update(draft => {
								draft.manufactured_to = values;
							})}
						/>
					</Field>
				</div>
			</Section>

			<Section title="mechanism">
				<div className="grid">
					<Field label="mechanism">
						<ComboInput
							value={doc.mechanism ?? ""}
							options={meta.mechanisms}
							placeholder="click"
							onChange={value => update(draft => {
								draft.mechanism = value;
							})}
						/>
					</Field>
					<Field label="lead size" hint="millimetres">
						<NumberInput value={doc.lead_size} step="0.1" onChange={value => update(draft => {
							draft.lead_size = value ?? 0;
						})} />
					</Field>
					<Field label="lead shape">
						<ComboInput
							value={doc.lead_shape ?? ""}
							options={meta.leadShapes}
							placeholder="cylindrical"
							onChange={value => update(draft => {
								draft.lead_shape = value;
							})}
						/>
					</Field>
					<Field label="maximum lead length" hint="millimetres">
						<NumberInput value={doc.maximum_lead_length} onChange={value => update(draft => {
							draft.maximum_lead_length = value;
						})} />
					</Field>
				</div>
				<Checkbox
					label="stores multiple leads"
					checked={doc.multi_leads === true}
					onChange={checked => update(draft => {
						draft.multi_leads = checked;
					})}
				/>
			</Section>
		</div>
	);
}

export function ColoursTab({doc, update, meta}: {doc: any; update: Update; meta: Meta}) {
	const colourMap: Record<string, string> = (doc.colour_map && typeof doc.colour_map === "object") ? doc.colour_map : {};
	const colourNames = Object.keys(colourMap);
	const componentTypes = Array.isArray(doc.components)
		? doc.components.map((component: any) => component?.type).filter((type: any) => typeof type === "string" && type.length > 0)
		: [];

	return(
		<div className="tab-body">
			<Section title="colour variants">
				<div className="grid">
					<Field label="colour component" hint="the component type the colour applies to">
						<ComboInput
							value={doc.colour_component ?? ""}
							options={[...new Set([...meta.componentTypes, ...componentTypes])]}
							placeholder="body"
							onChange={value => update(draft => {
								draft.colour_component = value;
							})}
						/>
					</Field>
				</div>
				<Field label="colours" hint="the colour variants of this pencil">
					<TagsInput
						values={Array.isArray(doc.colours) ? doc.colours : []}
						suggestions={colourNames}
						placeholder="Add a colour variant"
						onChange={values => update(draft => {
							draft.colours = values;
						})}
					/>
				</Field>
			</Section>

			<Section title="colour map" count={colourNames.length}>
				<div className="colour-map">
					{colourNames.map(name => (
						<div className="colour-row" key={name}>
							<input
								type="text"
								className="input colour-name"
								value={name}
								onChange={event => update(draft => {
									const map = {...draft.colour_map};
									delete map[name];
									map[event.target.value] = map[name];
									draft.colour_map = map;
								})}
							/>
							<input
								type="color"
								className="colour-swatch"
								value={/^#[0-9a-fA-F]{6}$/.test(colourMap[name]) ? colourMap[name] : "#000000"}
								onChange={event => update(draft => {
									draft.colour_map[name] = event.target.value;
								})}
							/>
							<input
								type="text"
								className="input colour-hex"
								value={colourMap[name] ?? ""}
								onChange={event => update(draft => {
									draft.colour_map[name] = event.target.value;
								})}
							/>
							<button
								type="button"
								className="btn btn-icon"
								title="Remove colour"
								onClick={() => update(draft => {
									delete draft.colour_map[name];
								})}
							>×</button>
						</div>
					))}
				</div>
				<button
					type="button"
					className="btn btn-small"
					onClick={() => update(draft => {
						draft.colour_map = draft.colour_map ?? {};
						let index = 1;
						while(draft.colour_map[`colour-${index}`]) {
							index++;
						}
						draft.colour_map[`colour-${index}`] = "#000000";
					})}
				>+ Add colour</button>
			</Section>
		</div>
	);
}

export function ComponentsTab({doc, update, meta, colourSuggestions, finishSuggestions}: {
	doc: any;
	update: Update;
	meta: Meta;
	colourSuggestions: string[];
	finishSuggestions: string[];
}) {
	const components = Array.isArray(doc.components) ? doc.components : [];

	return(
		<div className="tab-body">
			{components.map((component: any, index: number) => (
				<ComponentEditor
					key={index}
					component={component}
					index={index}
					update={mutate => update(draft => {
						mutate(draft.components[index]);
					})}
					meta={meta}
					colourSuggestions={colourSuggestions}
					finishSuggestions={finishSuggestions}
					onRemove={() => update(draft => {
						draft.components.splice(index, 1);
					})}
					onMove={direction => update(draft => {
						const target = index + direction;
						if(target < 0 || target >= draft.components.length) {
							return;
						}
						const moved = draft.components.splice(index, 1)[0];
						draft.components.splice(target, 0, moved);
					})}
				/>
			))}

			<button
				type="button"
				className="btn btn-primary btn-block"
				onClick={() => update(draft => {
					draft.components = draft.components ?? [];
					draft.components.push({
						type: "body",
						material: "metal",
						parts: [{shape: "cylinder", dimensions: [10, 8]}]
					});
				})}
			>+ Add component</button>
		</div>
	);
}

export function ViewsTab({doc, update, meta, colourSuggestions}: {
	doc: any;
	update: Update;
	meta: Meta;
	colourSuggestions: string[];
}) {
	const renderViews = (key: "front" | "back") => {
		const views = Array.isArray(doc[key]) ? doc[key] : [];
		return(
			<Section
				title={key}
				count={views.length}
				actions={
					<button
						type="button"
						className="btn btn-small"
						onClick={() => update(draft => {
							draft[key] = draft[key] ?? [];
							draft[key].push({shape: "cylinder", dimensions: [2, 10], fill: []});
						})}
					>+ Add</button>
				}
			>
				{views.map((view: any, index: number) => (
					<div className="card" key={index}>
						<div className="grid">
							<Field label="shape">
								<ComboInput
									value={view.shape ?? ""}
									options={meta.frontBackShapes}
									placeholder="cylinder"
									onChange={value => update(draft => {
										draft[key][index].shape = value;
									})}
								/>
							</Field>
							<Field label="dimensions" hint="width, length">
								<NumberList
									values={Array.isArray(view.dimensions) ? view.dimensions : []}
									labels={["width", "length"]}
									onChange={values => update(draft => {
										draft[key][index].dimensions = values;
									})}
								/>
							</Field>
						</div>
						<Field label="fill" hint="the colours of the end view">
							<TagsInput
								values={Array.isArray(view.fill)
									? view.fill
									: (typeof view.fill === "string" ? [view.fill] : [])}
								suggestions={colourSuggestions}
								onChange={values => update(draft => {
									draft[key][index].fill = values;
								})}
							/>
						</Field>
						<button
							type="button"
							className="btn btn-small btn-danger"
							onClick={() => update(draft => {
								draft[key].splice(index, 1);
							})}
						>Remove</button>
					</div>
				))}
			</Section>
		);
	};

	return(
		<div className="tab-body">
			{renderViews("front")}
			{renderViews("back")}
		</div>
	);
}

export function FeaturesTab({doc, update, meta}: {doc: any; update: Update; meta: Meta}) {
	const features = Array.isArray(doc.features) ? doc.features : [];
	const sources = Array.isArray(doc.sources) ? doc.sources : [];

	return(
		<div className="tab-body">
			<Section
				title="features"
				count={features.length}
				actions={
					<button
						type="button"
						className="btn btn-small"
						onClick={() => update(draft => {
							draft.features = draft.features ?? [];
							draft.features.push({type: "eraser", location: ""});
						})}
					>+ Add</button>
				}
			>
				{features.map((feature: any, index: number) => (
					<div className="card" key={index}>
						<div className="grid">
							<Field label="type">
								<ComboInput
									value={feature.type ?? ""}
									options={meta.featureTypes}
									placeholder="eraser"
									onChange={value => update(draft => {
										draft.features[index].type = value;
									})}
								/>
							</Field>
							<Field label="location">
								<TextInput
									value={feature.location ?? ""}
									placeholder="End of pencil, attached to cap"
									onChange={value => update(draft => {
										draft.features[index].location = value;
									})}
								/>
							</Field>
						</div>
						<button
							type="button"
							className="btn btn-small btn-danger"
							onClick={() => update(draft => {
								draft.features.splice(index, 1);
							})}
						>Remove</button>
					</div>
				))}
			</Section>

			<Section
				title="sources"
				count={sources.length}
				actions={
					<button
						type="button"
						className="btn btn-small"
						onClick={() => update(draft => {
							draft.sources = draft.sources ?? [];
							draft.sources.push({name: "", href: ""});
						})}
					>+ Add</button>
				}
			>
				{sources.map((source: any, index: number) => (
					<div className="card" key={index}>
						<div className="grid">
							<Field label="name">
								<TextInput
									value={source.name ?? ""}
									placeholder="Cult Pens"
									onChange={value => update(draft => {
										draft.sources[index].name = value;
									})}
								/>
							</Field>
							<Field label="href">
								<TextInput
									value={source.href ?? ""}
									placeholder="https://..."
									onChange={value => update(draft => {
										draft.sources[index].href = value;
									})}
								/>
							</Field>
						</div>
						<button
							type="button"
							className="btn btn-small btn-danger"
							onClick={() => update(draft => {
								draft.sources.splice(index, 1);
							})}
						>Remove</button>
					</div>
				))}
			</Section>
		</div>
	);
}
