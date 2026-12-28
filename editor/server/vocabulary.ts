/**
 * The vocabulary of the pencil data model.
 *
 * These lists drive the drop downs in the editor. They are intentionally
 * permissive - every field that has a drop down also accepts a free typed
 * value, because the data set is community sourced and will grow beyond any
 * hard coded list.
 */

export const PART_SHAPES: string[] = [
	"cylinder",
	"cone",
	"convex",
	"concave",
	"hexagonal",
	"octagonal",
	"cylinder-rectangle"
];

export const EXTRA_PART_SHAPES: string[] = [
	"curve",
	"curve-fill",
	"line",
	"rectangle-fill",
	"circle"
];

export const FRONT_BACK_SHAPES: string[] = [
	"cylinder",
	"hexagonal",
	"octagonal",
	"cylinder-rectangle"
];

export const COMPONENT_TYPES: string[] = [
	"tip",
	"head",
	"jaws",
	"shaft",
	"body",
	"grip",
	"ferrule",
	"clip",
	"cap",
	"tail",
	"foot",
	"eraser",
	"indicator",
	"sharpener",
	"spring",
	"none"
];

export const MATERIALS: string[] = [
	"metal",
	"plastic",
	"rubber",
	"wood",
	"glass",
	"resin"
];

export const MECHANISMS: string[] = [
	"click",
	"clutch",
	"twist",
	"button",
	"ratchet",
	"push",
	"none"
];

export const ACCURACY_LEVELS: string[] = [
	"low",
	"medium",
	"high",
	"unknown"
];

export const LEAD_SHAPES: string[] = [
	"cylindrical",
	"triangular",
	"hexagonal"
];

export const JOINED_VALUES: string[] = [
	"both",
	"left",
	"right"
];

export const FEATURE_TYPES: string[] = [
	"eraser",
	"eraser clip",
	"shaft eraser",
	"sharpener",
	"lead guide",
	"lead size indicator",
	"cap",
	"clip"
];

/**
 * The minimum number of dimensions that each shape needs.
 *
 * dimensions[0] is always the length, dimensions[1] the start height (diameter)
 * and dimensions[2] the end height - which is only required for a cone.
 */
export const SHAPE_DIMENSION_COUNTS: Record<string, number> = {
	"cylinder": 2,
	"hexagonal": 2,
	"octagonal": 2,
	"cylinder-rectangle": 2,
	"convex": 2,
	"concave": 2,
	"cone": 3
};

/**
 * The renderers that the live preview can show.
 */
export const RENDERERS: { id: string; label: string }[] = [
	{ id: "pencil", label: "Pencil" },
	{ id: "pencil-45", label: "Pencil 45" },
	{ id: "pencil-all", label: "Pencil - all variants" },
	{ id: "technical", label: "Technical" },
	{ id: "technical-grouped", label: "Technical - grouped" },
	{ id: "technical-components", label: "Technical - components" },
	{ id: "technical-exploded", label: "Technical - exploded" },
	{ id: "3d", label: "3D" }
];
