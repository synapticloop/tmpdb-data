import {useId, type ReactNode} from "react";

export function Section({title, children, count, actions}: {
	title: string;
	children: ReactNode;
	count?: number | string;
	actions?: ReactNode;
}) {
	return(
		<div className="section">
			<div className="section-header">
				<h3>{title}{count !== undefined ? <span className="count">{count}</span> : null}</h3>
				<div className="section-actions">{actions}</div>
			</div>
			<div className="section-body">{children}</div>
		</div>
	);
}

export function Field({label, children, hint, wide}: {
	label: string;
	children: ReactNode;
	hint?: string;
	wide?: boolean;
}) {
	return(
		<label className={`field${wide ? " field-wide" : ""}`}>
			<span className="field-label">{label}</span>
			{children}
			{hint ? <span className="field-hint">{hint}</span> : null}
		</label>
	);
}

export function TextInput({value, onChange, placeholder, disabled}: {
	value: string;
	onChange: (value: string) => void;
	placeholder?: string;
	disabled?: boolean;
}) {
	return(
		<input
			type="text"
			className="input"
			value={value ?? ""}
			placeholder={placeholder}
			disabled={disabled}
			onChange={event => onChange(event.target.value)}
		/>
	);
}

export function NumberInput({value, onChange, step, placeholder}: {
	value: number | undefined;
	onChange: (value: number | undefined) => void;
	step?: string;
	placeholder?: string;
}) {
	return(
		<input
			type="number"
			className="input"
			value={value ?? ""}
			step={step ?? "any"}
			placeholder={placeholder}
			onChange={event => {
				const raw = event.target.value;
				onChange(raw === "" ? undefined : Number(raw));
			}}
		/>
	);
}

export function TextArea({value, onChange, rows, placeholder}: {
	value: string;
	onChange: (value: string) => void;
	rows?: number;
	placeholder?: string;
}) {
	return(
		<textarea
			className="input textarea"
			value={value ?? ""}
			rows={rows ?? 3}
			placeholder={placeholder}
			onChange={event => onChange(event.target.value)}
		/>
	);
}

/**
 * A text input that offers suggestions, but still accepts any value - the
 * data set is community sourced and will grow beyond any hard coded list.
 */
export function ComboInput({value, onChange, options, placeholder}: {
	value: string;
	onChange: (value: string) => void;
	options: string[];
	placeholder?: string;
}) {
	const id = useId();
	return(
		<>
			<input
				type="text"
				className="input"
				list={id}
				value={value ?? ""}
				placeholder={placeholder}
				onChange={event => onChange(event.target.value)}
			/>
			<datalist id={id}>
				{options.map(option => <option key={option} value={option} />)}
			</datalist>
		</>
	);
}

/**
 * A list of strings - used for skus, manufacturing dates and colours.
 */
export function StringList({values, onChange, placeholder}: {
	values: string[];
	onChange: (values: string[]) => void;
	placeholder?: string;
}) {
	const list = Array.isArray(values) ? values : [];

	return(
		<div className="list">
			{list.map((value, index) => (
				<div className="list-row" key={index}>
					<input
						type="text"
						className="input"
						value={value}
						placeholder={placeholder}
						onChange={event => {
							const next = [...list];
							next[index] = event.target.value;
							onChange(next);
						}}
					/>
					<button
						type="button"
						className="btn btn-icon"
						title="Remove"
						onClick={() => onChange(list.filter((_, i) => i !== index))}
					>×</button>
				</div>
			))}
			<button type="button" className="btn btn-small" onClick={() => onChange([...list, ""])}>
				+ Add
			</button>
		</div>
	);
}

/**
 * A list of numbers - used for dimensions, offsets and points.
 */
export function NumberList({values, onChange, min, max, labels}: {
	values: number[];
	onChange: (values: number[]) => void;
	min?: number;
	max?: number;
	labels?: string[];
}) {
	const list = Array.isArray(values) ? values : [];

	return(
		<div className="number-list">
			{list.map((value, index) => (
				<div className="number-item" key={index}>
					{labels?.[index] ? <span className="number-label">{labels[index]}</span> : null}
					<input
						type="number"
						className="input"
						value={value ?? ""}
						step="any"
						onChange={event => {
							const next = [...list];
							next[index] = event.target.value === "" ? 0 : Number(event.target.value);
							onChange(next);
						}}
					/>
					<button
						type="button"
						className="btn btn-icon"
						title="Remove"
						onClick={() => {
							const next = [...list];
							next.splice(index, 1);
							onChange(next);
						}}
					>×</button>
				</div>
			))}
			<div className="button-row">
				<button
					type="button"
					className="btn btn-small"
					onClick={() => onChange([...list, 0])}
				>+ Add value</button>
				{min !== undefined && max !== undefined && list.length !== min ? (
					<button
						type="button"
						className="btn btn-small"
						onClick={() => onChange(list.slice(0, max))}
					>Trim to {max}</button>
				) : null}
			</div>
		</div>
	);
}

/**
 * Colours, shown as chips - a colour can be a name from the colour map or a
 * standard colour name.
 */
export function TagsInput({values, onChange, suggestions, placeholder}: {
	values: string[];
	onChange: (values: string[]) => void;
	suggestions?: string[];
	placeholder?: string;
}) {
	const list = Array.isArray(values) ? values : [];

	return(
		<div className="tags">
			{list.map((value, index) => (
				<span className="tag" key={index}>
					{value}
					<button
						type="button"
						className="tag-remove"
						title="Remove"
						onClick={() => onChange(list.filter((_, i) => i !== index))}
					>×</button>
				</span>
			))}
			<input
				type="text"
				className="tag-input"
				list={suggestions ? "tag-suggestions" : undefined}
				placeholder={placeholder ?? "Add colour"}
				onKeyDown={event => {
					if(event.key === "Enter") {
						event.preventDefault();
						const value = (event.target as HTMLInputElement).value.trim();
						if(value.length > 0 && !list.includes(value)) {
							onChange([...list, value]);
						}
						(event.target as HTMLInputElement).value = "";
					}
				}}
			/>
			{suggestions ? (
				<datalist id="tag-suggestions">
					{suggestions.map(option => <option key={option} value={option} />)}
				</datalist>
			) : null}
		</div>
	);
}

export function Checkbox({label, checked, onChange}: {
	label: string;
	checked: boolean;
	onChange: (checked: boolean) => void;
}) {
	return(
		<label className="checkbox">
			<input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
			<span>{label}</span>
		</label>
	);
}
