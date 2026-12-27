import type {Meta, RenderResult, Tree, ValidationResult} from "./types.ts";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
	const response = await fetch(path, {
		headers: {"Content-Type": "application/json"},
		...init
	});

	const body = await response.json().catch(() => ({}));

	if(!response.ok) {
		throw new Error((body as any).error ?? `Request failed with ${response.status}`);
	}

	return(body as T);
}

export const api = {
	tree(): Promise<Tree> {
		return(request<Tree>("/api/tree"));
	},

	meta(): Promise<Meta> {
		return(request<Meta>("/api/meta"));
	},

	getPencil(brand: string, file: string): Promise<{brand: string; file: string; json: any; raw: string}> {
		return(request(`/api/pencil?brand=${encodeURIComponent(brand)}&file=${encodeURIComponent(file)}`));
	},

	savePencil(brand: string, file: string, json: unknown): Promise<{ok: boolean; validation: ValidationResult}> {
		return(request("/api/pencil", {
			method: "PUT",
			body: JSON.stringify({brand, file, json})
		}));
	},

	newPencil(brand: string, file: string, json: unknown): Promise<{ok: boolean; brand: string; file: string}> {
		return(request("/api/pencil/new", {
			method: "POST",
			body: JSON.stringify({brand, file, json})
		}));
	},

	deletePencil(brand: string, file: string): Promise<{ok: boolean}> {
		return(request(`/api/pencil?brand=${encodeURIComponent(brand)}&file=${encodeURIComponent(file)}`, {
			method: "DELETE"
		}));
	},

	getFinish(brand: string, file: string): Promise<{brand: string; file: string; json: any; raw: string}> {
		return(request(`/api/finish?brand=${encodeURIComponent(brand)}&file=${encodeURIComponent(file)}`));
	},

	saveFinish(brand: string, file: string, json: unknown): Promise<{ok: boolean}> {
		return(request("/api/finish", {
			method: "PUT",
			body: JSON.stringify({brand, file, json})
		}));
	},

	deleteFinish(brand: string, file: string): Promise<{ok: boolean}> {
		return(request(`/api/finish?brand=${encodeURIComponent(brand)}&file=${encodeURIComponent(file)}`, {
			method: "DELETE"
		}));
	},

	newBrand(brand: string): Promise<{ok: boolean; brand: string}> {
		return(request("/api/brand", {
			method: "POST",
			body: JSON.stringify({brand})
		}));
	},

	deleteBrand(brand: string): Promise<{ok: boolean}> {
		return(request(`/api/brand?brand=${encodeURIComponent(brand)}`, {
			method: "DELETE"
		}));
	},

	validate(json: unknown): Promise<ValidationResult> {
		return(request<ValidationResult>("/api/validate", {
			method: "POST",
			body: JSON.stringify({json})
		}));
	},

	render(brand: string, json: unknown, renderer: string, colourIndex: number): Promise<RenderResult> {
		return(request<RenderResult>("/api/render", {
			method: "POST",
			body: JSON.stringify({brand, json, renderer, colourIndex})
		}));
	},

	generate(brand: string): Promise<{ok: boolean; output: {code: number; output: string}}> {
		return(request("/api/generate", {
			method: "POST",
			body: JSON.stringify({brand})
		}));
	}
};
