import {useCallback, useEffect, useMemo, useRef, useState} from "react";

import {api} from "./api.ts";
import type {Meta, RenderResult, Selection, Tree, ValidationResult} from "./types.ts";
import {Sidebar} from "./components/Sidebar.tsx";
import {Preview} from "./components/Preview.tsx";
import {FinishEditor} from "./components/FinishEditor.tsx";
import {ColoursTab, ComponentsTab, DetailsTab, FeaturesTab, ViewsTab} from "./components/PencilTabs.tsx";
import type {Update} from "./components/ComponentEditor.tsx";

const PENCIL_TABS = [
	{id: "details", label: "Details"},
	{id: "colours", label: "Colours"},
	{id: "components", label: "Components"},
	{id: "views", label: "Front / Back"},
	{id: "features", label: "Features & Sources"}
];

export function App() {
	const [tree, setTree] = useState<Tree | null>(null);
	const [meta, setMeta] = useState<Meta | null>(null);
	const [selection, setSelection] = useState<Selection | null>(null);
	const [doc, setDoc] = useState<any>(null);
	const [tab, setTab] = useState("details");
	const [dirty, setDirty] = useState(false);
	const [validation, setValidation] = useState<ValidationResult | null>(null);
	const [render, setRender] = useState<RenderResult | null>(null);
	const [previewError, setPreviewError] = useState<string | null>(null);
	const [renderer, setRenderer] = useState("pencil");
	const [colourIndex, setColourIndex] = useState(-1);
	const [rawJson, setRawJson] = useState("");
	const [jsonError, setJsonError] = useState<string | null>(null);
	const [status, setStatus] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [showNew, setShowNew] = useState(false);

	const saveRef = useRef<(() => void) | null>(null);

	const refreshTree = useCallback(async () => {
		const next = await api.tree();
		setTree(next);
	}, []);

	useEffect(() => {
		api.meta().then(setMeta).catch(error => setStatus(`Could not load the meta data: ${error.message}`));
		refreshTree().catch(error => setStatus(`Could not load the pencil list: ${error.message}`));
	}, [refreshTree]);

	// load the document when the selection changes
	useEffect(() => {
		if(!selection) {
			setDoc(null);
			setValidation(null);
			setRender(null);
			return;
		}

		let cancelled = false;

		const load = async () => {
			try {
				const result = selection.kind === "pencil"
					? await api.getPencil(selection.brand, selection.file)
					: await api.getFinish(selection.brand, selection.file);

				if(cancelled) {
					return;
				}

				setDoc(result.json);
				setRawJson(JSON.stringify(result.json, null, "\t"));
				setJsonError(null);
				setDirty(false);
				setColourIndex(-1);
				setStatus(null);
			} catch(error) {
				if(!cancelled) {
					setStatus(`Could not open ${selection.brand}/${selection.file}: ${(error as Error).message}`);
				}
			}
		};

		load();

		return(() => {
			cancelled = true;
		});
	}, [selection]);

	// validate and render the preview, debounced so that typing stays smooth
	useEffect(() => {
		if(!doc || !selection || selection.kind !== "pencil") {
			return;
		}

		let cancelled = false;
		const timer = setTimeout(async () => {
			try {
				const result = await api.validate(doc);
				if(!cancelled) {
					setValidation(result);
				}
			} catch(error) {
				if(!cancelled) {
					setValidation({ok: false, errors: [{path: "", message: (error as Error).message}], warnings: []});
				}
			}

			try {
				const result = await api.render(selection.brand, doc, renderer, colourIndex);
				if(!cancelled) {
					setRender(result);
					setPreviewError(null);
				}
			} catch(error) {
				if(!cancelled) {
					setRender(null);
					setPreviewError((error as Error).message);
				}
			}
		}, 350);

		return(() => {
			cancelled = true;
			clearTimeout(timer);
		});
	}, [doc, selection, renderer, colourIndex]);

	const update: Update = useCallback((mutate: (draft: any) => void) => {
		setDoc((current: any) => {
			if(!current) {
				return(current);
			}
			const copy = structuredClone(current);
			mutate(copy);
			return(copy);
		});
		setDirty(true);
	}, []);

	const save = useCallback(async () => {
		if(!selection || !doc) {
			return;
		}

		setBusy(true);
		try {
			if(selection.kind === "pencil") {
				const result = await api.savePencil(selection.brand, selection.file, doc);
				setValidation(result.validation);
			} else {
				await api.saveFinish(selection.brand, selection.file, doc);
			}
			setDirty(false);
			setStatus(`Saved ${selection.brand}/${selection.file}`);
			await refreshTree();
		} catch(error) {
			setStatus(`Could not save: ${(error as Error).message}`);
		} finally {
			setBusy(false);
		}
	}, [selection, doc, refreshTree]);

	saveRef.current = save;

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
				event.preventDefault();
				saveRef.current?.();
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return(() => window.removeEventListener("keydown", onKeyDown));
	}, []);

	const colourSuggestions = useMemo(() => {
		const map = doc?.colour_map;
		return(map && typeof map === "object") ? Object.keys(map) : [];
	}, [doc]);

	const finishSuggestions = useMemo(() => {
		const global = (meta?.globalFinishes ?? []).map(finish => finish.name);
		const brand = (tree?.brands.find(entry => entry.brand === selection?.brand)?.finishes ?? [])
			.map(finish => finish.name);
		return([...new Set([...global, ...brand])]);
	}, [meta, tree, selection]);

	const previewColours = validation?.ok === false ? [] : (doc?.colours ?? []);

	const applyJson = () => {
		try {
			const parsed = JSON.parse(rawJson);
			setDoc(parsed);
			setJsonError(null);
			setDirty(true);
		} catch(error) {
			setJsonError((error as Error).message);
		}
	};

	const remove = async () => {
		if(!selection) {
			return;
		}
		if(!window.confirm(`Delete ${selection.brand}/${selection.file}? This cannot be undone.`)) {
			return;
		}

		setBusy(true);
		try {
			if(selection.kind === "pencil") {
				await api.deletePencil(selection.brand, selection.file);
			} else {
				await api.deleteFinish(selection.brand, selection.file);
			}
			setSelection(null);
			await refreshTree();
			setStatus(`Deleted ${selection.brand}/${selection.file}`);
		} catch(error) {
			setStatus(`Could not delete: ${(error as Error).message}`);
		} finally {
			setBusy(false);
		}
	};

	const regenerate = async () => {
		if(!selection) {
			return;
		}
		setBusy(true);
		setStatus(`Regenerating the output for ${selection.brand}...`);
		try {
			const result = await api.generate(selection.brand);
			setStatus(result.ok
				? `Regenerated the output for ${selection.brand}`
				: `The generator reported an error:\n${result.output.output.slice(-2000)}`);
		} catch(error) {
			setStatus(`Could not run the generator: ${(error as Error).message}`);
		} finally {
			setBusy(false);
		}
	};

	return(
		<div className="app">
			<header className="app-header">
				<div className="app-title">
					<h1>Mechanical Pencil Database</h1>
					<span className="app-subtitle">editor</span>
				</div>

				<div className="app-file">
					{selection ? (
						<>
							<code>{selection.brand}/{selection.file}</code>
							{dirty ? <span className="badge dirty">unsaved</span> : null}
							{validation && !validation.ok ? <span className="badge error">{validation.errors.length} error(s)</span> : null}
							{validation && validation.ok && validation.warnings.length > 0
								? <span className="badge warn">{validation.warnings.length} warning(s)</span>
								: null}
						</>
					) : <span className="app-hint">select a pencil to start</span>}
				</div>

				<div className="app-actions">
					<button
						type="button"
						className="btn"
						disabled={!selection || busy}
						onClick={regenerate}
						title="Run the output generator for this brand"
					>Regenerate output</button>
					<button
						type="button"
						className="btn btn-danger"
						disabled={!selection || busy}
						onClick={remove}
					>Delete</button>
					<button
						type="button"
						className="btn btn-primary"
						disabled={!selection || !dirty || busy}
						onClick={save}
					>Save</button>
				</div>
			</header>

			{status ? <div className="status-bar" onClick={() => setStatus(null)}>{status}</div> : null}

			<div className="app-body">
				<Sidebar
					tree={tree}
					selection={selection}
					busy={busy}
					onSelect={setSelection}
					onNewPencil={() => setShowNew(true)}
					onNewBrand={() => {
						const brand = window.prompt("New brand name (lower case, dashes):", "new-brand");
						if(brand) {
							api.newBrand(brand.trim().toLowerCase())
								.then(refreshTree)
								.then(() => setStatus(`Created the brand ${brand.trim().toLowerCase()}`))
								.catch(error => setStatus(`Could not create the brand: ${error.message}`));
						}
					}}
					onDelete={remove}
				/>

				<main className="editor">
					{doc && selection?.kind === "pencil" ? (
						<>
							<nav className="tabs">
								{PENCIL_TABS.map(pencilTab => (
									<button
										type="button"
										key={pencilTab.id}
										className={`tab${tab === pencilTab.id ? " active" : ""}`}
										onClick={() => setTab(pencilTab.id)}
									>{pencilTab.label}</button>
								))}
								<button
									type="button"
									className={`tab${tab === "json" ? " active" : ""}`}
									onClick={() => setTab("json")}
								>JSON</button>
							</nav>

							{tab === "details" ? <DetailsTab doc={doc} update={update} meta={meta ?? emptyMeta} /> : null}
							{tab === "colours" ? <ColoursTab doc={doc} update={update} meta={meta ?? emptyMeta} /> : null}
							{tab === "components" ? (
								<ComponentsTab
									doc={doc}
									update={update}
									meta={meta ?? emptyMeta}
									colourSuggestions={colourSuggestions}
									finishSuggestions={finishSuggestions}
								/>
							) : null}
							{tab === "views" ? (
								<ViewsTab doc={doc} update={update} meta={meta ?? emptyMeta} colourSuggestions={colourSuggestions} />
							) : null}
							{tab === "features" ? <FeaturesTab doc={doc} update={update} meta={meta ?? emptyMeta} /> : null}
							{tab === "json" ? (
								<div className="tab-body">
									<div className="json-toolbar">
										<button type="button" className="btn btn-small" onClick={() => setRawJson(JSON.stringify(doc, null, "\t"))}>
											Reset
										</button>
										<button type="button" className="btn btn-small btn-primary" onClick={applyJson}>Apply</button>
										{jsonError ? <span className="json-error">{jsonError}</span> : null}
									</div>
									<textarea
										className="input json-editor"
										value={rawJson}
										spellCheck={false}
										onChange={event => setRawJson(event.target.value)}
									/>
								</div>
							) : null}
						</>
					) : null}

					{doc && selection?.kind === "finish" ? <FinishEditor doc={doc} update={update} /> : null}

					{!doc ? (
						<div className="editor-empty">
							<h2>No pencil selected</h2>
							<p>Choose a pencil from the list to edit its data.</p>
						</div>
					) : null}
				</main>

				<aside className="insights">
					{selection?.kind === "pencil" ? (
						<Preview
							render={render}
							meta={meta}
							renderer={renderer}
							onRendererChange={setRenderer}
							colours={previewColours}
							colourIndex={colourIndex}
							onColourChange={setColourIndex}
							error={previewError}
						/>
					) : null}

					{validation ? (
						<div className="issues">
							<h3>validation</h3>
							{validation.errors.length === 0 && validation.warnings.length === 0 ? (
								<div className="issues-empty">No problems found</div>
							) : null}

							{validation.errors.length > 0 ? (
								<>
									<h4 className="issues-title error">errors</h4>
									<ul>
										{validation.errors.map((issue, index) => (
											<li className="issue error" key={`e${index}`}>
												<code>{issue.path || "document"}</code>
												<span>{issue.message}</span>
											</li>
										))}
									</ul>
								</>
							) : null}

							{validation.warnings.length > 0 ? (
								<>
									<h4 className="issues-title warn">warnings</h4>
									<ul>
										{validation.warnings.map((issue, index) => (
											<li className="issue warn" key={`w${index}`}>
												<code>{issue.path || "document"}</code>
												<span>{issue.message}</span>
											</li>
										))}
									</ul>
								</>
							) : null}
						</div>
					) : null}
				</aside>
			</div>

			{showNew ? (
				<NewPencilModal
					defaultBrand={selection?.brand ?? "unbranded"}
					onClose={() => setShowNew(false)}
					onCreated={async (brand, file) => {
						setShowNew(false);
						await refreshTree();
						setSelection({kind: "pencil", brand, file});
						setStatus(`Created ${brand}/${file}`);
					}}
				/>
			) : null}
		</div>
	);
}

