import { defineConfig } from 'astro/config';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));
const envFile = fileURLToPath(new URL('.env', import.meta.url));

if (existsSync(envFile)) {
	process.loadEnvFile(envFile);
}

export default defineConfig({
	root: projectRoot,
	trailingSlash: 'never',
	server: {
		host: true,
		port: 4322,
	},
	vite: {
		server: {
			proxy: {
				'/api': {
					target: process.env.API_PROXY_TARGET || 'http://localhost:8080',
					changeOrigin: true,
				},
			},
		},
	},
});
