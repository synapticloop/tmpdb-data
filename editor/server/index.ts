import http from "http";
import fs from "fs";
import os from "os";
import path from "path";
import {spawn} from "child_process";
import {fileURLToPath} from "url";

import {REPO_ROOT, PENCIL_DIR, WEB_DIST_DIR} from "./paths.ts";
import {
	ACCURACY_LEVELS,
	COMPONENT_TYPES,
	EXTRA_PART_SHAPES,
	FEATURE_TYPES,
	FRONT_BACK_SHAPES,
	JOINED_VALUES,
	LEAD_SHAPES,
	MATERIALS,
	MECHANISMS,
	PART_SHAPES,
	RENDERERS
} from "./vocabulary.ts";
import {
	FINISH_SUBDIR,
	StoreError,
	assertBrand,
	assertFile,
	createBrand,
	deleteBrand,
	deleteFinish,
	deletePencil,
	listBrands,
	listFinishFiles,
	listGlobalFinishFiles,
	listPencilFiles,
	readFinish,
	readPencil,
	uniquePencilName,
	writeFinish,
	writePencil
} from "./store.ts";
import {renderPencil, summarisePencil} from "./render.ts";
import {validatePencil} from "./validator.ts";

const PORT = Number(process.env.EDITOR_API_PORT ?? 8787);

/**
 * The renderers read their finish definitions from paths relative to the
 * current working directory, so the server is run from the repository root.
 */
process.chdir(REPO_ROOT);

const MIME_TYPES: Record<string, string> = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".mjs": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".json": "application/json; charset=utf-8",
	".svg": "image/svg+xml",
	".png": "image/png",
	".ico": "image/x-icon",
	".woff2": "font/woff2",
	".ttf": "font/ttf"
};

function sendJson(response: http.ServerResponse, status: number, body: unknown): void {
	const payload = JSON.stringify(body);
	response.writeHead(status, {
		"Content-Type": "application/json; charset=utf-8",
		"Content-Length": Buffer.byteLength(payload),
		"Cache-Control": "no-store"
	});
	response.end(payload);
}

function sendError(response: http.ServerResponse, error: unknown): void {
	if(error instanceof StoreError) {
		sendJson(response, error.status, {error: error.message});
		return;
	}
	const message = error instanceof Error ? error.message : String(error);
	console.error(error);
	sendJson(response, 500, {error: message});
}

async function readBody(request: http.IncomingMessage): Promise<any> {
	const chunks: Buffer[] = [];
	for await (const chunk of request) {
		chunks.push(chunk as Buffer);
	}
	const raw = Buffer.concat(chunks).toString("utf8");
	if(raw.trim().length === 0) {
		return({});
	}
	return(JSON.parse(raw));
}

/**
 * A blank pencil, used as the starting point for a new pencil file.
 */
function newPencilTemplate(brand: string, modelName: string): any {
	return({
		brand: brand,
		model_name: modelName,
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
		colours: [ "black" ],
		colour_map: {
			"black": "#000000",
			"silver": "#b4b8b9"
		},

		components: [
			{
				type: "body",
				material: "metal",
				colours: [ "black" ],
				parts: [
					{ "shape": "cylinder", "dimensions": [ 100, 8 ] }
				]
			}
		],

		"sources": []
	});
}

