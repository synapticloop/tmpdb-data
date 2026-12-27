import fs from "fs";
import path from "path";

import {PENCIL_DIR, FINISH_DIR} from "./paths.ts";

/**
 * The name of the sub folder, within a brand folder, that holds the custom
 * finish (SVG pattern) definitions for that brand.
 */
export const FINISH_SUBDIR = "finish";

/**
 * Brand folder names - lower case, dash separated, no dots.
 */
const BRAND_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * File names within a brand folder - no path separators, no dots other than
 * the extension.
 */
const FILE_PATTERN = /^[A-Za-z0-9]([A-Za-z0-9._-]*[A-Za-z0-9])?$/;

export class StoreError extends Error {
	public status: number;

	constructor(message: string, status: number = 400) {
		super(message);
		this.name = "StoreError";
		this.status = status;
	}
}

/**
 * Validate a brand name, throwing a StoreError when it is not usable as a
 * folder name. This is the guard against path traversal.
 */
export function assertBrand(brand: string): string {
	if(typeof brand !== "string" || !BRAND_PATTERN.test(brand)) {
		throw new StoreError(`Invalid brand name '${brand}' - use lower case letters, numbers and dashes.`);
	}
	return brand;
}

/**
 * Validate a file name within a brand folder, throwing a StoreError when it is
 * not usable as a file name.
 */
export function assertFile(file: string): string {
	if(typeof file !== "string" || !FILE_PATTERN.test(file) || !file.endsWith(".json")) {
		throw new StoreError(`Invalid file name '${file}' - use letters, numbers, dots, dashes and underscores, ending in .json`);
	}
	return file;
}

function brandDir(brand: string): string {
	return path.join(PENCIL_DIR, assertBrand(brand));
}

function pencilPath(brand: string, file: string): string {
	return path.join(brandDir(brand), assertFile(file));
}

function finishPath(brand: string, file: string): string {
	return path.join(brandDir(brand), FINISH_SUBDIR, assertFile(file));
}

/**
 * The list of brand folders in data/pencil
 */
export function listBrands(): string[] {
	if(!fs.existsSync(PENCIL_DIR)) {
		return([]);
	}
	return(fs.readdirSync(PENCIL_DIR, {withFileTypes: true})
		.filter(entry => entry.isDirectory())
		.map(entry => entry.name)
		.sort());
}

/**
 * The list of pencil files within a brand folder - the finish sub folder is
 * deliberately not included here.
 */
export function listPencilFiles(brand: string): string[] {
	const dir = brandDir(brand);
	if(!fs.existsSync(dir)) {
		return([]);
	}
	return(fs.readdirSync(dir, {withFileTypes: true})
		.filter(entry => entry.isFile() && entry.name.endsWith(".json"))
		.map(entry => entry.name)
		.sort());
}

/**
 * The list of custom finish files within a brand folder
 */
export function listFinishFiles(brand: string): string[] {
	const dir = path.join(brandDir(brand), FINISH_SUBDIR);
	if(!fs.existsSync(dir)) {
		return([]);
	}
	return(fs.readdirSync(dir, {withFileTypes: true})
		.filter(entry => entry.isFile() && entry.name.endsWith(".json"))
		.map(entry => entry.name)
		.sort());
}

/**
 * The list of global finish files in meta/finish
 */
export function listGlobalFinishFiles(): string[] {
	if(!fs.existsSync(FINISH_DIR)) {
		return([]);
	}
	return(fs.readdirSync(FINISH_DIR, {withFileTypes: true})
		.filter(entry => entry.isFile() && entry.name.endsWith(".json"))
		.map(entry => entry.name)
		.sort());
}

/**
 * Serialise a JSON object the same way the data files in the repository are
 * written - tab indented, with no trailing newline.
 */
export function serialise(json: unknown): string {
	return(JSON.stringify(json, null, "\t"));
}

/**
 * Read a pencil file and return both the parsed JSON and the raw text.
 */
