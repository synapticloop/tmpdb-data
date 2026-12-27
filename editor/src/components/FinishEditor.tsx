import {Checkbox, Field, Section, TextArea, TextInput} from "./fields.tsx";
import type {Update} from "./ComponentEditor.tsx";

export function FinishEditor({doc, update}: {doc: any; update: Update}) {
	const pattern = Array.isArray(doc.pattern) ? doc.pattern : [];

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
						label="in built - rendered by the code, not by a pattern"
						checked={doc.in_built === true}
						onChange={checked => update(draft => {
							draft.in_built = checked;
						})}
					/>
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
		</div>
	);
}