async function handleApi(request: http.IncomingMessage, response: http.ServerResponse, url: URL): Promise<void> {
	const route = `${request.method} ${url.pathname}`;

	switch(route) {
		case "GET /api/meta": {
			const globalFinishes = listGlobalFinishFiles().map(file => {
				const raw = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "meta", "finish", file), "utf8"));
				return({
					name: raw.name ?? file.replace(/\.json$/, ""),
					description: raw.description ?? "",
					inBuilt: raw.inBuilt === true,
					scope: "global"
				});
			});

			sendJson(response, 200, {
				partShapes: PART_SHAPES,
				extraPartShapes: EXTRA_PART_SHAPES,
				frontBackShapes: FRONT_BACK_SHAPES,
				componentTypes: COMPONENT_TYPES,
				materials: MATERIALS,
				mechanisms: MECHANISMS,
				accuracyLevels: ACCURACY_LEVELS,
				leadShapes: LEAD_SHAPES,
				joinedValues: JOINED_VALUES,
				featureTypes: FEATURE_TYPES,
				renderers: RENDERERS,
				globalFinishes
			});
			return;
		}

		case "GET /api/tree": {
			const brands = listBrands().map(brand => {
				const pencils = listPencilFiles(brand).map(file => {
					let summary: any = null;
					let valid = true;
					try {
						const {json} = readPencil(brand, file);
						summary = summarisePencil(json);
						valid = validatePencil(json).ok;
					} catch {
						valid = false;
					}
					return({file, summary, valid});
				});

				const finishes = listFinishFiles(brand).map(file => {
					let name = file.replace(/\.json$/, "");
					let description = "";
					try {
						const {json} = readFinish(brand, file);
						name = json.name ?? name;
						description = json.description ?? "";
					} catch {
						// keep the file name as the label
					}
					return({file, name, description});
				});

				return({brand, pencils, finishes});
			});

			sendJson(response, 200, {brands});
			return;
		}

		case "GET /api/pencil": {
			const brand = assertBrand(url.searchParams.get("brand") ?? "");
			const file = assertFile(url.searchParams.get("file") ?? "");
			const {json, raw} = readPencil(brand, file);
			sendJson(response, 200, {brand, file, json, raw});
			return;
		}

		case "PUT /api/pencil": {
			const body = await readBody(request);
			const brand = assertBrand(body.brand);
			const file = assertFile(body.file);
			const validation = validatePencil(body.json);
			writePencil(brand, file, body.json);
			sendJson(response, 200, {ok: true, validation});
			return;
		}

		case "POST /api/pencil/new": {
			const body = await readBody(request);
			// the brand folder is created when it does not already exist
			const brand = assertBrand(body.brand);
			const file = uniquePencilName(brand, assertFile(body.file ?? `${brand}.json`));
			const json = body.json ?? newPencilTemplate(brand, body.modelName ?? "New pencil");
			writePencil(brand, file, json);
			sendJson(response, 200, {ok: true, brand, file});
			return;
		}

		case "DELETE /api/pencil": {
			const brand = assertBrand(url.searchParams.get("brand") ?? "");
			const file = assertFile(url.searchParams.get("file") ?? "");
			deletePencil(brand, file);
			sendJson(response, 200, {ok: true});
			return;
		}

		case "GET /api/finish": {
			const brand = assertBrand(url.searchParams.get("brand") ?? "");
			const file = assertFile(url.searchParams.get("file") ?? "");
			const {json, raw} = readFinish(brand, file);
			sendJson(response, 200, {brand, file, json, raw});
			return;
		}

		case "PUT /api/finish": {
			const body = await readBody(request);
			const brand = assertBrand(body.brand);
			const file = assertFile(body.file);
			writeFinish(brand, file, body.json);
			sendJson(response, 200, {ok: true});
			return;
		}

		case "DELETE /api/finish": {
			const brand = assertBrand(url.searchParams.get("brand") ?? "");
			const file = assertFile(url.searchParams.get("file") ?? "");
			deleteFinish(brand, file);
			sendJson(response, 200, {ok: true});
			return;
		}

		case "POST /api/brand": {
			const body = await readBody(request);
			const brand = createBrand(assertBrand(body.brand));
			sendJson(response, 200, {ok: true, brand});
			return;
		}

		case "DELETE /api/brand": {
			const brand = assertBrand(url.searchParams.get("brand") ?? "");
			deleteBrand(brand);
			sendJson(response, 200, {ok: true});
			return;
		}

		case "POST /api/validate": {
			const body = await readBody(request);
			sendJson(response, 200, validatePencil(body.json));
			return;
		}

		case "POST /api/render": {
			const body = await readBody(request);
			const brand = assertBrand(body.brand ?? "unbranded");
			const renderer = typeof body.renderer === "string" ? body.renderer : "pencil";
			const colourIndex = typeof body.colourIndex === "number" ? body.colourIndex : -1;
			const result = renderPencil(brand, body.json, renderer, colourIndex);
			sendJson(response, 200, result);
			return;
		}

		case "POST /api/generate": {
			const body = await readBody(request);
			const brand = assertBrand(body.brand);
			const output = await runGenerator(brand);
			sendJson(response, 200, {ok: output.code === 0, output});
			return;
		}

		default: {
			sendJson(response, 404, {error: `No route for ${route}`});
			return;
		}
	}
}

