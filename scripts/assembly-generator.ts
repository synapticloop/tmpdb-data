/**
 * Generate the assembly output.
 *
 * Every pencil is written out as a three.js scene that can be pulled apart
 * and put back together, and there is a page that can look at all of them.
 */
import {generateAssemblyOutput} from "./renderer/assembly/ThreeAssemblyOutputGenerator.ts";

await generateAssemblyOutput();
