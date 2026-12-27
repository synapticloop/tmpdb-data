export interface ValidationIssue {
	path: string;
	message: string;
}

export interface ValidationResult {
	ok: boolean;
	errors: ValidationIssue[];
	warnings: ValidationIssue[];
}

export interface PencilSummary {
	modelName: string;
	modelNumber: string;
	leadSize: number | null;
	colours: string[];
	componentCount: number;
}

export interface TreePencil {
	file: string;
	summary: PencilSummary | null;
	valid: boolean;
}

export interface TreeFinish {
	file: string;
	name: string;
	description: string;
}

export interface TreeBrand {
	brand: string;
	pencils: TreePencil[];
	finishes: TreeFinish[];
}

export interface Tree {
	brands: TreeBrand[];
}

export interface Meta {
	partShapes: string[];
	extraPartShapes: string[];
	frontBackShapes: string[];
	componentTypes: string[];
	materials: string[];
	mechanisms: string[];
	accuracyLevels: string[];
	leadShapes: string[];
	joinedValues: string[];
	featureTypes: string[];
	renderers: { id: string; label: string }[];
	globalFinishes: { name: string; description: string; inBuilt: boolean; scope: string }[];
}

export type SelectionKind = "pencil" | "finish";

export interface Selection {
	kind: SelectionKind;
	brand: string;
	file: string;
}

export interface RenderResult {
	svg: string;
	colours: string[];
}
