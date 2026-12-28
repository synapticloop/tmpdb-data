import {defineConfig} from "vite";
import react from "@vitejs/plugin-react";

const API_PORT = process.env.EDITOR_API_PORT ?? "8787";

export default defineConfig({
	plugins: [react()],
	server: {
		port: Number(process.env.EDITOR_WEB_PORT ?? 5173),
		// the 3D renderer lives with the other renderers, outside of the
		// editor, so vite has to be allowed to read it
		fs: {
			allow: [".."]
		},
		proxy: {
			"/api": {
				target: `http://localhost:${API_PORT}`,
				changeOrigin: true
			}
		}
	},
	build: {
		outDir: "dist",
		emptyOutDir: true
	}
});
