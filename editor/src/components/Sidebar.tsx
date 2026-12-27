import type {Tree, Selection} from "../types.ts";

export function Sidebar({tree, selection, onSelect, onNewPencil, onNewBrand, onDelete, busy}: {
	tree: Tree | null;
	selection: Selection | null;
	onSelect: (selection: Selection) => void;
	onNewPencil: (brand: string) => void;
	onNewBrand: () => void;
	onDelete: (selection: Selection) => void;
	busy: boolean;
}) {
	const brands = tree?.brands ?? [];

	return(
		<aside className="sidebar">
			<div className="sidebar-header">
				<h2>pencils</h2>
				<div className="button-row">
					<button type="button" className="btn btn-small" disabled={busy} onClick={onNewBrand}>+ brand</button>
					<button
						type="button"
						className="btn btn-small"
						disabled={busy || !selection}
						onClick={() => selection && onNewPencil(selection.brand)}
					>+ pencil</button>
				</div>
			</div>

			<div className="tree">
				{brands.map(brand => (
					<div className="tree-brand" key={brand.brand}>
						<div className="tree-brand-name">
							<span>{brand.brand}</span>
							<span className="tree-count">{brand.pencils.length}</span>
						</div>

						<ul className="tree-list">
							{brand.pencils.map(pencil => {
								const isSelected = selection?.kind === "pencil"
									&& selection.brand === brand.brand
									&& selection.file === pencil.file;
								return(
									<li key={pencil.file}>
										<button
											type="button"
											className={`tree-item${isSelected ? " selected" : ""}`}
											onClick={() => onSelect({kind: "pencil", brand: brand.brand, file: pencil.file})}
										>
											<span className={`dot${pencil.valid ? " ok" : " bad"}`} title={pencil.valid ? "valid" : "has errors"} />
											<span className="tree-item-label">
												{pencil.summary?.modelName || pencil.file.replace(/\.json$/, "")}
												{pencil.summary?.modelNumber ? <em> {pencil.summary.modelNumber}</em> : null}
											</span>
											{pencil.summary?.leadSize ? <span className="tree-meta">{pencil.summary.leadSize}mm</span> : null}
										</button>
									</li>
								);
							})}

							{brand.finishes.map(finish => {
								const isSelected = selection?.kind === "finish"
									&& selection.brand === brand.brand
									&& selection.file === finish.file;
								return(
									<li key={`finish-${finish.file}`}>
										<button
											type="button"
											className={`tree-item tree-item-finish${isSelected ? " selected" : ""}`}
											onClick={() => onSelect({kind: "finish", brand: brand.brand, file: finish.file})}
										>
											<span className="dot finish" title="custom finish" />
											<span className="tree-item-label">{finish.name}</span>
										</button>
									</li>
								);
							})}
						</ul>
					</div>
				))}

				{brands.length === 0 ? <div className="tree-empty">No pencils found</div> : null}
			</div>
		</aside>
	);
}