const emptyMeta: Meta = {
	partShapes: [],
	extraPartShapes: [],
	frontBackShapes: [],
	componentTypes: [],
	materials: [],
	mechanisms: [],
	accuracyLevels: [],
	leadShapes: [],
	joinedValues: [],
	featureTypes: [],
	renderers: [],
	globalFinishes: []
};

function NewPencilModal({defaultBrand, onClose, onCreated}: {
	defaultBrand: string;
	onClose: () => void;
	onCreated: (brand: string, file: string) => void;
}) {
	const [brand, setBrand] = useState(defaultBrand);
	const [file, setFile] = useState("");
	const [modelName, setModelName] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);

	const create = async () => {
		setBusy(true);
		setError(null);
		try {
			const slug = (modelName || "new-pencil")
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, "-")
				.replace(/^-|-$/g, "");
			const fileName = file.trim() || `${slug}.json`;

			const result = await api.newPencil(brand.trim().toLowerCase(), fileName, {
				brand: brand.trim().toLowerCase(),
				model_name: modelName || "New pencil",
				model_number: "",
				skus: [],
				manufactured_in: "unknown",
				manufactured_from: [],
				manufactured_to: [],
				accuracy: "unknown",
				mechanism: "click",
				lead_size: 0.5,
				features: [],
				colour_component: "body",
				colours: ["black"],
				colour_map: {black: "#000000", silver: "#b4b8b9"},
				components: [
					{
						type: "body",
						material: "metal",
						colours: ["black"],
						parts: [{shape: "cylinder", dimensions: [100, 8]}]
					}
				],
				sources: []
			});

			onCreated(result.brand, result.file);
		} catch(createError) {
			setError((createError as Error).message);
		} finally {
			setBusy(false);
		}
	};

	return(
		<div className="modal-backdrop" onClick={onClose}>
			<div className="modal" onClick={event => event.stopPropagation()}>
				<h2>New pencil</h2>
				<label className="field">
					<span className="field-label">brand</span>
					<input className="input" value={brand} onChange={event => setBrand(event.target.value)} />
				</label>
				<label className="field">
					<span className="field-label">model name</span>
					<input className="input" value={modelName} onChange={event => setModelName(event.target.value)} placeholder="Tikky" />
				</label>
				<label className="field">
					<span className="field-label">file name</span>
					<input className="input" value={file} onChange={event => setFile(event.target.value)} placeholder="tikky-tk12-0.5.json" />
					<span className="field-hint">leave blank to generate it from the model name</span>
				</label>
				{error ? <div className="json-error">{error}</div> : null}
				<div className="button-row modal-actions">
					<button type="button" className="btn" onClick={onClose}>Cancel</button>
					<button type="button" className="btn btn-primary" disabled={busy} onClick={create}>Create</button>
				</div>
			</div>
		</div>
	);
}
