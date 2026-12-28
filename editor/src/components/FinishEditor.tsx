import {Checkbox, Field, Section, TextArea, TextInput} from "./fields.tsx";
import type {Update} from "./ComponentEditor.tsx";

export function FinishEditor({doc, update}: {doc: any; update: Update}) {
	const pattern = Array.isArray(doc.pattern) ? doc.pattern : [];
	const decoration = Array.isArray(doc.decoration) ? doc.decoration : [];

	return(
		<div className="tab-body">
			<Section title="finish">
				<div className="grid">
					<Field label="name">
						<TextInput value={doc.name ?? ""} onChange={value => update(draft => {
							draft.name = value;
						})} />
					</Field>
					<Field label="description">
						<TextInput value={doc.description ?? ""} onChange={value => update(draft => {
							draft.description = value;
						})} />
					</Field>
				</div>

				<div className="button-row">
					<Checkbox
						label="ignored - not shown in the listings"
						checked={doc.ignored === true}
						onChange={checked => update(draft => {
							draft.ignored = checked;
						})}
					/>
				</div>
			</Section>

			<Section
				title="pattern"
				count={pattern.length}
				actions={
					<button
						type="button"
						className="btn btn-small"
						onClick={() => update(draft => {
							draft.pattern = draft.pattern ?? [];
							draft.pattern.push("");
						})}
					>+ Add line</button>
				}
			>
				{pattern.map((line: string, index: number) => (
					<div className="card" key={index}>
						<Field label={`line ${index + 1}`}>
							<TextArea
								value={line ?? ""}
								rows={3}
								onChange={value => update(draft => {
									draft.pattern[index] = value;
								})}
							/>
						</Field>
						<button
							type="button"
							className="btn btn-small btn-danger"
							onClick={() => update(draft => {
								draft.pattern.splice(index, 1);
							})}
						>Remove</button>
					</div>
				))}
			</Section>

			<Section
				title="decoration"
				count={decoration.length}
				actions={
					<button
						type="button"
						className="btn btn-small"
						onClick={() => update(draft => {
							draft.decoration = draft.decoration ?? [];
							draft.decoration.push({type: "rect", x: "0", y: "0", width: "10", height: "10"});
						})}
					>+ Add</button>
				}
			>
				{decoration.map((primitive: any, index: number) => (
					<div className="card" key={index}>
						<Field label={`primitive ${index + 1}`}>
							<TextArea
								value={typeof primitive === "string" ? primitive : JSON.stringify(primitive, null, "\t")}
								rows={6}
								onChange={value => update(draft => {
									try {
										draft.decoration[index] = JSON.parse(value);
									} catch {
										draft.decoration[index] = value;
									}
								})}
							/>
						</Field>
						<button
							type="button"
							className="btn btn-small btn-danger"
							onClick={() => update(draft => {
								draft.decoration.splice(index, 1);
							})}
						>Remove</button>
					</div>
				))}
			</Section>
		</div>
	);
}
