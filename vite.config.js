import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
export default defineConfig({ assetsInclude: ['**/*.bin'], plugins: [viteSingleFile()], build: { target: 'esnext', chunkSizeWarningLimit: 9000 } });
