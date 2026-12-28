import fs from "fs";
import * as path from "node:path";
import {ObjectMapper} from "json-object-mapper";

import {Pencil} from "../../model/Pencil.ts";
import {ThreePencilRenderer} from "./ThreePencilRenderer.ts";
import {listDirectories, listFiles} from "../../utils/filesystem.ts";

/**
 * The directory that the 3D output is written to.
 */
const outputDir = "./output/three";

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
	records: unknown[];
}

/**
 * Generate the 3D output.
 *
 * Every pencil is written out as a three.js scene, and there is a page that
 * can look at all of them.
 *
 * @param baseDir the folder that holds the brand folders
 * @returns the number of pencils that were written out
 */
export async function generateThreeOutput(baseDir: string = "./data/pencil"): Promise<number> {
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

			const result = new ThreePencilRenderer(pencil, brand).render(0);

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
				records: result.records
			});

			console.log(`   3D: ${id} (${result.records.length} parts)`);
		}
	}

	fs.writeFileSync(path.join(outputDir, "manifest.json"), JSON.stringify({
		pencils: manifestPencilEntries,
		finishes
	}));

	// the page and the modules that it needs
	fs.copyFileSync("./scripts/renderer/three/viewer.html", path.join(outputDir, "index.html"));
	fs.copyFileSync("./scripts/renderer/three/three-viewer.js", path.join(outputDir, "three-viewer.js"));
	// the viewer module imports these by a relative path, so they sit next to
	// it rather than with three.js itself
	fs.copyFileSync("./scripts/renderer/three/OrbitControls.js", path.join(outputDir, "OrbitControls.js"));
	fs.copyFileSync("./scripts/renderer/three/RoomEnvironment.js", path.join(outputDir, "RoomEnvironment.js"));
	fs.copyFileSync("./node_modules/three/build/three.module.js", path.join(outputDir, "vendor/three.module.js"));
	fs.copyFileSync("./node_modules/three/build/three.core.js", path.join(outputDir, "vendor/three.core.js"));

	console.log(`\nGenerated ${manifestPencilEntries.length} pencils for 3D in ${outputDir}`);

	return(manifestPencilEntries.length);
}
