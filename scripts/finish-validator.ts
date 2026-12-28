import fs from "fs";
import * as path from "node:path";

import {ObjectMapper} from "json-object-mapper";

import {Finish} from "./model/meta/Finish.ts";
import {listDirectories, listFiles} from "./utils/filesystem.ts";

/**
 * Check the finishes.
 *
 * Two things go wrong quietly with finishes, so both of them are checked
 * here:
 *
 *  - a pattern has to have an id that matches the name of the finish, because
 *    that is how the SVG refers to it. The `threaded` finish had a copy of the
 *    knurled pattern in it, with the wrong id, for a long time.
 *
 *  - a part that refers to a finish that does not exist gets no finish drawn
 *    on it at all, with nothing to say so.
 */
function main(): void {
	const problems: string[] = [];

	// the finishes that come with the project, and the ones that brands have
	// added themselves
	const finishes = new Map<string, {finish: Finish, scope: string}>();

	for(const listFile of listFiles("./meta/finish")) {
		const finishName = listFile.substring(0, listFile.lastIndexOf("."));
		const finish: Finish = ObjectMapper.deserialize(Finish, JSON.parse(fs.readFileSync("./meta/finish/" + listFile, "utf8")));
		finishes.set(finishName, {finish, scope: "global"});
	}

	for(const brand of listDirectories("./data/pencil")) {
		const customDir = path.join("./data/pencil", brand, "finish");
		if(!fs.existsSync(customDir)) {
			continue;
		}
		for(const listFile of listFiles(customDir)) {
			const finishName = listFile.substring(0, listFile.lastIndexOf("."));
			const finish: Finish = ObjectMapper.deserialize(Finish, JSON.parse(fs.readFileSync(path.join(customDir, listFile), "utf8")));
			finishes.set(finishName, {finish, scope: brand});
		}
	}

	// the pattern of a finish has to be able to be referred to by the name of
	// the finish
	for(const [name, entry] of finishes) {
		// the first element of the pattern is the one that holds the pattern
		// itself, the rest of them are the markup inside it
		const pattern = (entry.finish.pattern ?? [])[0];
		if(pattern) {
			const id = pattern.match(/<pattern[^>]*\bid="([^"]*)"/);
			if(!id) {
				problems.push(`${entry.scope}/${name}: the pattern has no id`);
			} else if(id[1] !== name) {
				problems.push(`${entry.scope}/${name}: the pattern is called '${id[1]}' but it has to be called '${name}' so that it can be referred to`);
			}
		}

		if(!entry.finish.name) {
			problems.push(`${entry.scope}/${name}: the finish has no name`);
		}
		if(!entry.finish.description) {
			problems.push(`${entry.scope}/${name}: the finish has no description`);
		}
	}

	// every finish that a part asks for has to exist
	const used = new Set<string>();
	for(const brand of listDirectories("./data/pencil")) {
		for(const listFile of listFiles(path.join("./data/pencil", brand))) {
			const json = JSON.parse(fs.readFileSync(path.join("./data/pencil", brand, listFile), "utf8"));
			if(!json || !Array.isArray(json.components)) {
				continue;
			}

			for(const component of json.components) {
				if(!component || !Array.isArray(component.parts)) {
					continue;
				}
				for(const part of component.parts) {
					if(!part || !part.finish) {
						continue;
					}
					for(const name of part.finish.split(",")) {
						const finishName = name.trim();
						used.add(finishName);
						if(!finishes.has(finishName)) {
							problems.push(`${brand}/${listFile}: there is no finish called '${finishName}'`);
						}
					}
				}
			}
		}
	}

	console.log(`${finishes.size} finish(es), ${used.size} in use`);
	for(const name of [...used].sort()) {
		const entry = finishes.get(name);
		console.log(`  ${entry ? "ok  " : "MISS"} ${name}${entry ? " (" + entry.scope + ")" : ""}`);
	}

	if(problems.length > 0) {
		console.log("\nProblems:");
		for(const problem of problems) {
			console.log("  " + problem);
		}
		process.exitCode = 1;
		return;
	}

	console.log("\nNo problems.");
}

main();
