/**
 * Generate the 3D output.
 *
 * Every pencil is written out as a three.js scene, and there is a page that
 * can look at all of them.
 */
import {generateThreeOutput} from "./renderer/three/ThreeOutputGenerator.ts";

await generateThreeOutput();
