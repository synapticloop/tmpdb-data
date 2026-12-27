import path from "path";
import {fileURLToPath} from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * The root of the tmpdb-data repository.
 * editor/server -> editor -> repository root
 */
export const REPO_ROOT = path.resolve(__dirname, "..", "..");

/**
 * Where the pencil JSON files live - data/pencil/<brand>/<pencil>.json
 */
export const PENCIL_DIR = path.join(REPO_ROOT, "data", "pencil");

/**
 * The global finish definitions - meta/finish/<finish>.json
 */
export const FINISH_DIR = path.join(REPO_ROOT, "meta", "finish");

/**
 * The built frontend (editor/dist) - served when it exists.
 */
export const WEB_DIST_DIR = path.join(REPO_ROOT, "editor", "dist");