/**
 * Run the project's own output generator for a single brand.
 *
 * The generator takes the folder that _contains_ the brand folders, so the
 * brand is staged into a temporary folder through a symlink.
 */
function runGenerator(brand: string): Promise<{code: number; output: string}> {
	return(new Promise((resolve) => {
		const tsx = path.join(REPO_ROOT, "node_modules", ".bin", "tsx");
		const generator = path.join(REPO_ROOT, "scripts", "output-generator.ts");
		const brandSource = path.join(PENCIL_DIR, brand);

		if(!fs.existsSync(brandSource)) {
			resolve({code: -1, output: `The brand '${brand}' does not exist`});
			return;
		}

		const staging = fs.mkdtempSync(path.join(os.tmpdir(), "tmpdb-generate-"));

		try {
			// the generator looks for real directories, so the brand is copied
			// into the staging folder rather than symlinked
			fs.cpSync(brandSource, path.join(staging, brand), {recursive: true});
		} catch(error) {
			fs.rmSync(staging, {recursive: true, force: true});
			resolve({code: -1, output: `Could not stage the brand: ${(error as Error).message}`});
			return;
		}

		const child = spawn(tsx, [generator, staging], {
			cwd: REPO_ROOT,
			env: {...process.env}
		});

		let output = "";
		child.stdout.on("data", data => {
			output += data.toString();
		});
		child.stderr.on("data", data => {
			output += data.toString();
		});
		child.on("close", code => {
			fs.rmSync(staging, {recursive: true, force: true});
			resolve({code: code ?? -1, output});
		});
	}));
}

/**
 * Serve the built frontend, when it has been built.
 */
function serveStatic(response: http.ServerResponse, urlPath: string): void {
	if(!fs.existsSync(WEB_DIST_DIR)) {
		sendJson(response, 404, {
			error: "The frontend has not been built. Run 'npm run dev' in the editor folder, or 'npm run build' to serve it from here."
		});
		return;
	}

	const relative = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
	const full = path.join(WEB_DIST_DIR, relative);

	// keep the request inside the dist folder
	if(!full.startsWith(WEB_DIST_DIR)) {
		sendJson(response, 403, {error: "Forbidden"});
		return;
	}

	const target = fs.existsSync(full) && fs.statSync(full).isFile() ? full : path.join(WEB_DIST_DIR, "index.html");
	const contentType = MIME_TYPES[path.extname(target)] ?? "application/octet-stream";

	response.writeHead(200, {
		"Content-Type": contentType,
		"Content-Length": fs.statSync(target).size
	});
	fs.createReadStream(target).pipe(response);
}

const server = http.createServer(async (request, response) => {
	const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);

	try {
		if(url.pathname.startsWith("/api/")) {
			await handleApi(request, response, url);
			return;
		}
		serveStatic(response, url.pathname);
	} catch(error) {
		sendError(response, error);
	}
});

server.listen(PORT, () => {
	console.log(`Mechanical Pencil Database - editor API`);
	console.log(`  listening on http://localhost:${PORT}`);
	console.log(`  pencil data: ${PENCIL_DIR}`);
	console.log(`  frontend build: ${WEB_DIST_DIR}`);
});