export function readPencil(brand: string, file: string): { json: any; raw: string } {
	const full = pencilPath(brand, file);
	if(!fs.existsSync(full)) {
		throw new StoreError(`Pencil file not found: ${brand}/${file}`, 404);
	}
	const raw = fs.readFileSync(full, "utf8");
	let json: any;
	try {
		json = JSON.parse(raw);
	} catch (error) {
		throw new StoreError(`Invalid JSON in ${brand}/${file}: ${(error as Error).message}`, 422);
	}
	return({ json, raw });
}

/**
 * Write a pencil file. The brand folder is created when it does not exist.
 */
export function writePencil(brand: string, file: string, json: unknown): void {
	const dir = brandDir(brand);
	fs.mkdirSync(dir, {recursive: true});
	fs.writeFileSync(pencilPath(brand, file), serialise(json), "utf8");
}

/**
 * Delete a pencil file.
 */
export function deletePencil(brand: string, file: string): void {
	const full = pencilPath(brand, file);
	if(!fs.existsSync(full)) {
		throw new StoreError(`Pencil file not found: ${brand}/${file}`, 404);
	}
	fs.unlinkSync(full);
}

/**
 * Read a custom finish file for a brand.
 */
export function readFinish(brand: string, file: string): { json: any; raw: string } {
	const full = finishPath(brand, file);
	if(!fs.existsSync(full)) {
		throw new StoreError(`Finish file not found: ${brand}/finish/${file}`, 404);
	}
	const raw = fs.readFileSync(full, "utf8");
	let json: any;
	try {
		json = JSON.parse(raw);
	} catch (error) {
		throw new StoreError(`Invalid JSON in ${brand}/finish/${file}: ${(error as Error).message}`, 422);
	}
	return({ json, raw });
}

/**
 * Write a custom finish file for a brand.
 */
export function writeFinish(brand: string, file: string, json: unknown): void {
	const dir = path.join(brandDir(brand), FINISH_SUBDIR);
	fs.mkdirSync(dir, {recursive: true});
	fs.writeFileSync(finishPath(brand, file), serialise(json), "utf8");
}

/**
 * Delete a custom finish file for a brand.
 */
export function deleteFinish(brand: string, file: string): void {
	const full = finishPath(brand, file);
	if(!fs.existsSync(full)) {
		throw new StoreError(`Finish file not found: ${brand}/finish/${file}`, 404);
	}
	fs.unlinkSync(full);
}

/**
 * Create a new brand folder, with an optional custom finish folder.
 */
export function createBrand(brand: string): void {
	const dir = brandDir(brand);
	if(fs.existsSync(dir)) {
		throw new StoreError(`Brand '${brand}' already exists`, 409);
	}
	fs.mkdirSync(dir, {recursive: true});
}

/**
 * Delete a brand folder and everything within it.
 */
export function deleteBrand(brand: string): void {
	const dir = brandDir(brand);
	if(!fs.existsSync(dir)) {
		throw new StoreError(`Brand '${brand}' not found`, 404);
	}
	fs.rmSync(dir, {recursive: true});
}

/**
 * A brand folder name that does not collide with an existing one.
 */
export function uniqueBrandName(brand: string): string {
	assertBrand(brand);
	let candidate = brand;
	let counter = 2;
	while(fs.existsSync(path.join(PENCIL_DIR, candidate))) {
		candidate = `${brand}-${counter}`;
		counter++;
	}
	return(candidate);
}

/**
 * A pencil file name within a brand folder that does not collide with an
 * existing one.
 */
export function uniquePencilName(brand: string, file: string): string {
	assertBrand(brand);
	assertFile(file);
	const dir = brandDir(brand);
	const base = file.replace(/\.json$/, "");
	let candidate = file;
	let counter = 2;
	while(fs.existsSync(path.join(dir, candidate))) {
		candidate = `${base}-${counter}.json`;
		counter++;
	}
	return(candidate);
}
