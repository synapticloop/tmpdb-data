import fs from "fs";
import * as path from "node:path";
import {ObjectMapper} from "json-object-mapper";

import {Pencil} from "../../model/Pencil.ts";
import {ThreeAssemblyRenderer} from "./ThreeAssemblyRenderer.ts";
import {listDirectories, listFiles} from "../../utils/filesystem.ts";

/**
 * The directory that the assembly output is written to.
 */
const outputDir = "./output/assembly";

/**
 * One pencil in the manifest - the list of the pencils that the viewer page
 * shows.
 */
export interface ManifestPencil {
	id: string;
	title: string;
	brand: string;
	totalLength: number;
	leadSize: number;
	accuracy: string;
	colours: string[];
	partCount: number;
	/** The number of pieces that the pencil is put together from */
	pieceCount: number;
	/** The length of the pencil when it is pulled apart */
	explodedLength: number;
	records: unknown[];
}

/**
 * Generate the assembly output.
 *
 * Every pencil is written out as a three.js scene that can be pulled apart
 * and put back together, and there is a page that can look at all of them.
 *
 * @param baseDir the folder that holds the brand folders
 * @returns the number of pencils that were written out
 */
export async function generateAssemblyOutput(baseDir: string = "./data/pencil"): Promise<number> {
	fs.mkdirSync(path.join(outputDir, "vendor"), {recursive: true});

	const manifestPencilEntries: ManifestPencil[] = [];
	const finishes: {[name: string]: unknown} = {};

	for(const brand of listDirectories(baseDir)) {
		for(const file of listFiles(path.join(baseDir, brand))) {
			const json = JSON.parse(fs.readFileSync(path.join(baseDir, brand, file), "utf8"));
			const pencil: Pencil = ObjectMapper.deserialize(Pencil, json);
			pencil.postConstruct(pencil.getColours(), pencil.colourMap);

			// the name of the brand goes in front of the name of the file, so
			// that two brands cannot end up with the same one
			const id = brand + "-" + path.parse(file).name;

			const result = new ThreeAssemblyRenderer(pencil, brand).render(0);

			fs.writeFileSync(path.join(outputDir, "scene-" + id + ".json"), JSON.stringify(result.scene));

			for(const [name, definition] of Object.entries(result.finishes)) {
				finishes[name] = definition;
			}

			manifestPencilEntries.push({
				id,
				// not every pencil has a text, so fall back to something that
				// can be told apart in the list of pencils
				title: pencil.text || `${pencil.brand} ${pencil.modelName}`.trim(),
				brand: pencil.brand,
				totalLength: pencil.totalLength,
				leadSize: pencil.leadSize,
				accuracy: pencil.accuracy,
				colours: pencil.getColours(),
				partCount: result.records.length,
				pieceCount: result.assembly.pieces.length,
				explodedLength: result.assembly.explodedLength,
				records: result.records
			});

			console.log(`   assembly: ${id} (${result.assembly.pieces.length} pieces, ${result.records.length} parts, ${result.assembly.explodedLength.toFixed(1)} mm pulled apart)`);
		}
	}

	fs.writeFileSync(path.join(outputDir, "manifest.json"), JSON.stringify({
		pencils: manifestPencilEntries,
		finishes
	}));

	// the page and the modules that it needs
	fs.copyFileSync("./scripts/renderer/assembly/viewer.html", path.join(outputDir, "index.html"));

	// The assembly viewer builds on the viewer of the outside renderer and on
	// the modules that it uses. In the source they are in a folder next to
	// this one, and in the output they are side by side, so the paths that
	// one imports the others by are changed on the way.
	const importFrom = 'from "../three/';
	const viewer = fs.readFileSync("./scripts/renderer/assembly/assembly-viewer.js", "utf8");
	if(!viewer.includes(importFrom + 'three-viewer.js"')) {
		throw new Error(`assembly-viewer.js does not import the outside viewer by ${importFrom}three-viewer.js" - the output would not work`);
	}
	fs.writeFileSync(path.join(outputDir, "assembly-viewer.js"), viewer.split(importFrom).join('from "./'));

	// the outside viewer imports these by a relative path, so they sit next
	// to it rather than with three.js itself
	fs.copyFileSync("./scripts/renderer/three/three-viewer.js", path.join(outputDir, "three-viewer.js"));
	fs.copyFileSync("./scripts/renderer/three/OrbitControls.js", path.join(outputDir, "OrbitControls.js"));
	fs.copyFileSync("./scripts/renderer/three/RoomEnvironment.js", path.join(outputDir, "RoomEnvironment.js"));
	fs.copyFileSync("./node_modules/three/build/three.module.js", path.join(outputDir, "vendor/three.module.js"));
	fs.copyFileSync("./node_modules/three/build/three.core.js", path.join(outputDir, "vendor/three.core.js"));

	console.log(`\nGenerated ${manifestPencilEntries.length} pencils for assembly in ${outputDir}`);

	return(manifestPencilEntries.length);
}
